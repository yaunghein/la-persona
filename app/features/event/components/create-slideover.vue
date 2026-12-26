<script setup lang="ts">
import { parseDate } from '@internationalized/date';
import type { DateValue } from '@internationalized/date';
import { useMutation, useQueryClient } from '@tanstack/vue-query';
import type { FormErrorEvent } from '@nuxt/ui';
import { format, parseISO } from 'date-fns';
import { z } from 'zod';
import type { EventDTO, EventManageFields } from '~~/shared/contracts/event';
import type { FormDraftField } from '~/features/form/utils/form-question-drafts';
import { publicEventAbsoluteUrl } from '~~/shared/utils/routes';
import { BACKGROUND_THEMES } from '~~/shared/utils/constants';
import {
  eventScheduleError,
  eventTimeOptions,
  isEventDateValue,
  isEventTimeValue,
} from '~~/shared/utils/event-datetime';
import {
  PLATFORM_TIME_ZONE,
  timeZoneName,
  zonedDateTime,
  zonedDateValue,
  zonedTimeValue,
} from '~~/shared/utils/time-zone';
import {
  EVENT_IMAGE_MAX_BYTES,
  EVENT_IMAGE_TYPES,
  EVENT_MAX_EXTRA_PHOTOS,
  toRemoteEventMediaItem,
  type EventMediaItem,
} from '~~/shared/utils/event-media';

type DraftEventMedia = EventMediaItem & {
  file: File | null;
};

// Two steps: the event's details, then its registration questions.
const props = defineProps<{
  event?: (EventDTO & Partial<EventManageFields>) | null;
  /** The organization's zone, which a new event takes. */
  timeZone?: string;
  /** Answers exist, so a saved question's type is locked. */
  hasRegistrations?: boolean;
}>();

const open = defineModel<boolean>('open', { default: false });

const emit = defineEmits<{
  created: [event: EventDTO];
  updated: [event: EventDTO];
}>();

const { organizationSlug } = useOrganizationSlug();
const queryClient = useQueryClient();
const toast = useToast();

const optionalHttpsLink = (message: string) =>
  z
    .string()
    .trim()
    .pipe(z.union([z.literal(''), z.url({ protocol: /^https$/, message })]));

function buildEventFormSchema(allowPast: boolean) {
  return z
    .object({
      title: z.string().trim().min(1, 'Event name is required'),
      description: z.string().trim().optional().or(z.literal('')),
      format: z.enum(['in_person', 'online']),
      location: z.string().trim(),
      meetingUrl: optionalHttpsLink('Enter a valid https meeting link'),
      recordingUrl: optionalHttpsLink('Enter a valid https recording link'),
      recordingVisibility: z.enum(['registered', 'public']),
      mapUrl: z
        .string()
        .trim()
        .pipe(
          z.union([
            z.literal(''),
            z.url({ protocol: /^https?$/, message: 'Enter a valid map link' }),
          ])
        )
        .optional(),
      date: z
        .string()
        .refine(isEventDateValue, { message: 'Date is required' }),
      startTime: z
        .string()
        .refine(isEventTimeValue, { message: 'Start time is required' }),
      endTime: z
        .string()
        .refine(isEventTimeValue, { message: 'End time is required' }),
      capacity: z.number().int().positive().nullable(),
      waitlistEnabled: z.boolean(),
      registrationMode: z.enum(['open', 'closed', 'invite_only']),
      hasRegistrationCloseDate: z.boolean(),
      registrationCloseDate: z.string(),
      registrationCloseTime: z.string(),
      approvalMode: z.enum(['everyone', 'manual']),
      timeZone: z.string().min(1, 'Time zone is required'),
      themeColor: z.string().nullable(),
      themeMode: z.enum(BACKGROUND_THEMES).nullable(),
      fields: z.array(z.custom<FormDraftField>()),
    })
    .superRefine((value, ctx) => {
      if (value.format === 'in_person' && !value.location) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['location'],
          message: 'Location is required',
        });
      }
      if (value.format === 'online' && !value.meetingUrl) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['meetingUrl'],
          message: 'Meeting link is required',
        });
      }
      if (
        value.hasRegistrationCloseDate &&
        !isEventDateValue(value.registrationCloseDate)
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['registrationCloseDate'],
          message: 'Pick the date registration closes',
        });
      }
      if (
        !isEventDateValue(value.date) ||
        !isEventTimeValue(value.startTime) ||
        !isEventTimeValue(value.endTime)
      ) {
        return;
      }
      const message = eventScheduleError(
        zonedDateTime(value.date, value.startTime, value.timeZone),
        zonedDateTime(value.date, value.endTime, value.timeZone),
        { allowPast }
      );
      if (!message) return;
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['endTime'],
        message,
      });
    });
}

/**
 * Times are read in the chosen zone, whatever the organizer's device says.
 * Changing the zone keeps the typed times (6 PM stays 6 PM in the new zone).
 */
function toEventBody({
  date,
  startTime,
  endTime,
  fields,
  hasRegistrationCloseDate,
  registrationCloseDate,
  registrationCloseTime,
  ...rest
}: FormState) {
  return {
    ...rest,
    fields: toFieldInputs(fields),
    description: rest.description || '',
    startsAt: zonedDateTime(date, startTime, rest.timeZone).toISOString(),
    endsAt: zonedDateTime(date, endTime, rest.timeZone).toISOString(),
    registrationClosesAt: hasRegistrationCloseDate
      ? zonedDateTime(
          registrationCloseDate,
          registrationCloseTime,
          rest.timeZone
        ).toISOString()
      : null,
  };
}

type FormState = z.output<ReturnType<typeof buildEventFormSchema>>;

const schema = computed(() => buildEventFormSchema(Boolean(props.event?.id)));

const success = ref(false);
const step = ref<'details' | 'questions'>('details');
const { data: templates } = useFormTemplatesQuery(organizationSlug);
const createdEvent = ref<EventDTO | null>(null);
const isDatePickerOpen = ref(false);
const isCloseDatePickerOpen = ref(false);
const isCapacityEditorOpen = ref(false);
const isEdit = computed(() => Boolean(props.event?.id));
const capacityDraft = ref('');
const coverInputRef = ref<HTMLInputElement | null>(null);
const photosInputRef = ref<HTMLInputElement | null>(null);
const cover = ref<DraftEventMedia | null>(null);
const photos = ref<DraftEventMedia[]>([]);

const {
  state,
  isDirty,
  hydrate,
  clear: clearDraft,
  reset: resetDraft,
} = useFormDraft<FormState>(
  () =>
    props.event?.id
      ? `event:${props.event.id}:edit`
      : `event:${organizationSlug.value}:create`,
  () => ({
    title: '',
    description: '',
    format: 'in_person',
    location: '',
    meetingUrl: '',
    recordingUrl: '',
    recordingVisibility: 'registered',
    mapUrl: '',
    date: '',
    startTime: '18:00',
    endTime: '21:00',
    capacity: null,
    waitlistEnabled: false,
    registrationMode: 'open',
    hasRegistrationCloseDate: false,
    registrationCloseDate: '',
    registrationCloseTime: '18:00',
    approvalMode: 'everyone',
    timeZone: props.timeZone ?? PLATFORM_TIME_ZONE,
    themeColor: null,
    themeMode: null,
    fields: [],
  })
);
const hydratedMediaEventId = ref<string | null>(null);
const hasUnsavedChanges = computed(
  () =>
    isDirty.value ||
    cover.value?.source === 'local' ||
    photos.value.some((item) => item.source === 'local')
);

const formatOptions = [
  { label: 'In person', value: 'in_person' },
  { label: 'Online', value: 'online' },
];
const recordingVisibilityOptions = [
  { label: 'Registered people only', value: 'registered' },
  { label: 'Everyone', value: 'public' },
];
// Attendees already hold a QR ticket or a join link for the saved format.
const isFormatLocked = computed(() => !!props.event?.hasRegistrations);

const timeOptions = computed(() =>
  eventTimeOptions([state.startTime, state.endTime])
);
const closeTimeOptions = computed(() =>
  eventTimeOptions([state.registrationCloseTime])
);
const remainingPhotoSlots = computed(
  () => EVENT_MAX_EXTRA_PHOTOS - photos.value.length
);

const selectedDate = computed<DateValue | null>({
  get() {
    return isEventDateValue(state.date) ? parseDate(state.date) : null;
  },
  set(value) {
    if (!value || Array.isArray(value) || !('year' in value)) return;
    state.date = value.toString();
  },
});

const dateLabel = computed(() => {
  if (!isEventDateValue(state.date)) return 'Select a date';
  return format(parseISO(state.date), 'd MMM yyyy');
});

const selectedCloseDate = computed<DateValue | null>({
  get() {
    return isEventDateValue(state.registrationCloseDate)
      ? parseDate(state.registrationCloseDate)
      : null;
  },
  set(value) {
    if (!value || Array.isArray(value) || !('year' in value)) return;
    state.registrationCloseDate = value.toString();
  },
});

const closeDateLabel = computed(() => {
  if (!isEventDateValue(state.registrationCloseDate)) return 'Select a date';
  return format(parseISO(state.registrationCloseDate), 'd MMM yyyy');
});

const formFieldClass =
  '[&_label]:mb-0.5 [&_label]:text-sm [&_label]:font-medium [&_label]:text-ink';

const inputUi = {
  base: 'h-[47px] rounded-[4px] border-line bg-raised text-sm text-ink placeholder:text-ink/50',
};

const selectUi = {
  base: 'h-[47px] w-full rounded-[4px] border border-line bg-raised px-4 text-sm text-ink',
  content: 'border border-line bg-surface',
  item: 'text-ink data-[highlighted]:bg-raised',
  value: 'text-ink',
  trailingIcon: 'text-subtle',
};

const shareUrl = computed(() => {
  if (!createdEvent.value || !import.meta.client) return '';
  return publicEventAbsoluteUrl(createdEvent.value.id);
});

function createMediaItem(file: File): DraftEventMedia {
  return {
    id: crypto.randomUUID(),
    previewUrl: URL.createObjectURL(file),
    source: 'local',
    file,
  };
}

function remoteDraft(url: string): DraftEventMedia {
  return {
    ...toRemoteEventMediaItem(url),
    file: null,
  };
}

function revokePreview(item: DraftEventMedia | null) {
  if (item?.source === 'local' && item.previewUrl.startsWith('blob:')) {
    URL.revokeObjectURL(item.previewUrl);
  }
}

/** Remote items carry the resolved URL; the API stores it as a key. */
async function storedImageUrl(item: DraftEventMedia) {
  if (item.source === 'remote') return item.previewUrl;
  if (!item.file) throw new Error('Upload failed');
  const fileKey = await uploadImage(
    item.file,
    { organizationSlug: organizationSlug.value },
    { maxSizeMB: 1.5, maxWidthOrHeight: 2400 }
  );
  return fileKey;
}

async function uploadedImageUrls() {
  if (!cover.value) throw new Error('Cover photo is required');

  const coverUrl = await storedImageUrl(cover.value);
  const photoUrls = await Promise.all(photos.value.map(storedImageUrl));
  return { coverUrl, photoUrls };
}

function isAllowedImage(file: File) {
  const typeOk = EVENT_IMAGE_TYPES.includes(file.type);
  const sizeOk = file.size <= EVENT_IMAGE_MAX_BYTES;
  return typeOk && sizeOk;
}

function resetTransientUi() {
  capacityDraft.value = '';
  isDatePickerOpen.value = false;
  isCloseDatePickerOpen.value = false;
  isCapacityEditorOpen.value = false;
  success.value = false;
  createdEvent.value = null;
  step.value = 'details';
  if (coverInputRef.value) coverInputRef.value.value = '';
  if (photosInputRef.value) photosInputRef.value.value = '';
}

function setMedia(next: {
  cover: DraftEventMedia | null;
  photos: DraftEventMedia[];
}) {
  revokePreview(cover.value);
  photos.value.forEach(revokePreview);
  cover.value = next.cover;
  photos.value = next.photos;
}

function hydrateFromEvent(event: EventDTO & Partial<EventManageFields>) {
  if (hydratedMediaEventId.value !== event.id) {
    setMedia({
      cover: remoteDraft(event.coverUrl),
      photos: (event.photoUrls ?? []).map(remoteDraft),
    });
    hydratedMediaEventId.value = event.id;
  }
  hydrate({
    title: event.title,
    description: event.description ?? '',
    format: event.format,
    location: event.location ?? '',
    meetingUrl: event.meetingUrl ?? '',
    recordingUrl: event.recordingUrl ?? '',
    recordingVisibility: event.recordingVisibility,
    mapUrl: event.mapUrl ?? '',
    date: zonedDateValue(event.startsAt, event.timeZone),
    startTime: zonedTimeValue(event.startsAt, event.timeZone),
    endTime: zonedTimeValue(event.endsAt, event.timeZone),
    capacity: event.capacity,
    waitlistEnabled: event.waitlistEnabled,
    registrationMode: event.registrationMode || 'open',
    hasRegistrationCloseDate: !!event.registrationClosesAt,
    registrationCloseDate: event.registrationClosesAt
      ? zonedDateValue(event.registrationClosesAt, event.timeZone)
      : '',
    registrationCloseTime: event.registrationClosesAt
      ? zonedTimeValue(event.registrationClosesAt, event.timeZone)
      : '18:00',
    approvalMode: event.approvalMode || 'everyone',
    timeZone: event.timeZone,
    themeColor: event.themeColor,
    themeMode: event.themeMode,
    fields: toQuestionDrafts(event.fields),
  });
  resetTransientUi();
}

function resetForm() {
  setMedia({ cover: null, photos: [] });
  hydratedMediaEventId.value = null;
  resetDraft();
  resetTransientUi();
}

function discardChanges() {
  if (props.event) {
    resetDraft();
    hydratedMediaEventId.value = null;
    hydrateFromEvent(props.event);
  } else {
    resetForm();
  }
}

watch(open, (isOpen) => {
  if (!isOpen) return;
  if (props.event) {
    hydrateFromEvent(props.event);
    return;
  }
  if (success.value) resetDraft();
  if (success.value || hydratedMediaEventId.value) {
    setMedia({ cover: null, photos: [] });
    hydratedMediaEventId.value = null;
  }
  resetTransientUi();
});

function triggerCoverUpload() {
  coverInputRef.value?.click();
}

function triggerPhotosUpload() {
  if (remainingPhotoSlots.value <= 0) return;
  photosInputRef.value?.click();
}

function onCoverChange(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;

  if (!isAllowedImage(file)) {
    toast.add({
      title: 'Invalid cover photo',
      description: 'Use a JPEG, PNG or WebP up to 5 MB.',
      color: 'warning',
      duration: 10000,
    });
    return;
  }

  revokePreview(cover.value);
  cover.value = createMediaItem(file);
}

function onPhotosChange(event: Event) {
  const input = event.target as HTMLInputElement;
  const files = Array.from(input.files ?? []);
  input.value = '';
  if (!files.length) return;

  const accepted: File[] = [];
  for (const file of files) {
    if (accepted.length >= remainingPhotoSlots.value) break;
    if (!isAllowedImage(file)) {
      toast.add({
        title: 'Invalid photo skipped',
        description: `${file.name} must be a JPEG, PNG or WebP up to 5 MB.`,
        color: 'warning',
        duration: 10000,
      });
      continue;
    }
    accepted.push(file);
  }

  photos.value = [
    ...photos.value,
    ...accepted.map((file) => createMediaItem(file)),
  ];
}

function removePhoto(id: string) {
  const next: DraftEventMedia[] = [];
  for (const item of photos.value) {
    if (item.id === id) {
      revokePreview(item);
    } else {
      next.push(item);
    }
  }
  photos.value = next;
}

const editTabs = [
  { label: 'Details', value: 'details' },
  { label: 'Registration form', value: 'questions' },
];

const needsApproval = computed({
  get: () => state.approvalMode === 'manual',
  set: (value: boolean) => {
    state.approvalMode = value ? 'manual' : 'everyone';
  },
});

const isRegistrationOpen = computed({
  get: () => state.registrationMode === 'open',
  set: (open: boolean) => {
    state.registrationMode = open ? 'open' : 'closed';
  },
});

function openCapacityEditor() {
  capacityDraft.value = state.capacity === null ? '' : String(state.capacity);
  isCapacityEditorOpen.value = true;
}

function setCapacityLimit() {
  const value = Number(capacityDraft.value);
  if (!Number.isInteger(value) || value <= 0) {
    toast.add({
      title: 'Invalid capacity',
      description: 'Enter a whole number greater than 0.',
      color: 'warning',
      duration: 10000,
    });
    return;
  }

  state.capacity = value;
  isCapacityEditorOpen.value = false;
}

function removeCapacityLimit() {
  state.capacity = null;
  capacityDraft.value = '';
  isCapacityEditorOpen.value = false;
}

const { mutate: createEvent, isPending: isCreating } = useMutation({
  mutationFn: async (payload: FormState) => {
    const images = await uploadedImageUrls();
    return await $fetch<EventDTO>(
      `/api/organizations/${organizationSlug.value}/events` as string,
      {
        method: 'POST',
        body: {
          ...toEventBody(payload),
          ...images,
        },
      }
    );
  },
  onSuccess: (created) => {
    clearDraft();
    createdEvent.value = created;
    success.value = true;
    queryClient.invalidateQueries({ queryKey: eventQueryKeys.all });
    emit('created', created);
  },
  onError: (error) => {
    toast.add({
      title: 'Failed to create event',
      description: apiErrorMessage(error),
      color: 'error',
      duration: 10000,
    });
  },
});

const { mutate: updateEvent, isPending: isUpdating } = useMutation({
  mutationFn: async (payload: FormState) => {
    if (!props.event?.id) {
      throw new Error('Missing event');
    }

    const images = await uploadedImageUrls();
    return await $fetch<EventDTO>(`/api/events/${props.event.id}` as string, {
      method: 'PATCH',
      body: { ...toEventBody(payload), ...images },
    });
  },
  onSuccess: (updated) => {
    clearDraft();
    hydratedMediaEventId.value = null;
    queryClient.invalidateQueries({ queryKey: eventQueryKeys.all });
    emit('updated', updated);
    open.value = false;
    toast.add({
      title: 'Event updated',
      color: 'success',
    });
  },
  onError: (error) => {
    toast.add({
      title: 'Failed to update event',
      description: apiErrorMessage(error),
      color: 'error',
      duration: 10000,
    });
  },
});

const isSubmitting = computed(() => isCreating.value || isUpdating.value);

function onSubmit() {
  if (isEdit.value) submitFromFooter();
  else continueToQuestions();
}

function parseDetails() {
  const parsed = schema.value.safeParse(state);
  if (parsed.success) return parsed.data;
  toast.add({
    title: 'Please check your form',
    description:
      parsed.error.issues[0]?.message ||
      'Fix the highlighted fields and try again.',
    color: 'warning',
    duration: 10000,
  });
  return null;
}

function continueToQuestions() {
  if (!parseDetails() || !hasCover()) return;
  step.value = 'questions';
}

function submitFromFooter() {
  const payload = parseDetails();
  if (!payload) {
    step.value = 'details';
    return;
  }
  const questionsError = questionDraftsError(state.fields);
  if (questionsError) {
    step.value = 'questions';
    toast.add({
      title: 'Please check your questions',
      description: questionsError,
      color: 'warning',
    });
    return;
  }
  submitForm(payload);
}

function hasCover() {
  if (cover.value) return true;
  toast.add({
    title: 'Cover photo required',
    description: isEdit.value
      ? 'Keep or upload a cover photo before updating the event.'
      : 'Upload a cover photo before creating the event.',
    color: 'warning',
    duration: 10000,
  });
  return false;
}

function submitForm(payload: FormState) {
  if (!cover.value) {
    toast.add({
      title: 'Cover photo required',
      description: isEdit.value
        ? 'Keep or upload a cover photo before updating the event.'
        : 'Upload a cover photo before creating the event.',
      color: 'warning',
      duration: 10000,
    });
    return;
  }

  if (isEdit.value) updateEvent(payload);
  else createEvent(payload);
}

function onFormError(event: FormErrorEvent) {
  const firstErrorId = event.errors[0]?.id;
  if (firstErrorId) {
    document.getElementById(firstErrorId)?.scrollIntoView({
      behavior: 'smooth',
      block: 'center',
    });
  }

  toast.add({
    title: 'Please check your form',
    description: 'Fix the highlighted fields and try again.',
    color: 'warning',
    duration: 10000,
  });
}

async function copyEventLink() {
  if (!shareUrl.value) return;
  try {
    await navigator.clipboard.writeText(shareUrl.value);
    toast.add({
      title: 'Link copied',
      color: 'success',
    });
  } catch {
    toast.add({
      title: 'Copy failed',
      description: 'Could not copy event link.',
      color: 'error',
      duration: 10000,
    });
  }
}
</script>

<template>
  <USlideover
    v-model:open="open"
    side="right"
    inset
    :title="isEdit ? 'Edit event' : 'Create an event'"
    :description="
      success || isEdit
        ? undefined
        : step === 'details'
          ? 'Step 1 of 2: Details'
          : 'Step 2 of 2: Registration form'
    "
    close-icon="i-material-symbols:close-small"
    :ui="{
      // Wide enough for Back, Discard and Update on one row.
      content: 'bg-surface sm:max-w-lg',
      header: 'border-b-2 border-raised px-6 py-6',
      title: 'text-sm font-medium tracking-[1.4px] text-ink uppercase',
      description: 'mt-1 text-xs text-subtle',
      body: 'px-6',
    }"
  >
    <template #body>
      <!-- Editing jumps between the two parts; creating walks through them in order. -->
      <UTabs
        v-if="isEdit"
        v-model="step"
        :items="editTabs"
        :content="false"
        color="neutral"
        variant="pill"
        :ui="{
          root: 'pt-2 pb-6',
          list: 'w-full rounded-lg bg-raised/60 p-1',
          indicator: 'bg-raised',
          trigger:
            'flex-1 rounded-sm px-4 py-2 data-[state=active]:text-ink data-[state=inactive]:text-subtle',
        }"
      />

      <div v-if="success" class="flex h-full items-center justify-center">
        <div
          class="mx-auto flex flex-col items-center justify-center text-center"
        >
          <Icon
            name="i-material-symbols:verified"
            class="size-24 text-success-ink"
          />
          <div
            class="mt-8 mb-4 text-xl font-semibold leading-none tracking-[2px] whitespace-nowrap text-success-ink uppercase"
          >
            Your event is now live
          </div>
          <div class="mb-6 max-w-60 text-sm leading-normal text-muted">
            Share the link in your group or community to invite people.
          </div>
          <UButton
            label="Copy Event Link"
            class="cursor-pointer h-10 text-sm rounded-full px-5 font-semibold"
            @click="copyEventLink"
          />
        </div>
      </div>

      <div
        v-else-if="step === 'questions'"
        class="flex flex-col gap-6 py-2 pb-4"
      >
        <p class="text-sm leading-relaxed text-subtle">
          Everyone gives their name and email. Add questions only if you need
          more, like dietary needs or how they heard about the event. Keep it
          short: every question is one more step before they&nbsp;register.
        </p>
        <FormQuestionsEditor
          v-model="state.fields"
          :templates="templates ?? []"
          :has-responses="hasRegistrations"
          nested
          no-files
        >
          <template #fixed>
            <section
              class="flex flex-col gap-4 rounded-lg bg-ink/3 px-5 pt-6 pb-5"
              aria-label="Questions every registration form has"
            >
              <div class="flex items-center justify-between gap-4">
                <p class="text-sm font-medium text-ink">Name and email</p>
                <span class="text-xs text-subtle">Always asked</span>
              </div>
              <div
                v-for="label in ['Full name', 'Email address']"
                :key="label"
                class="flex flex-col gap-1.5"
              >
                <p class="text-sm text-ink">{{ label }}*</p>
                <div class="h-10 rounded-[4px] border border-line bg-raised" />
              </div>
            </section>
          </template>
        </FormQuestionsEditor>
      </div>

      <UForm
        v-else
        :schema="schema"
        :state="state"
        class="flex flex-col gap-8 py-2 pb-4"
        @submit="onSubmit"
        @error="onFormError"
      >
        <section class="flex flex-col gap-6">
          <div class="space-y-2">
            <p class="text-sm text-ink">Cover Photo</p>
            <p class="text-sm text-subtle">
              Suggested ratio 4:3. Max Size 5 MB. JPEG, PNG or WebP.
            </p>
          </div>

          <div
            class="relative aspect-4/3 w-full overflow-hidden rounded-lg border border-raised"
            :class="cover ? '' : 'bg-canvas/50'"
          >
            <img
              v-if="cover?.source === 'local'"
              :src="cover.previewUrl"
              alt="Cover photo preview"
              class="size-full object-cover"
            />
            <UiSkeletonImage
              v-else-if="cover"
              :src="cover.previewUrl"
              alt="Cover photo preview"
              width="448"
              class="size-full object-cover"
            />
            <div class="absolute inset-0 flex items-center justify-center">
              <UButton
                :label="cover ? 'Upload New Photo' : 'Upload Cover Photo'"
                leading-icon="i-lucide-upload"
                color="neutral"
                class="h-10 cursor-pointer rounded-full bg-raised pr-6 pl-5 text-sm font-medium text-ink hover:bg-line"
                @click="triggerCoverUpload"
              />
            </div>
            <input
              ref="coverInputRef"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              class="hidden"
              @change="onCoverChange"
            />
          </div>
        </section>

        <section class="flex flex-col gap-6">
          <div class="space-y-2">
            <p class="text-sm text-ink">Page Theme</p>
            <p class="text-sm text-subtle">
              Tints the event page and its registration&nbsp;form.
            </p>
          </div>
          <UiPageThemeField
            v-model:color="state.themeColor"
            v-model:mode="state.themeMode"
            default-hint="Default uses your community's page&nbsp;theme."
          />
        </section>

        <section class="flex flex-col gap-6">
          <div class="space-y-2">
            <p class="text-sm text-ink">Add Event Photos</p>
            <p class="text-sm text-subtle">
              Suggested ratio 4:3. Max Size 5 MB for Each. JPEGs, PNGs or WebPs.
            </p>
          </div>

          <div
            v-if="!photos.length"
            class="relative aspect-4/3 w-full overflow-hidden rounded-lg border border-raised bg-canvas/50"
          >
            <div class="absolute inset-0 flex items-center justify-center">
              <UButton
                label="Upload Up to 4 Photos"
                leading-icon="i-lucide-upload"
                color="neutral"
                class="h-10 cursor-pointer rounded-full bg-raised pr-6 pl-5 text-sm font-medium text-ink hover:bg-line"
                @click="triggerPhotosUpload"
              />
            </div>
          </div>

          <div v-else class="flex flex-col gap-6">
            <div class="grid grid-cols-2 gap-2">
              <div
                v-for="photo in photos"
                :key="photo.id"
                class="relative aspect-4/3 overflow-hidden rounded-lg"
              >
                <img
                  v-if="photo.source === 'local'"
                  :src="photo.previewUrl"
                  alt="Event photo preview"
                  class="size-full object-cover"
                />
                <UiSkeletonImage
                  v-else
                  :src="photo.previewUrl"
                  alt="Event photo preview"
                  width="224"
                  class="size-full object-cover"
                />
                <UTooltip text="Remove photo">
                  <button
                    type="button"
                    class="absolute top-2 right-2 flex size-7 cursor-pointer items-center justify-center rounded-full bg-dark/80 text-white hover:bg-dark"
                    aria-label="Remove photo"
                    @click="removePhoto(photo.id)"
                  >
                    <UIcon name="i-lucide-x" class="size-4" />
                  </button>
                </UTooltip>
              </div>
            </div>

            <div v-if="remainingPhotoSlots > 0" class="flex justify-center">
              <UButton
                label="Add Photos"
                color="neutral"
                class="h-10 cursor-pointer rounded-full bg-raised px-6 text-sm font-medium text-ink hover:bg-line"
                @click="triggerPhotosUpload"
              />
            </div>
          </div>

          <input
            ref="photosInputRef"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            class="hidden"
            @change="onPhotosChange"
          />
        </section>

        <UFormField label="Event Name" name="title" :class="formFieldClass">
          <UInput v-model="state.title" class="w-full" :ui="inputUi" />
        </UFormField>

        <UFormField
          label="Description"
          name="description"
          :class="formFieldClass"
        >
          <UiRichTextEditor
            v-model="state.description"
            placeholder="Describe your event"
          />
        </UFormField>

        <UFormField label="Date" name="date" :class="formFieldClass">
          <UPopover
            v-model:open="isDatePickerOpen"
            :content="{ align: 'start', side: 'bottom', sideOffset: 8 }"
            :ui="{
              content: 'border border-line bg-surface',
            }"
          >
            <button
              type="button"
              class="flex h-11.75 w-full cursor-pointer items-center justify-between rounded-[4px] border border-line bg-raised px-4 text-left text-sm"
              :class="state.date ? 'text-ink' : 'text-ink/50'"
            >
              <span>{{ dateLabel }}</span>
              <UIcon name="i-lucide-calendar" class="size-5 text-subtle" />
            </button>

            <template #content="{ close }">
              <UCalendar
                v-model="selectedDate"
                class="p-2"
                @update:model-value="() => close()"
              />
            </template>
          </UPopover>
        </UFormField>

        <div class="grid grid-cols-2 gap-3">
          <UFormField
            label="Start Time"
            name="startTime"
            :class="formFieldClass"
          >
            <USelect
              v-model="state.startTime"
              :items="timeOptions"
              value-key="value"
              color="neutral"
              class="w-full"
              :ui="selectUi"
            />
          </UFormField>

          <UFormField label="End Time" name="endTime" :class="formFieldClass">
            <USelect
              v-model="state.endTime"
              :items="timeOptions"
              value-key="value"
              color="neutral"
              class="w-full"
              :ui="selectUi"
            />
          </UFormField>
        </div>

        <UFormField
          label="Time Zone"
          name="timeZone"
          :help="
            event
              ? undefined
              : 'Starts as your community’s zone. Change it for an event held\u00A0elsewhere.'
          "
          :class="formFieldClass"
        >
          <UiTimeZoneField v-model="state.timeZone" />
        </UFormField>

        <UFormField
          label="Format"
          name="format"
          :help="
            isFormatLocked
              ? 'People have registered, so the format can’t\u00A0change.'
              : undefined
          "
          :class="formFieldClass"
        >
          <USelect
            v-model="state.format"
            :items="formatOptions"
            value-key="value"
            color="neutral"
            class="w-full"
            :disabled="isFormatLocked"
            :ui="selectUi"
          />
        </UFormField>

        <template v-if="state.format === 'in_person'">
          <UFormField label="Location" name="location" :class="formFieldClass">
            <UInput
              v-model="state.location"
              placeholder="Venue address"
              class="w-full"
              :ui="inputUi"
            />
          </UFormField>

          <UFormField
            label="Google Maps link"
            name="mapUrl"
            :class="formFieldClass"
          >
            <UInput
              v-model="state.mapUrl"
              type="url"
              class="w-full"
              :ui="inputUi"
            />
          </UFormField>
        </template>

        <template v-else>
          <UFormField
            label="Meeting link"
            name="meetingUrl"
            help="Zoom, Google Meet or any other link. Only registered people get it, through their own join&nbsp;link."
            :class="formFieldClass"
          >
            <UInput
              v-model="state.meetingUrl"
              type="url"
              placeholder="https://"
              class="w-full"
              :ui="inputUi"
            />
          </UFormField>

          <template v-if="isEdit">
            <UFormField
              label="Recording link"
              name="recordingUrl"
              help="Shown after the event, and sent in the after-event&nbsp;email."
              :class="formFieldClass"
            >
              <UInput
                v-model="state.recordingUrl"
                type="url"
                placeholder="https://"
                class="w-full"
                :ui="inputUi"
              />
            </UFormField>

            <UFormField
              label="Who can see the recording"
              name="recordingVisibility"
              :class="formFieldClass"
            >
              <USelect
                v-model="state.recordingVisibility"
                :items="recordingVisibilityOptions"
                value-key="value"
                color="neutral"
                class="w-full"
                :ui="selectUi"
              />
            </UFormField>
          </template>
        </template>

        <div class="flex flex-col gap-3">
          <p class="text-sm font-medium text-ink">Capacity</p>
          <button
            type="button"
            class="flex h-11.75 w-full cursor-pointer items-center justify-between rounded-[4px] border border-line bg-raised px-4 text-left text-sm text-ink"
            @click="openCapacityEditor"
          >
            <span>{{
              state.capacity === null ? 'Unlimited' : state.capacity
            }}</span>
            <UIcon name="i-lucide-pencil" class="size-5 text-subtle" />
          </button>

          <div
            v-if="isCapacityEditorOpen"
            class="flex flex-col gap-4 rounded-[4px] border border-line bg-raised p-4"
          >
            <div class="space-y-2">
              <p class="text-sm text-ink">Set Capacity Limit</p>
              <p class="text-sm text-subtle">
                No more people can register after the capacity limit is reached.
              </p>
            </div>
            <UInput
              v-model="capacityDraft"
              type="number"
              min="1"
              class="w-full"
              :ui="inputUi"
            />
            <div class="flex items-center justify-end gap-2">
              <UButton
                label="Remove Limit"
                color="neutral"
                class="h-10 cursor-pointer rounded-full bg-transparent px-5 text-sm font-medium text-ink hover:bg-ink/10!"
                @click="removeCapacityLimit"
              />
              <UButton
                label="Set Limit"
                color="neutral"
                class="h-10 cursor-pointer rounded-full bg-ink px-5 text-sm font-medium text-ink-inverse hover:bg-ink/90"
                @click="setCapacityLimit"
              />
            </div>
          </div>
        </div>

        <div
          v-if="state.capacity !== null"
          class="flex items-start justify-between gap-4"
        >
          <div class="space-y-1">
            <p class="text-sm font-medium text-ink">Waitlist when full</p>
            <p class="text-sm text-subtle">
              People can join a waitlist once the event is full. You approve who
              gets a freed&nbsp;spot.
            </p>
          </div>
          <USwitch
            v-model="state.waitlistEnabled"
            color="neutral"
            aria-label="Waitlist when full"
          />
        </div>

        <div class="flex items-start justify-between gap-4">
          <div class="space-y-1">
            <p class="text-sm font-medium text-ink">Registration open</p>
            <p class="text-sm text-subtle">
              Turn off to stop new&nbsp;registrations.
            </p>
          </div>
          <USwitch
            v-model="isRegistrationOpen"
            color="neutral"
            aria-label="Registration open"
          />
        </div>

        <div v-if="isRegistrationOpen" class="flex flex-col gap-4">
          <div class="flex items-start justify-between gap-4">
            <div class="space-y-1">
              <p class="text-sm font-medium text-ink">Close automatically</p>
              <p class="text-sm text-subtle">
                Stop new registrations at a set date and&nbsp;time.
              </p>
            </div>
            <USwitch
              v-model="state.hasRegistrationCloseDate"
              color="neutral"
              aria-label="Close registration automatically"
            />
          </div>
          <div
            v-if="state.hasRegistrationCloseDate"
            class="grid grid-cols-1 gap-3 sm:grid-cols-2"
          >
            <UFormField name="registrationCloseDate">
              <UPopover
                v-model:open="isCloseDatePickerOpen"
                :content="{ align: 'start', side: 'bottom', sideOffset: 8 }"
                :ui="{ content: 'border border-line bg-surface' }"
              >
                <button
                  type="button"
                  aria-label="Registration close date"
                  class="flex h-11.75 w-full cursor-pointer items-center justify-between rounded-[4px] border border-line bg-raised px-4 text-left text-sm"
                  :class="
                    state.registrationCloseDate ? 'text-ink' : 'text-ink/50'
                  "
                >
                  <span>{{ closeDateLabel }}</span>
                  <UIcon name="i-lucide-calendar" class="size-5 text-subtle" />
                </button>
                <template #content="{ close }">
                  <UCalendar
                    v-model="selectedCloseDate"
                    class="p-2"
                    @update:model-value="() => close()"
                  />
                </template>
              </UPopover>
            </UFormField>
            <USelect
              v-model="state.registrationCloseTime"
              :items="closeTimeOptions"
              value-key="value"
              color="neutral"
              aria-label="Registration close time"
              class="w-full"
              :ui="selectUi"
            />
            <p class="text-xs text-subtle sm:col-span-2">
              Times are in {{ timeZoneName(state.timeZone) }}.
            </p>
          </div>
        </div>

        <div class="flex items-start justify-between gap-4">
          <div class="space-y-1">
            <p class="text-sm font-medium text-ink">Need approval?</p>
            <p class="text-sm text-subtle">
              Approve or decline each person before they get their&nbsp;ticket.
            </p>
          </div>
          <USwitch
            v-model="needsApproval"
            color="neutral"
            aria-label="Need approval"
          />
        </div>
      </UForm>
    </template>

    <template v-if="!success" #footer>
      <div class="flex w-full flex-wrap items-center justify-end gap-2">
        <!-- Three buttons don't fit one row on phones: Back shows only its icon there and Discard drops "changes". -->
        <UButton
          v-if="!isEdit && step === 'questions'"
          leading-icon="i-lucide-arrow-left"
          color="neutral"
          :disabled="isSubmitting"
          class="mr-auto h-10 cursor-pointer justify-center rounded-full bg-raised pr-6 pl-5 text-sm font-medium text-ink hover:bg-line disabled:bg-raised max-sm:w-10 max-sm:px-0"
          @click="
            () => {
              step = 'details';
            }
          "
        >
          <span class="max-sm:sr-only">Back</span>
        </UButton>
        <UButton
          v-if="hasUnsavedChanges"
          color="neutral"
          variant="ghost"
          :disabled="isSubmitting"
          class="h-10 cursor-pointer rounded-full px-5 text-sm font-medium text-subtle hover:bg-raised hover:text-ink max-sm:px-3"
          @click="discardChanges"
        >
          Discard<span class="max-sm:hidden">&nbsp;changes</span>
        </UButton>
        <UButton
          v-if="!isEdit && step === 'details'"
          label="Continue"
          trailing-icon="i-lucide-arrow-right"
          color="neutral"
          class="h-10 cursor-pointer rounded-full bg-ink pr-5 pl-6 text-sm font-medium text-ink-inverse hover:bg-ink/90"
          @click="continueToQuestions"
        />
        <UButton
          v-else
          :label="isEdit ? 'Update Changes' : 'Create an Event'"
          leading-icon="i-lucide-check"
          color="neutral"
          :loading="isCreating || isUpdating"
          class="h-10 cursor-pointer rounded-full bg-ink pr-6 pl-5 text-sm font-medium text-ink-inverse hover:bg-ink/90"
          @click="submitFromFooter"
        />
      </div>
    </template>
  </USlideover>
</template>

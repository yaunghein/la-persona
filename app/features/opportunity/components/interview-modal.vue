<script setup lang="ts">
import { parseDate, type DateValue } from '@internationalized/date';
import { format, parseISO } from 'date-fns';
import { eventTimeOptions } from '~~/shared/utils/event-datetime';
import {
  INTERVIEW_FORMAT_LABELS,
  INTERVIEW_FORMATS,
  OPPORTUNITY_NOTE_MAX,
  type InterviewDetails,
  type InterviewDetailsInput,
  type InterviewFormat,
  type OpportunityOrganizer,
} from '~~/shared/contracts/opportunity';
import {
  timeZoneName,
  zonedDateTime,
  zonedDateValue,
  zonedTimeValue,
} from '~~/shared/utils/time-zone';

// Interview details asked before an application moves to Interview, or to reschedule.
const props = defineProps<{
  applicantName: string;
  /** Set when rescheduling. */
  interview: InterviewDetails | null;
  note: string | null;
  organizers: OpportunityOrganizer[];
  defaultContactId: string;
  /** The community's zone, which the time is typed and emailed in. */
  timeZone: string;
  pending?: boolean;
}>();

const open = defineModel<boolean>('open', { required: true });

const emit = defineEmits<{
  confirm: [details: { interview: InterviewDetailsInput; note: string | null }];
}>();

const state = reactive({
  format: 'online' as InterviewFormat,
  hasTime: true,
  date: '',
  time: '10:00',
  meetingUrl: '',
  address: '',
  mapUrl: '',
  contactUserId: '',
  note: '',
});
const errors = ref<Record<string, string>>({});
const isDatePickerOpen = ref(false);

watch(open, (isOpen) => {
  if (!isOpen) return;
  const interview = props.interview;
  const at = interview?.at ?? null;
  Object.assign(state, {
    format: interview?.format ?? 'online',
    hasTime: interview ? !!at : true,
    date: at ? zonedDateValue(at, props.timeZone) : '',
    time: at ? zonedTimeValue(at, props.timeZone) : '10:00',
    meetingUrl: interview?.meetingUrl ?? '',
    address: interview?.address ?? '',
    mapUrl: interview?.mapUrl ?? '',
    contactUserId: interview?.contact?.userId ?? props.defaultContactId,
    note: props.interview ? (props.note ?? '') : '',
  });
  errors.value = {};
});

const formatItems = INTERVIEW_FORMATS.map((value) => ({
  label: INTERVIEW_FORMAT_LABELS[value],
  value,
}));
const contactItems = computed(() =>
  props.organizers.map((organizer) => ({
    label: organizer.name,
    value: organizer.userId,
  }))
);
const timeOptions = computed(() => eventTimeOptions([state.time]));

// Past days can't be picked; the server rejects them too.
const minDate = computed(() =>
  parseDate(zonedDateValue(new Date(), props.timeZone))
);
const selectedDate = computed<DateValue | null>({
  get: () => (state.date ? parseDate(state.date) : null),
  set(value) {
    if (!value || Array.isArray(value) || !('year' in value)) return;
    state.date = value.toString();
  },
});
const dateLabel = computed(() =>
  state.date ? format(parseISO(state.date), 'd MMM yyyy') : 'Select a date'
);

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

const isHttps = (value: string) => /^https:\/\/\S+$/.test(value.trim());

function confirm() {
  const next: Record<string, string> = {};
  if (state.format === 'online' && !isHttps(state.meetingUrl)) {
    next.meetingUrl = 'Add the meeting link, starting with https://';
  }
  if (state.format === 'on_site' && !state.address.trim()) {
    next.address = 'Add the address.';
  }
  if (state.mapUrl.trim() && !isHttps(state.mapUrl)) {
    next.mapUrl = 'Use a link starting with https://';
  }
  if (state.hasTime && !state.date) next.date = 'Pick the date.';
  errors.value = next;
  if (Object.keys(next).length) return;

  emit('confirm', {
    interview: {
      format: state.format,
      at: state.hasTime
        ? zonedDateTime(state.date, state.time, props.timeZone).toISOString()
        : null,
      meetingUrl:
        state.format === 'online' ? state.meetingUrl.trim() || null : null,
      address: state.format === 'on_site' ? state.address.trim() || null : null,
      mapUrl: state.format === 'on_site' ? state.mapUrl.trim() || null : null,
      contactUserId: state.contactUserId,
    },
    note: state.note.trim() || null,
  });
}

function close() {
  open.value = false;
}
</script>

<template>
  <UModal
    v-model:open="open"
    :dismissible="!pending"
    :title="interview ? 'Edit interview' : 'Invite to interview'"
    :ui="{
      content: 'sm:max-w-120 rounded-lg bg-surface',
      title: 'text-sm font-medium uppercase tracking-widest text-ink',
      body: 'px-5 py-4 sm:px-6 sm:py-5',
    }"
  >
    <template #body>
      <div class="flex flex-col gap-6">
        <p class="text-sm text-subtle">
          {{ applicantName }} gets these details by email and on their
          application. You'll still reach out to them&nbsp;yourself.
        </p>

        <UFormField label="Format" name="format" :class="formFieldClass">
          <USelect
            v-model="state.format"
            :items="formatItems"
            value-key="value"
            color="neutral"
            class="w-full"
            :ui="selectUi"
          />
        </UFormField>

        <div class="flex items-start justify-between gap-4">
          <div class="space-y-1">
            <p class="text-sm font-medium text-ink">Date and time set</p>
            <p class="text-sm text-subtle">
              Turn off to say it's to be arranged. Add the time&nbsp;later.
            </p>
          </div>
          <USwitch
            v-model="state.hasTime"
            color="neutral"
            aria-label="Date and time set"
          />
        </div>

        <div v-if="state.hasTime" class="flex flex-col gap-2">
          <div class="grid grid-cols-2 gap-3">
            <UFormField
              label="Date"
              name="date"
              :error="errors.date"
              :class="formFieldClass"
            >
              <UPopover
                v-model:open="isDatePickerOpen"
                :content="{ align: 'start', side: 'bottom', sideOffset: 8 }"
                :ui="{ content: 'border border-line bg-surface' }"
              >
                <button
                  type="button"
                  class="flex h-11.75 w-full cursor-pointer items-center justify-between rounded-[4px] border border-line bg-raised px-4 text-left text-sm"
                  :class="state.date ? 'text-ink' : 'text-ink/50'"
                >
                  <span>{{ dateLabel }}</span>
                  <UIcon name="i-lucide-calendar" class="size-5 text-subtle" />
                </button>
                <template #content="{ close: closePicker }">
                  <UCalendar
                    v-model="selectedDate"
                    :min-value="minDate"
                    class="p-2"
                    @update:model-value="() => closePicker()"
                  />
                </template>
              </UPopover>
            </UFormField>
            <UFormField label="Time" name="time" :class="formFieldClass">
              <USelect
                v-model="state.time"
                :items="timeOptions"
                value-key="value"
                color="neutral"
                class="w-full"
                :ui="selectUi"
              />
            </UFormField>
          </div>
          <p class="text-xs text-subtle">
            Times are in {{ timeZoneName(timeZone) }}.
          </p>
        </div>

        <UFormField
          v-if="state.format === 'online'"
          label="Meeting link"
          name="meetingUrl"
          required
          :error="errors.meetingUrl"
          :class="formFieldClass"
        >
          <UInput
            v-model="state.meetingUrl"
            type="url"
            placeholder="https://meet.google.com/…"
            class="w-full"
            :ui="inputUi"
          />
        </UFormField>

        <template v-if="state.format === 'on_site'">
          <UFormField
            label="Address"
            name="address"
            required
            :error="errors.address"
            :class="formFieldClass"
          >
            <UTextarea
              v-model="state.address"
              :rows="2"
              :maxlength="300"
              autoresize
              class="w-full"
              :ui="{
                base: 'rounded-[4px] border-line bg-raised text-sm text-ink placeholder:text-ink/50',
              }"
            />
          </UFormField>
          <UFormField
            label="Google Maps link"
            name="mapUrl"
            :error="errors.mapUrl"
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

        <UFormField
          label="Point of contact"
          name="contact"
          :class="formFieldClass"
        >
          <USelect
            v-model="state.contactUserId"
            :items="contactItems"
            value-key="value"
            color="neutral"
            class="w-full"
            :ui="selectUi"
          />
        </UFormField>

        <UFormField
          label="Note to applicant"
          name="note"
          :class="formFieldClass"
        >
          <UTextarea
            v-model="state.note"
            :rows="3"
            :maxlength="OPPORTUNITY_NOTE_MAX"
            autoresize
            placeholder="e.g. Please bring two portfolio pieces."
            class="w-full"
            :ui="{
              base: 'rounded-[4px] border-line bg-raised text-sm text-ink placeholder:text-ink/50',
            }"
          />
        </UFormField>
      </div>
    </template>

    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton
          label="Cancel"
          color="neutral"
          variant="ghost"
          class="h-10 rounded-full px-5 text-sm"
          :disabled="pending"
          @click="close"
        />
        <UButton
          :label="interview ? 'Update Interview' : 'Send Invitation'"
          :leading-icon="
            interview ? 'i-lucide-check' : 'i-lucide-calendar-heart'
          "
          color="neutral"
          :loading="pending"
          class="h-10 cursor-pointer rounded-full bg-ink pr-6 pl-5 text-sm font-medium text-ink-inverse hover:bg-ink/90"
          @click="confirm"
        />
      </div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import { parseDate, type DateValue } from '@internationalized/date';
import { format, parseISO } from 'date-fns';
import { eventTimeOptions } from '~~/shared/utils/event-datetime';
import {
  timeZoneName,
  zonedDateTime,
  zonedDateValue,
  zonedTimeValue,
} from '~~/shared/utils/time-zone';
import {
  FORM_NOTIFY_MAX,
  visibleFormFields,
  type FormDetail,
  type UpdateFormRequest,
} from '~~/shared/contracts/form';
import type { OpportunityOrganizer } from '~~/shared/contracts/opportunity';
import type { BackgroundTheme } from '~~/shared/utils/constants';

const props = defineProps<{
  form: FormDetail;
  organizers: OpportunityOrganizer[];
  currentUserId: string;
  /** The organization's zone, which the close time is typed in. */
  timeZone: string;
}>();

const emit = defineEmits<{
  save: [changes: Omit<UpdateFormRequest, 'expectedUpdatedAt'>];
  archive: [];
  restore: [];
  delete: [];
}>();

type SettingsState = {
  isOpen: boolean;
  hasCloseDate: boolean;
  closeDate: string;
  closeTime: string;
  hasLimit: boolean;
  limit: string;
  notifies: boolean;
  notifyUserIds: string[];
  themeColor: string | null;
  themeMode: BackgroundTheme | null;
};

function toState(form: FormDetail): SettingsState {
  const closesAt = form.closesAt;
  return {
    isOpen: form.isOpen,
    hasCloseDate: !!closesAt,
    closeDate: closesAt ? zonedDateValue(closesAt, props.timeZone) : '',
    closeTime: closesAt ? zonedTimeValue(closesAt, props.timeZone) : '18:00',
    hasLimit: form.maxSubmissions !== null,
    limit: form.maxSubmissions ? String(form.maxSubmissions) : '',
    notifies: form.notifyUserIds.length > 0,
    notifyUserIds: [...form.notifyUserIds],
    themeColor: form.themeColor,
    themeMode: form.themeMode,
  };
}

const state = reactive<SettingsState>(toState(props.form));
const savedSnapshot = ref(JSON.stringify(state));
const isDatePickerOpen = ref(false);

// A save from the other tab also changes the form; keep edits in progress
// here unless this tab is the one that saved.
let isAwaitingOwnSave = false;
watch(
  () => props.form.updatedAt,
  () => {
    if (isDirty.value && !isAwaitingOwnSave) return;
    isAwaitingOwnSave = false;
    Object.assign(state, toState(props.form));
    savedSnapshot.value = JSON.stringify(state);
  }
);

const isDirty = computed(() => JSON.stringify(state) !== savedSnapshot.value);
const hasQuestions = computed(
  () => visibleFormFields(props.form.fields).length > 0
);
const closedExplanation = computed(() =>
  formClosedExplanation(props.form.closedReason, props.form.maxSubmissions)
);
const timeOptions = computed(() => eventTimeOptions([state.closeTime]));

// Switching on starts with the person who did it, or the only organizer.
watch(
  () => state.notifies,
  (notifies) => {
    if (!notifies || state.notifyUserIds.length) return;
    const only = props.organizers.length === 1 ? props.organizers[0] : null;
    state.notifyUserIds = [only?.userId ?? props.currentUserId];
  }
);
const organizerItems = computed(() =>
  props.organizers.map((organizer) => ({
    label:
      organizer.userId === props.currentUserId
        ? `${organizer.name} (you)`
        : organizer.name,
    value: organizer.userId,
    disabled:
      state.notifyUserIds.length >= FORM_NOTIFY_MAX &&
      !state.notifyUserIds.includes(organizer.userId),
  }))
);

const selectedDate = computed<DateValue | null>({
  get: () => (state.closeDate ? parseDate(state.closeDate) : null),
  set(value) {
    if (!value || Array.isArray(value) || !('year' in value)) return;
    state.closeDate = value.toString();
  },
});
const dateLabel = computed(() =>
  state.closeDate
    ? format(parseISO(state.closeDate), 'd MMM yyyy')
    : 'Select a date'
);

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

const toast = useToast();

function save() {
  const limit = Number(state.limit);
  if (state.hasLimit && (!Number.isInteger(limit) || limit < 1)) {
    toast.add({
      title: 'Please check your settings',
      description: 'The response limit must be a whole number above zero.',
      color: 'warning',
    });
    return;
  }
  if (state.hasCloseDate && !state.closeDate) {
    toast.add({
      title: 'Please check your settings',
      description: 'Pick the date the form should close.',
      color: 'warning',
    });
    return;
  }
  if (state.notifies && !state.notifyUserIds.length) {
    toast.add({
      title: 'Please check your settings',
      description: 'Choose who gets the response emails.',
      color: 'warning',
    });
    return;
  }
  isAwaitingOwnSave = true;
  emit('save', {
    isOpen: state.isOpen,
    closesAt: state.hasCloseDate
      ? zonedDateTime(
          state.closeDate,
          state.closeTime,
          props.timeZone
        ).toISOString()
      : null,
    maxSubmissions: state.hasLimit ? limit : null,
    notifyUserIds: state.notifies ? state.notifyUserIds : [],
    themeColor: state.themeColor,
    themeMode: state.themeMode,
  });
}

function discard() {
  Object.assign(state, toState(props.form));
}

defineExpose({ isDirty, save, discard });
</script>

<template>
  <div class="flex flex-col gap-6">
    <div
      v-if="closedExplanation"
      class="flex items-start gap-3 rounded-lg bg-surface p-5"
    >
      <UIcon
        name="i-lucide-circle-pause"
        class="mt-0.5 size-5 shrink-0 text-ink"
      />
      <div class="space-y-1">
        <p class="text-sm font-medium text-ink">
          Not taking responses • {{ formStatusLabel(form.closedReason) }}
        </p>
        <p class="text-sm text-subtle">{{ closedExplanation }}</p>
      </div>
    </div>

    <section class="flex flex-col gap-6 rounded-lg bg-surface p-6">
      <div class="flex items-start justify-between gap-4">
        <div class="space-y-1">
          <p class="text-sm font-medium text-ink">Accepting responses</p>
          <p class="text-sm text-subtle">
            <template v-if="hasQuestions">
              Turn off to stop new responses on every&nbsp;QR.
            </template>
            <template v-else>
              Add at least one question before opening the&nbsp;form.
            </template>
          </p>
        </div>
        <USwitch
          v-model="state.isOpen"
          color="neutral"
          :disabled="!hasQuestions && !state.isOpen"
          aria-label="Accepting responses"
        />
      </div>

      <div class="flex flex-col gap-4 border-t border-line pt-6">
        <div class="flex items-start justify-between gap-4">
          <div class="space-y-1">
            <p class="text-sm font-medium text-ink">Close automatically</p>
            <p class="text-sm text-subtle">
              Stop taking responses at a set date and&nbsp;time.
            </p>
          </div>
          <USwitch
            v-model="state.hasCloseDate"
            color="neutral"
            aria-label="Close automatically"
          />
        </div>
        <div
          v-if="state.hasCloseDate"
          class="grid grid-cols-1 gap-3 sm:grid-cols-2"
        >
          <UPopover
            v-model:open="isDatePickerOpen"
            :content="{ align: 'start', side: 'bottom', sideOffset: 8 }"
            :ui="{ content: 'border border-line bg-surface' }"
          >
            <button
              type="button"
              aria-label="Close date"
              class="flex h-11.75 w-full cursor-pointer items-center justify-between rounded-[4px] border border-line bg-raised px-4 text-left text-sm"
              :class="state.closeDate ? 'text-ink' : 'text-ink/50'"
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
          <USelect
            v-model="state.closeTime"
            :items="timeOptions"
            value-key="value"
            color="neutral"
            aria-label="Close time"
            class="w-full"
            :ui="selectUi"
          />
          <p class="text-xs text-subtle sm:col-span-2">
            Times are in {{ timeZoneName(timeZone) }}.
          </p>
        </div>
      </div>

      <div class="flex flex-col gap-4 border-t border-line pt-6">
        <div class="flex items-start justify-between gap-4">
          <div class="space-y-1">
            <p class="text-sm font-medium text-ink">Limit responses</p>
            <p class="text-sm text-subtle">
              Close the form after a number of responses ({{
                form.submissionCount
              }}&nbsp;so&nbsp;far).
            </p>
          </div>
          <USwitch
            v-model="state.hasLimit"
            color="neutral"
            aria-label="Limit responses"
          />
        </div>
        <UInput
          v-if="state.hasLimit"
          v-model="state.limit"
          type="number"
          min="1"
          inputmode="numeric"
          aria-label="Maximum responses"
          class="w-full sm:w-60"
          :ui="{ ...inputUi, trailing: 'pe-4' }"
        >
          <template #trailing>
            <span class="text-sm text-subtle">responses</span>
          </template>
        </UInput>
      </div>

      <div class="flex flex-col gap-4 border-t border-line pt-6">
        <div class="flex items-start justify-between gap-4">
          <div class="space-y-1">
            <p class="text-sm font-medium text-ink">Email new responses</p>
            <p class="text-sm text-subtle">
              Organizers get an email with the answers each time someone
              submits. Up to {{ FORM_NOTIFY_MAX }}&nbsp;people.
            </p>
          </div>
          <USwitch
            v-model="state.notifies"
            color="neutral"
            aria-label="Email new responses"
          />
        </div>
        <USelect
          v-if="state.notifies && organizers.length > 1"
          v-model="state.notifyUserIds"
          :items="organizerItems"
          value-key="value"
          multiple
          color="neutral"
          placeholder="Choose organizers"
          aria-label="Organizers to email"
          class="w-full sm:w-96"
          :ui="selectUi"
        />
      </div>
    </section>

    <section class="flex flex-col gap-6 rounded-lg bg-surface p-6">
      <div class="space-y-1">
        <p class="text-sm font-medium text-ink">Page theme</p>
        <p class="text-sm text-subtle">
          Tints the page people fill the form&nbsp;on.
        </p>
      </div>
      <UiPageThemeField
        v-model:color="state.themeColor"
        v-model:mode="state.themeMode"
        default-hint="Default uses the page theme in your&nbsp;Settings."
      />
    </section>

    <div class="mt-6 flex flex-col gap-3">
      <h2
        class="px-1 text-base font-medium tracking-[0.125rem] uppercase text-error"
      >
        Danger Zone
      </h2>
      <section
        class="flex flex-col gap-6 rounded-lg border border-error/25 bg-error/2.5 p-6"
      >
        <div
          class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div class="space-y-1">
            <p class="text-sm font-medium text-ink">
              {{ form.archivedAt ? 'Restore form' : 'Archive form' }}
            </p>
            <p class="text-sm text-subtle">
              <template v-if="form.archivedAt">
                Bring the form back to your list. Turn on responses again when
                you're&nbsp;ready.
              </template>
              <template v-else>
                Hide the form and stop all responses. Every response is kept,
                and you can restore it any&nbsp;time.
              </template>
            </p>
          </div>
          <UButton
            :label="form.archivedAt ? 'Restore Form' : 'Archive Form'"
            :leading-icon="
              form.archivedAt ? 'i-lucide-archive-restore' : 'i-lucide-archive'
            "
            color="error"
            variant="outline"
            class="h-10 w-fit shrink-0 cursor-pointer rounded-full pr-6 pl-5 text-sm font-medium"
            @click="form.archivedAt ? emit('restore') : emit('archive')"
          />
        </div>

        <div
          class="flex flex-col gap-4 border-t border-line pt-6 sm:flex-row sm:items-center sm:justify-between"
        >
          <div class="space-y-1">
            <p class="text-sm font-medium text-ink">Delete form</p>
            <p class="text-sm text-subtle">
              Delete the form, its responses, QRs and uploaded files for good.
              Printed QRs stop working. This can't be&nbsp;undone.
            </p>
          </div>
          <UButton
            label="Delete Form"
            leading-icon="i-lucide-trash-2"
            color="error"
            class="h-10 w-fit shrink-0 cursor-pointer rounded-full pr-6 pl-5 text-sm font-medium"
            @click="emit('delete')"
          />
        </div>
      </section>
    </div>
  </div>
</template>

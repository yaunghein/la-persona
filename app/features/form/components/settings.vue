<script setup lang="ts">
import { parseDate, type DateValue } from '@internationalized/date';
import { format } from 'date-fns';
import { eventTimeOptions } from '~~/shared/utils/event-datetime';
import {
  visibleFormFields,
  type FormDetail,
  type UpdateFormRequest,
} from '~~/shared/contracts/form';

const props = defineProps<{
  form: FormDetail;
  saving?: boolean;
}>();

const emit = defineEmits<{
  save: [changes: Omit<UpdateFormRequest, 'expectedUpdatedAt'>];
  archive: [];
  restore: [];
}>();

type SettingsState = {
  isOpen: boolean;
  hasCloseDate: boolean;
  closeDate: string;
  closeTime: string;
  hasLimit: boolean;
  limit: string;
};

function toState(form: FormDetail): SettingsState {
  const closesAt = form.closesAt ? new Date(form.closesAt) : null;
  return {
    isOpen: form.isOpen,
    hasCloseDate: !!closesAt,
    closeDate: closesAt ? format(closesAt, 'yyyy-MM-dd') : '',
    closeTime: closesAt ? format(closesAt, 'HH:mm') : '18:00',
    hasLimit: form.maxSubmissions !== null,
    limit: form.maxSubmissions ? String(form.maxSubmissions) : '',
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

const selectedDate = computed<DateValue | null>({
  get: () => (state.closeDate ? parseDate(state.closeDate) : null),
  set(value) {
    if (!value || Array.isArray(value) || !('year' in value)) return;
    state.closeDate = value.toString();
  },
});
const dateLabel = computed(() =>
  state.closeDate
    ? format(new Date(`${state.closeDate}T00:00`), 'd MMM yyyy')
    : 'Select a date'
);

const formFieldClass =
  '[&_label]:mb-3 [&_label]:text-sm [&_label]:font-medium [&_label]:text-ink';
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
  isAwaitingOwnSave = true;
  emit('save', {
    isOpen: state.isOpen,
    closesAt: state.hasCloseDate
      ? new Date(`${state.closeDate}T${state.closeTime}`).toISOString()
      : null,
    maxSubmissions: state.hasLimit ? limit : null,
  });
}

function discard() {
  Object.assign(state, toState(props.form));
}
</script>

<template>
  <div class="flex max-w-2xl flex-col gap-6 pb-24">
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
              Turn off to stop new responses on every QR&nbsp;code.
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
          <UFormField label="Date" :class="formFieldClass">
            <UPopover
              v-model:open="isDatePickerOpen"
              :content="{ align: 'start', side: 'bottom', sideOffset: 8 }"
              :ui="{ content: 'border border-line bg-surface' }"
            >
              <button
                type="button"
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
          </UFormField>
          <UFormField label="Time" :class="formFieldClass">
            <USelect
              v-model="state.closeTime"
              :items="timeOptions"
              value-key="value"
              color="neutral"
              class="w-full"
              :ui="selectUi"
            />
          </UFormField>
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
        <UFormField
          v-if="state.hasLimit"
          label="Maximum responses"
          :class="formFieldClass"
        >
          <UInput
            v-model="state.limit"
            type="number"
            min="1"
            inputmode="numeric"
            class="w-full sm:w-60"
            :ui="inputUi"
          />
        </UFormField>
      </div>
    </section>

    <section class="flex flex-col gap-4 rounded-lg bg-surface p-6">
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
            Hide the form and stop all responses. Every response is kept, and
            you can restore it any&nbsp;time.
          </template>
        </p>
      </div>
      <UButton
        :label="form.archivedAt ? 'Restore Form' : 'Archive Form'"
        :leading-icon="
          form.archivedAt ? 'i-lucide-archive-restore' : 'i-lucide-archive'
        "
        color="neutral"
        class="h-10 w-fit cursor-pointer rounded-full bg-raised pr-6 pl-5 text-sm font-medium text-ink hover:bg-line"
        @click="form.archivedAt ? emit('restore') : emit('archive')"
      />
    </section>

    <div
      v-if="isDirty"
      class="fixed inset-x-4 bottom-6 z-20 mx-auto flex max-w-xl items-center justify-between gap-4 rounded-full bg-surface py-2 pr-2 pl-6 shadow-lg ring-1 ring-line"
    >
      <p class="text-sm text-ink">Unsaved changes</p>
      <div class="flex items-center gap-2">
        <UButton
          label="Discard"
          color="neutral"
          variant="ghost"
          class="h-10 rounded-full px-5 text-sm"
          :disabled="saving"
          @click="discard"
        />
        <UButton
          label="Save"
          color="neutral"
          class="h-10 cursor-pointer rounded-full bg-ink px-6 text-sm font-medium text-ink-inverse hover:bg-ink/90"
          :loading="saving"
          @click="save"
        />
      </div>
    </div>
  </div>
</template>

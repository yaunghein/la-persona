<script setup lang="ts">
import {
  APPLICATION_STATUS_LABELS,
  OPPORTUNITY_NOTE_MAX,
  type ApplicationStatus,
} from '~~/shared/contracts/opportunity';

// Confirms a status change with an optional note, or (`noteOnly`) just
// rewrites the note on the current status without emailing.
const props = defineProps<{
  applicantName: string;
  status: ApplicationStatus | null;
  noteOnly?: boolean;
  /** The note to start from when editing it. */
  initialNote?: string | null;
  pending?: boolean;
}>();

const open = defineModel<boolean>('open', { required: true });
const emit = defineEmits<{ confirm: [note: string | null] }>();

const note = ref('');
watch(open, (isOpen) => {
  if (isOpen) note.value = props.noteOnly ? (props.initialNote ?? '') : '';
});

const actionLabel = computed(() =>
  props.noteOnly ? 'Update Note' : `Move to ${label.value}`
);

const label = computed(() =>
  props.status ? APPLICATION_STATUS_LABELS[props.status] : ''
);

function close() {
  open.value = false;
}

function confirm() {
  if (props.pending) return;
  emit('confirm', note.value.trim() || null);
}
</script>

<template>
  <UModal
    v-model:open="open"
    :dismissible="!pending"
    :title="noteOnly ? 'Edit note' : `Move to ${label}`"
    :ui="{
      content: 'bg-surface max-w-md',
      title: 'text-sm font-medium uppercase tracking-widest text-ink',
      body: 'pt-4',
      footer: 'justify-end gap-2',
    }"
  >
    <template #body>
      <div class="flex flex-col gap-3">
        <p v-if="noteOnly" class="text-sm text-subtle">
          {{ applicantName }} sees the new note on their application. They
          aren't emailed&nbsp;again.
        </p>
        <p v-else class="text-sm text-subtle">
          {{ applicantName }} sees this change on their application and by
          email, with your note if you add&nbsp;one.
        </p>
        <label for="status-note-input" class="text-sm font-medium text-ink">
          Note to applicant
        </label>
        <UTextarea
          id="status-note-input"
          v-model="note"
          :rows="3"
          :maxlength="OPPORTUNITY_NOTE_MAX"
          autoresize
          autofocus
          placeholder="Optional"
          class="w-full"
          :ui="{
            base: 'rounded-[4px] border-line bg-raised text-sm text-ink placeholder:text-ink/50',
          }"
        />
      </div>
    </template>
    <template #footer>
      <UButton
        label="Cancel"
        color="neutral"
        variant="ghost"
        class="h-10 rounded-full px-5 text-sm"
        :disabled="pending"
        @click="close"
      />
      <UButton
        :label="actionLabel"
        color="neutral"
        class="h-10 cursor-pointer rounded-full bg-ink px-6 text-sm font-medium text-ink-inverse hover:bg-ink/90"
        :loading="pending"
        @click="confirm"
      />
    </template>
  </UModal>
</template>

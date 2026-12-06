<script setup lang="ts">
import {
  APPLICATION_STATUS_LABELS,
  OPPORTUNITY_NOTE_MAX,
  type ApplicationStatus,
} from '~~/shared/contracts/opportunity';

// Declines everyone still undecided at once, with one reason each of them sees.
const props = defineProps<{
  /** Undecided applicants per status (Applied, In review, Shortlisted, Interview). */
  counts: { status: ApplicationStatus; count: number }[];
  /** Pre-fills the reason, e.g. the close note. */
  initialNote?: string | null;
  pending?: boolean;
}>();

const open = defineModel<boolean>('open', { required: true });
const emit = defineEmits<{ confirm: [note: string | null] }>();

const note = ref('');
watch(open, (isOpen) => {
  if (isOpen) note.value = props.initialNote ?? '';
});

const total = computed(() =>
  props.counts.reduce((sum, item) => sum + item.count, 0)
);

function close() {
  open.value = false;
}

function confirm() {
  if (props.pending || !total.value) return;
  emit('confirm', note.value.trim() || null);
}
</script>

<template>
  <UModal
    v-model:open="open"
    :dismissible="!pending"
    title="Decline remaining applicants"
    :ui="{
      content: 'bg-surface max-w-md',
      title: 'text-sm font-medium uppercase tracking-widest text-ink',
      body: 'pt-4',
      footer: 'justify-end gap-2',
    }"
  >
    <template #body>
      <div class="flex flex-col gap-4">
        <p class="text-sm text-subtle">
          Everyone not yet selected moves to Not selected and gets an email,
          with your reason as their note. Selected applicants aren't touched.
          You can still change any one of them&nbsp;later.
        </p>
        <ul class="flex flex-col">
          <li
            v-for="item in counts.filter((row) => row.count)"
            :key="item.status"
            class="flex items-center justify-between border-b border-line py-2.5 text-sm last:border-0"
          >
            <span class="text-subtle">
              {{ APPLICATION_STATUS_LABELS[item.status] }}
            </span>
            <span class="font-bold text-ink tabular-nums">{{
              item.count
            }}</span>
          </li>
        </ul>
        <label for="decline-note-input" class="text-sm font-medium text-ink">
          Reason applicants will see
        </label>
        <UTextarea
          id="decline-note-input"
          v-model="note"
          :rows="3"
          :maxlength="OPPORTUNITY_NOTE_MAX"
          autoresize
          placeholder="e.g. Thank you for applying. We've filled the role, and we'd love to see you apply again."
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
        :label="`Decline ${total} ${total === 1 ? 'Applicant' : 'Applicants'}`"
        color="error"
        class="h-10 cursor-pointer rounded-full px-6 text-sm font-medium"
        :loading="pending"
        :disabled="!total"
        @click="confirm"
      />
    </template>
  </UModal>
</template>

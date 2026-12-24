<script setup lang="ts">
import { format } from 'date-fns';
import {
  formatFormAnswer,
  isGridField,
  type FormField,
  type FormGridAnswer,
  type FormSubmissionRow,
} from '~~/shared/contracts/form';
import { groupBySection } from '~/features/form/utils/form-answers';

// Everything one visitor sent, with grids laid out row by row.
const props = defineProps<{
  submission: FormSubmissionRow | null;
  fields: FormField[];
}>();

const open = defineModel<boolean>('open', { default: false });

const emit = defineEmits<{
  'open-file': [submissionId: string, fieldId: string];
}>();

// Removed questions still show when this visitor answered them.
const shownFields = computed(() =>
  props.fields.filter(
    (field) => !field.hiddenAt || props.submission?.answers[field.id]
  )
);

function gridRows(field: FormField) {
  const picks = (props.submission?.answers[field.id] ?? {}) as FormGridAnswer;
  return (field.rows ?? [])
    .filter((row) => !row.hiddenAt || row.id in picks)
    .map((row) => ({
      id: row.id,
      label: row.label,
      answer: [picks[row.id] ?? []]
        .flat()
        .map((id) => field.options?.find((option) => option.id === id)?.label)
        .filter(Boolean)
        .join(', '),
    }));
}
</script>

<template>
  <USlideover
    v-model:open="open"
    side="right"
    inset
    title="RESPONSE"
    close-icon="i-material-symbols:close-small"
    unmount-on-hide
    :ui="{
      content: 'bg-surface',
      header: 'border-b-2 border-raised px-6 py-6',
      title: 'text-sm font-medium tracking-[1.4px] text-ink uppercase',
      body: 'px-6',
    }"
  >
    <template v-if="submission" #body>
      <div class="flex flex-col gap-8 py-2">
        <section>
          <h3 class="pb-3 text-sm font-medium text-ink">Details</h3>
          <div
            class="flex items-center justify-between gap-4 border-b border-line px-4 py-3"
          >
            <span class="text-sm text-subtle">Submitted</span>
            <span class="text-sm font-bold text-ink">{{
              format(new Date(submission.submittedAt), 'd MMM yyyy, h:mm a')
            }}</span>
          </div>
          <div class="flex items-center justify-between gap-4 px-4 py-3">
            <span class="text-sm text-subtle">QR</span>
            <span class="truncate text-sm font-bold text-ink">{{
              submission.sourceName
            }}</span>
          </div>
        </section>

        <section>
          <h3 class="pb-3 text-sm font-medium text-ink">Answers</h3>
          <template
            v-for="(group, groupIndex) in groupBySection(shownFields)"
            :key="groupIndex"
          >
            <h4
              v-if="group.heading"
              :lang="textLang(group.heading)"
              class="px-4 pt-4 pb-2 text-xs font-medium tracking-[1.2px] text-subtle uppercase"
            >
              {{ group.heading }}
            </h4>
            <dl class="flex flex-col gap-5 px-4">
              <div
                v-for="field in group.fields"
                :key="field.id"
                class="flex flex-col gap-1.5"
              >
                <dt :lang="textLang(field.label)" class="text-sm text-subtle">
                  {{ field.label }}
                  <span v-if="field.hiddenAt">(deleted)</span>
                </dt>
                <dd class="text-sm text-ink">
                  <button
                    v-if="fileAnswerSummary(submission?.answers, field)"
                    type="button"
                    class="inline-flex max-w-60 cursor-pointer items-center gap-1.5 rounded-full bg-ink/5 px-3 py-1.5 text-xs font-medium text-ink hover:bg-ink/15"
                    @click="emit('open-file', submission.id, field.id)"
                  >
                    <UIcon
                      name="i-lucide-paperclip"
                      class="size-3.5 shrink-0"
                    />
                    <span class="truncate">{{
                      fileAnswerSummary(submission?.answers, field)!.name
                    }}</span>
                  </button>
                  <ul
                    v-else-if="isGridField(field.type)"
                    class="mt-1 flex flex-col divide-y divide-line rounded-md bg-ink/3"
                  >
                    <li
                      v-for="row in gridRows(field)"
                      :key="row.id"
                      class="flex items-start justify-between gap-4 px-3 py-2.5"
                    >
                      <span
                        :lang="textLang(row.label)"
                        class="min-w-0 break-words text-subtle"
                      >
                        {{ row.label }}
                      </span>
                      <span
                        :lang="textLang(row.answer)"
                        class="text-right font-medium break-words"
                        :class="row.answer ? 'text-ink' : 'text-subtle'"
                      >
                        {{ row.answer || '—' }}
                      </span>
                    </li>
                  </ul>
                  <span
                    v-else
                    :lang="
                      textLang(
                        formatFormAnswer(field, submission.answers[field.id])
                      )
                    "
                    class="break-words whitespace-pre-line"
                    >{{
                      formatFormAnswer(field, submission.answers[field.id]) ||
                      '—'
                    }}</span
                  >
                </dd>
              </div>
            </dl>
          </template>
        </section>
      </div>
    </template>
  </USlideover>
</template>

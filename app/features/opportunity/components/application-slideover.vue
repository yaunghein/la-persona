<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui';
import { format } from 'date-fns';
import {
  formatFormAnswer,
  visibleFormFields,
  type FormField,
} from '~~/shared/contracts/form';
import {
  APPLICATION_STATUS_LABELS,
  INTERVIEW_FORMAT_LABELS,
  type ApplicationStatus,
  type OpportunityApplicationRow,
} from '~~/shared/contracts/opportunity';
import { groupBySection } from '~/features/form/utils/form-answers';

type Decision = Exclude<
  ApplicationStatus,
  'applied' | 'in_review' | 'interview'
>;

// One applicant: their card, answers, and the controls that move them along.
const props = defineProps<{
  application: OpportunityApplicationRow | null;
  fields: FormField[];
  /** The community's zone, which the interview time is shown in. */
  timeZone: string;
  pending?: boolean;
}>();

const open = defineModel<boolean>('open', { default: false });

const emit = defineEmits<{
  decide: [status: Decision];
  interview: [];
  'edit-note': [];
  'open-file': [applicationId: string, fieldId: string];
}>();

const shownFields = computed(() => visibleFormFields(props.fields));

// In pipeline order. Only the steps ahead show, so the buttons read as what
// comes next; a rejected applicant can be picked up again at any step.
const steps: {
  status: Decision | 'interview';
  label: string;
  icon: string;
}[] = [
  { status: 'shortlisted', label: 'Shortlist', icon: 'i-lucide-star' },
  { status: 'interview', label: 'Interview', icon: 'i-lucide-calendar-clock' },
  { status: 'selected', label: 'Select', icon: 'i-lucide-circle-check' },
];

const stepIndex = computed(() =>
  steps.findIndex((step) => step.status === props.application?.status)
);
const nextSteps = computed(() =>
  props.application?.status === 'not_selected'
    ? steps
    : steps.slice(stepIndex.value + 1)
);
const primaryStep = computed(() => nextSteps.value[0] ?? null);

/**
 * The Move to menu: the suggested next step first, then any other step
 * (forward or back), then declining, set apart in red.
 */
const statusItems = computed<DropdownMenuItem[][]>(() => {
  const status = props.application?.status;
  const toItem = (step: (typeof steps)[number]) => ({
    label: APPLICATION_STATUS_LABELS[step.status],
    icon: step.icon,
    onSelect: () => move(step.status),
  });
  const next = primaryStep.value;
  return [
    next ? [{ ...toItem(next), description: 'Suggested next step' }] : [],
    steps.filter((step) => step.status !== status && step !== next).map(toItem),
    status === 'not_selected'
      ? []
      : [
          {
            label: APPLICATION_STATUS_LABELS.not_selected,
            icon: 'i-lucide-circle-x',
            color: 'error' as const,
            onSelect: () => move('not_selected'),
          },
        ],
  ].filter((group) => group.length);
});

function move(status: Decision | 'interview') {
  if (status === 'interview') emit('interview');
  else emit('decide', status);
}
</script>

<template>
  <USlideover
    v-model:open="open"
    side="right"
    inset
    title="APPLICATION"
    close-icon="i-material-symbols:close-small"
    unmount-on-hide
    :ui="{
      content: 'bg-surface',
      header: 'border-b-2 border-raised px-6 py-6',
      title: 'text-sm font-medium tracking-[1.4px] text-ink uppercase',
      body: 'px-6',
    }"
  >
    <template v-if="application" #body>
      <div class="flex flex-col gap-8 py-2">
        <OpportunityPersonCard
          :person="application.applicant"
          class="bg-ink/3!"
        />

        <section>
          <h3 class="pb-3 text-sm font-medium text-ink">Status</h3>
          <div
            class="flex items-center justify-between border-b border-line px-4 py-3"
          >
            <span class="text-sm text-subtle">Applied</span>
            <span class="text-sm font-bold text-ink">{{
              format(new Date(application.submittedAt), 'd MMM yyyy, h:mm a')
            }}</span>
          </div>
          <div
            v-if="application.status !== 'applied'"
            class="flex flex-col gap-1 px-4 py-3"
          >
            <div class="flex items-center justify-between gap-3">
              <span class="text-sm text-subtle">Note to applicant</span>
              <UButton
                :label="application.statusNote ? 'Edit note' : 'Add note'"
                leading-icon="i-lucide-pencil"
                color="neutral"
                variant="ghost"
                :disabled="pending"
                class="h-8 cursor-pointer rounded-full px-3 text-sm font-medium text-subtle hover:bg-ink/5 hover:text-ink"
                @click="emit('edit-note')"
              />
            </div>
            <p
              class="text-sm whitespace-pre-line"
              :class="application.statusNote ? 'text-ink' : 'text-subtle'"
            >
              {{ application.statusNote || 'No note yet.' }}
            </p>
          </div>
        </section>

        <section v-if="application.interview">
          <div class="flex items-center justify-between pb-3">
            <h3 class="text-sm font-medium text-ink">Interview</h3>
            <UButton
              label="Edit Interview"
              leading-icon="i-lucide-pencil"
              color="neutral"
              variant="ghost"
              class="h-8 cursor-pointer rounded-full px-3 text-sm font-medium text-subtle hover:bg-ink/5 hover:text-ink"
              @click="emit('interview')"
            />
          </div>
          <div
            class="flex items-center justify-between border-b border-line px-4 py-3"
          >
            <span class="text-sm text-subtle">Format</span>
            <span class="text-sm font-bold text-ink">{{
              INTERVIEW_FORMAT_LABELS[application.interview.format]
            }}</span>
          </div>
          <div
            class="flex items-center justify-between border-b border-line px-4 py-3"
          >
            <span class="text-sm text-subtle">When</span>
            <span class="text-sm font-bold text-ink">{{
              interviewTimeLabel(application.interview.at, timeZone)
            }}</span>
          </div>
          <div
            v-if="
              application.interview.meetingUrl || application.interview.address
            "
            class="flex items-start justify-between gap-4 border-b border-line px-4 py-3"
          >
            <span class="text-sm text-subtle">Where</span>
            <span
              class="text-right text-sm font-bold break-words whitespace-pre-line text-ink"
              >{{
                application.interview.meetingUrl ||
                application.interview.address
              }}</span
            >
          </div>
          <div
            v-if="application.interview.contact"
            class="flex items-center justify-between px-4 py-3"
          >
            <span class="text-sm text-subtle">Point of contact</span>
            <span class="text-sm font-bold text-ink">{{
              application.interview.contact.name
            }}</span>
          </div>
        </section>

        <section v-if="shownFields.length">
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
            <dl class="flex flex-col">
              <div
                v-for="field in group.fields"
                :key="field.id"
                class="flex flex-col gap-1 border-b border-line px-4 py-3 last:border-0"
              >
                <dt class="text-sm text-subtle">{{ field.label }}</dt>
                <dd class="text-sm text-ink">
                  <button
                    v-if="fileAnswerSummary(application?.answers, field)"
                    type="button"
                    class="inline-flex max-w-60 cursor-pointer items-center gap-1.5 rounded-full bg-ink/5 px-3 py-1.5 text-xs font-medium text-ink hover:bg-ink/15"
                    @click="emit('open-file', application.id, field.id)"
                  >
                    <UIcon
                      name="i-lucide-paperclip"
                      class="size-3.5 shrink-0"
                    />
                    <span class="truncate">{{
                      fileAnswerSummary(application?.answers, field)!.name
                    }}</span>
                  </button>
                  <span v-else class="whitespace-pre-line">{{
                    formatFormAnswer(field, application.answers[field.id]) ||
                    '—'
                  }}</span>
                </dd>
              </div>
            </dl>
          </template>
        </section>
      </div>
      <!--
        Modals opened from this panel (status change, interview) render here,
        so they always stack above it, even after a hot reload re-adds it.
      -->
      <slot />
    </template>

    <template v-if="application" #footer>
      <!-- Left: where the application is (read only). Right: pick where it goes. -->
      <div class="flex w-full items-center justify-between gap-3">
        <div class="flex min-w-0 items-center gap-2 text-sm">
          <span class="text-subtle">Status</span>
          <span
            class="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[0.625rem] leading-none font-medium tracking-wider whitespace-nowrap uppercase"
            :class="
              isHopefulStatus(application.status)
                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                : 'bg-ink/5 text-subtle'
            "
          >
            <span class="size-1.5 rounded-full bg-current" />
            {{ APPLICATION_STATUS_LABELS[application.status] }}
          </span>
        </div>
        <UDropdownMenu
          :items="statusItems"
          :content="{ side: 'top', align: 'end' }"
        >
          <UButton
            label="Move to"
            trailing-icon="i-lucide-chevron-down"
            color="neutral"
            :disabled="pending"
            class="h-10 shrink-0 cursor-pointer justify-center rounded-full bg-ink pr-4 pl-5 text-sm font-medium text-ink-inverse hover:bg-ink/90"
          />
        </UDropdownMenu>
      </div>
    </template>
  </USlideover>
</template>

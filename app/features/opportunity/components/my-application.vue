<script setup lang="ts">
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
  type MyApplication,
} from '~~/shared/contracts/opportunity';
import { groupBySection } from '~/features/form/utils/form-answers';

// The member's own application: where it stands, the interview, their answers.
const props = defineProps<{
  application: MyApplication;
  fields: FormField[];
  /** The community's zone, which the interview time is shown in. */
  timeZone: string;
  canAddToCalendar?: boolean;
  addingToCalendar?: boolean;
}>();

const emit = defineEmits<{
  edit: [];
  'open-file': [fieldId: string];
  'add-to-calendar': [];
}>();

const STATUS_MESSAGES: Record<ApplicationStatus, string> = {
  applied:
    'Your application is in! You can still tweak your answers until the organizer opens\u00a0it.',
  in_review:
    'Good news: the organizer is reading your application now. Fingers\u00a0crossed!',
  shortlisted:
    'You made the shortlist! The organizer may reach out about an interview\u00a0soon.',
  interview:
    'You’re invited to interview! Here’s everything you need. You’ve got\u00a0this.',
  selected:
    'Congratulations, you’ve been selected! The organizer will be in touch about next\u00a0steps.',
  not_selected:
    'Thank you for applying. It wasn’t a match this time, but your next opportunity could be just around the\u00a0corner.',
};

type Step = {
  label: string;
  state: 'done' | 'current' | 'upcoming' | 'selected' | 'stopped';
};

const steps = computed<Step[]>(() => {
  const { status } = props.application;
  if (status === 'not_selected') {
    // Only what we know it passed: opening it, and an interview if one was set.
    return [
      { label: 'Applied', state: 'done' },
      { label: 'In review', state: 'done' },
      { label: 'Not selected', state: 'stopped' },
    ];
  }
  const order: ApplicationStatus[] = [
    'applied',
    'in_review',
    'shortlisted',
    'interview',
    'selected',
  ];
  const reached = order.indexOf(status);
  return order.map((step, index) => ({
    label:
      step === 'selected' && status !== 'selected'
        ? 'Decision'
        : APPLICATION_STATUS_LABELS[step],
    state:
      index < reached
        ? 'done'
        : index === reached
          ? status === 'selected'
            ? 'selected'
            : 'current'
          : 'upcoming',
  }));
});

const answeredFields = computed(() =>
  visibleFormFields(props.fields).filter(
    (field) => props.application.answers[field.id] !== undefined
  )
);

const interview = computed(() => props.application.interview);
</script>

<template>
  <div class="flex flex-col gap-4">
    <section class="flex flex-col gap-6 rounded-lg bg-surface p-6">
      <div class="flex items-start justify-between gap-3">
        <div class="space-y-1">
          <h2
            class="text-xl font-medium tracking-[0.125rem] text-ink uppercase"
          >
            Your Application
          </h2>
          <p class="text-sm text-subtle">
            Applied
            {{ format(new Date(application.submittedAt), 'd MMM yyyy') }}
          </p>
        </div>
        <span
          class="-mt-4.5 -mr-4.5 inline-flex shrink-0 items-center gap-1.5 rounded-xs px-2 py-1 text-[0.625rem] leading-none font-medium tracking-wider uppercase"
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

      <ol class="flex flex-col">
        <li
          v-for="(step, index) in steps"
          :key="step.label"
          class="relative flex items-center gap-3 pb-4 last:pb-0"
        >
          <span
            v-if="index < steps.length - 1"
            class="absolute top-5 left-2.25 h-full w-px"
            :class="step.state === 'done' ? 'bg-ink' : 'bg-line'"
            aria-hidden="true"
          />
          <span
            class="relative flex size-5 shrink-0 items-center justify-center rounded-full"
            :class="{
              'bg-ink text-ink-inverse': step.state === 'done',
              'bg-emerald-500 text-white':
                step.state === 'current' || step.state === 'selected',
              'border border-line bg-surface': step.state === 'upcoming',
              'bg-subtle text-surface': step.state === 'stopped',
            }"
          >
            <UIcon
              v-if="step.state === 'done' || step.state === 'selected'"
              name="i-lucide-check"
              class="size-3"
            />
            <UIcon
              v-else-if="step.state === 'stopped'"
              name="i-lucide-x"
              class="size-3"
            />
            <span
              v-else-if="step.state === 'current'"
              class="size-1.5 rounded-full bg-white"
            />
          </span>
          <span
            class="text-sm"
            :class="{
              'text-subtle': step.state === 'upcoming',
              'font-medium text-ink':
                step.state === 'done' ||
                step.state === 'current' ||
                step.state === 'stopped',
              'font-medium text-emerald-600 dark:text-emerald-400':
                step.state === 'selected',
            }"
          >
            {{ step.label }}
          </span>
        </li>
      </ol>

      <p class="text-sm leading-relaxed text-ink">
        {{ STATUS_MESSAGES[application.status] }}
      </p>

      <div
        v-if="application.statusNote"
        class="flex flex-col gap-1.5 rounded-md bg-ink/3 p-4"
      >
        <p class="text-xs font-medium tracking-[1.2px] text-subtle uppercase">
          Note from the organizer
        </p>
        <p class="text-sm leading-relaxed whitespace-pre-line text-ink">
          {{ application.statusNote }}
        </p>
      </div>

      <div v-if="interview" class="flex flex-col gap-4">
        <h3 class="text-sm font-medium text-ink">Interview</h3>
        <div class="flex flex-col">
          <div
            class="flex items-center justify-between gap-4 border-b border-line py-3"
          >
            <span class="text-sm text-subtle">Format</span>
            <span class="text-sm font-bold text-ink">{{
              INTERVIEW_FORMAT_LABELS[interview.format]
            }}</span>
          </div>
          <div
            class="flex items-center justify-between gap-4 border-b border-line py-3"
          >
            <span class="text-sm text-subtle">When</span>
            <span class="text-right text-sm font-bold text-ink">{{
              interviewTimeLabel(interview.at, timeZone)
            }}</span>
          </div>
          <div
            v-if="interview.address"
            class="flex items-start justify-between gap-4 border-b border-line py-3"
          >
            <span class="text-sm text-subtle">Address</span>
            <span
              class="text-right text-sm font-bold whitespace-pre-line text-ink"
              >{{ interview.address }}</span
            >
          </div>
        </div>
        <!-- Both buttons grow from their own width, so together they fill the row. -->
        <div class="flex flex-col gap-2 sm:flex-row">
          <UButton
            v-if="interview.meetingUrl"
            label="Join Meeting"
            leading-icon="i-lucide-video"
            color="neutral"
            :to="interview.meetingUrl"
            target="_blank"
            class="h-10 flex-auto cursor-pointer justify-center rounded-full bg-ink pr-5 pl-4 text-sm font-medium text-ink-inverse hover:bg-ink/90"
          />
          <UButton
            v-if="interview.mapUrl"
            label="Get Directions"
            leading-icon="i-lucide-map"
            color="neutral"
            :to="interview.mapUrl"
            target="_blank"
            class="h-10 flex-auto cursor-pointer justify-center rounded-full bg-raised pr-5 pl-4 text-sm font-medium text-ink hover:bg-line"
          />
          <UButton
            v-if="canAddToCalendar && interview.at"
            label="Add to Google Calendar"
            :avatar="{ src: '/images/google-calendar-icon.svg', alt: '' }"
            :ui="{ leadingAvatar: 'rounded-none bg-transparent' }"
            color="neutral"
            :loading="addingToCalendar"
            class="h-10 flex-auto cursor-pointer justify-center rounded-full bg-raised pr-5 pl-4 text-sm font-medium text-ink hover:bg-line disabled:bg-raised"
            @click="emit('add-to-calendar')"
          />
        </div>
        <OpportunityPersonCard
          v-if="interview.contact"
          :person="interview.contact"
          caption="Your point of contact"
          description="Questions about your interview or this opportunity? Reach out to them by email or&nbsp;phone."
          class="bg-ink/3!"
        />
      </div>
    </section>

    <section
      v-if="answeredFields.length"
      class="flex flex-col gap-2 rounded-lg bg-surface p-5"
    >
      <div class="flex items-center justify-between gap-3">
        <h3 class="text-xs font-medium tracking-[1.2px] text-subtle uppercase">
          Your answers
        </h3>
        <UButton
          v-if="application.canEdit"
          label="Edit Answers"
          leading-icon="i-lucide-pencil"
          color="neutral"
          variant="ghost"
          class="h-8 cursor-pointer rounded-full px-3 text-sm font-medium text-subtle hover:bg-ink/5 hover:text-ink"
          @click="emit('edit')"
        />
      </div>
      <template
        v-for="(group, groupIndex) in groupBySection(answeredFields)"
        :key="groupIndex"
      >
        <h4
          v-if="group.heading"
          :lang="textLang(group.heading)"
          class="pt-4 pb-2 text-xs font-medium tracking-[1.2px] text-subtle uppercase"
        >
          {{ group.heading }}
        </h4>
        <dl class="flex flex-col">
          <div
            v-for="field in group.fields"
            :key="field.id"
            class="flex flex-col gap-1 border-b border-line py-3 last:border-0"
          >
            <dt class="text-xs text-subtle">{{ field.label }}</dt>
            <dd class="text-sm text-ink">
              <button
                v-if="fileAnswerSummary(application.answers, field)"
                type="button"
                class="inline-flex max-w-60 cursor-pointer items-center gap-1.5 rounded-full bg-ink/5 px-3 py-1.5 text-xs font-medium text-ink hover:bg-ink/15"
                @click="emit('open-file', field.id)"
              >
                <UIcon name="i-lucide-paperclip" class="size-3.5 shrink-0" />
                <span class="truncate">{{
                  fileAnswerSummary(application.answers, field)!.name
                }}</span>
              </button>
              <span v-else class="whitespace-pre-line">{{
                formatFormAnswer(field, application.answers[field.id])
              }}</span>
            </dd>
          </div>
        </dl>
      </template>
    </section>
  </div>
</template>

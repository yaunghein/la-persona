<script setup lang="ts">
import {
  isAwaitingReview,
  type EventAttendee,
} from '~~/shared/contracts/event';
import {
  formatFormAnswer,
  visibleFormFields,
  type FormField,
} from '~~/shared/contracts/form';
import { formatDateLabel, formatTimeLabel } from '~~/shared/utils/datetime';
import { internationalPhone } from '~~/shared/utils/phone';
import { groupBySection } from '~/features/form/utils/form-answers';

defineOptions({ name: 'CommunityEventAttendeeProfileSlideover' });

const props = defineProps<{
  attendee: EventAttendee | null;
  /** The event's registration questions. */
  fields: FormField[];
  /** Organizers attach labels; volunteers only see them. */
  canEditLabels?: boolean;
  /** Organizers approve or decline a pending registration from here. */
  canReview?: boolean;
  reviewing?: boolean;
  /** Online events say "Joined" for a check-in. */
  isOnline?: boolean;
}>();

const emit = defineEmits<{
  approve: [attendee: EventAttendee];
  decline: [attendee: EventAttendee];
}>();

const isReviewable = computed(
  () => !!props.canReview && isAwaitingReview(props.attendee?.status)
);

type ProfileRow = {
  label: string;
  value: string;
  /** Long text reads better under its label than squeezed to the right. */
  stacked?: boolean;
};

const STATUS_LABELS: Record<EventAttendee['status'], string> = {
  pending: 'Pending approval',
  waitlisted: 'Waitlisted',
  registered: 'Registered',
  checked_in: 'Checked in',
  declined: 'Declined',
};

const sections = computed(() => {
  const attendee = props.attendee;
  if (!attendee) return [];

  const registration: ProfileRow[] = [
    {
      label: 'Status',
      value:
        props.isOnline && attendee.status === 'checked_in'
          ? 'Joined'
          : STATUS_LABELS[attendee.status],
    },
    {
      label: 'Registered',
      value: attendee.registeredAt
        ? formatDateLabel(attendee.registeredAt)
        : '—',
    },
    {
      label: props.isOnline ? 'Joined' : 'Checked In',
      value: attendee.checkedInAt ? formatTimeLabel(attendee.checkedInAt) : '—',
    },
  ];
  if (attendee.status === 'declined') {
    registration.push({
      label: 'Declined because',
      value: attendee.declineReason || '—',
      stacked: true,
    });
  }

  const answers = groupBySection(visibleFormFields(props.fields)).map(
    (group) => ({
      title: group.heading ?? 'Registration Answers',
      rows: group.fields.map(
        (field): ProfileRow => ({
          label: field.label,
          value: formatFormAnswer(field, attendee.answers[field.id]) || '—',
          stacked: true,
        })
      ),
    })
  );

  const person: { title: string; rows: ProfileRow[] } = attendee.hasEmail
    ? {
        title: 'Community',
        rows: [
          { label: 'Membership', value: attendee.membershipStatus },
          {
            label: 'Joined',
            value: attendee.joinedAt ? formatDateLabel(attendee.joinedAt) : '—',
          },
          { label: 'Events Attended', value: String(attendee.eventsAttended) },
          {
            label: 'Connections Made',
            value: String(attendee.connectionsMade),
          },
        ],
      }
    : {
        title: 'Walk-in Details',
        rows: [
          {
            label: 'Phone',
            value: attendee.phone
              ? internationalPhone(attendee.phone, attendee.phoneCountryCode)
              : '—',
          },
          { label: 'Job Title', value: attendee.role || '—' },
          { label: 'Company', value: attendee.company || '—' },
          { label: 'Note', value: attendee.note || '—', stacked: true },
        ],
      };

  return [
    { title: 'Event Registration', rows: registration },
    ...answers.filter((group) => group.rows.length),
    person,
  ];
});

const open = defineModel<boolean>('open', { default: false });

const toast = useToast();
const { organizationSlug } = useOrganizationSlug();
const { data: labels, isLoading: isLabelsLoading } = useAttendeeLabelsQuery(
  () => (props.canEditLabels ? organizationSlug.value : '')
);
const { mutateAsync: replaceLabels } = useReplaceRegistrationLabelsMutation();
const { mutateAsync: createLabel } =
  useCreateAttendeeLabelMutation(organizationSlug);

const isLabelsOpen = ref(false);

const labelIds = computed(
  () => props.attendee?.labels.map((label) => label.id) ?? []
);

async function saveLabels(ids: string[]) {
  if (!props.attendee) return;
  try {
    await replaceLabels({ registrationId: props.attendee.id, labelIds: ids });
  } catch (error) {
    toast.add({
      title: 'Could not update labels',
      description: apiErrorMessage(error),
      color: 'error',
    });
  }
}

async function addNewLabel(name: string) {
  try {
    const created = await createLabel({
      name,
      color: nextLabelColor(labels.value ?? []),
    });
    await saveLabels([...labelIds.value, created.id]);
  } catch (error) {
    toast.add({
      title: 'Could not create label',
      description: apiErrorMessage(error),
      color: 'error',
    });
  }
}

const displayAvatar = computed(() => {
  const raw = String(props.attendee?.avatarUrl || '').trim();
  if (!raw) return null;
  if (
    raw.startsWith('http://') ||
    raw.startsWith('https://') ||
    raw.startsWith('/') ||
    raw.startsWith('data:')
  ) {
    return raw;
  }

  return resolveObjectStorageUrl(raw);
});

const personaCardUrl = computed(() =>
  props.attendee?.cardSlug ? `/c/${props.attendee.cardSlug}` : undefined
);

function onViewPersona() {
  if (personaCardUrl.value) return;
  toast.add({
    title: 'Persona card',
    description: props.attendee
      ? `Opening persona card for ${props.attendee.name}.`
      : 'Persona card coming soon.',
    color: 'neutral',
  });
}
</script>

<template>
  <USlideover
    v-model:open="open"
    side="right"
    inset
    title="ATTENDEE PROFILE"
    close-icon="i-material-symbols:close-small"
    unmount-on-hide
    :ui="{
      content: 'bg-surface',
      header: 'border-b-2 border-raised px-6 py-6',
      title: 'text-sm font-medium tracking-[1.4px] text-ink uppercase',
      body: 'px-6',
    }"
  >
    <template v-if="attendee" #body>
      <div class="flex flex-col gap-8 py-2">
        <div class="flex flex-col items-center gap-4 pt-2 text-center">
          <UAvatar
            width="192"
            height="192"
            :src="displayAvatar || undefined"
            :alt="attendee.name"
            icon="i-lucide-user"
            :ui="{
              root: 'size-24 bg-raised',
              icon: 'size-10 text-subtle',
            }"
          />
          <div class="space-y-1">
            <h2 class="text-xl font-medium tracking-[2px] uppercase text-ink">
              {{ attendee.name }}
            </h2>
            <p
              v-if="attendee.role || attendee.company"
              class="flex items-center justify-center gap-x-2 text-[0.8125rem] text-subtle"
            >
              <span v-if="attendee.role">{{ attendee.role }}</span>
              <span v-if="attendee.role && attendee.company" aria-hidden="true"
                >•</span
              >
              <span v-if="attendee.company">{{ attendee.company }}</span>
            </p>
            <p v-if="attendee.email" class="text-[0.8125rem] text-subtle">
              {{ attendee.email }}
            </p>
            <div
              v-if="!attendee.hasEmail || attendee.isWalkIn"
              class="flex justify-center gap-2 pt-1"
            >
              <EventNoEmailBadge v-if="!attendee.hasEmail" />
              <EventWalkInBadge v-if="attendee.isWalkIn" />
            </div>
          </div>
        </div>

        <section
          v-for="(section, sectionIndex) in sections"
          :key="sectionIndex"
        >
          <h3 class="pb-3 text-sm font-medium text-ink">
            {{ section.title }}
          </h3>
          <dl class="flex flex-col divide-y divide-line">
            <div
              v-for="row in section.rows"
              :key="row.label"
              class="flex gap-x-4 gap-y-1 px-4 py-3"
              :class="row.stacked ? 'flex-col' : 'items-start justify-between'"
            >
              <dt class="min-w-0 text-sm text-subtle">{{ row.label }}</dt>
              <dd
                class="min-w-0 text-sm font-bold wrap-break-word whitespace-pre-line text-ink"
                :class="!row.stacked && 'max-w-3/5 text-right'"
              >
                {{ row.value }}
              </dd>
            </div>
          </dl>
        </section>

        <section v-if="canEditLabels || attendee.labels.length">
          <h3 class="pb-3 text-sm font-medium text-ink">Labels</h3>
          <div class="flex flex-col gap-3">
            <UiLabelSelect
              v-if="canEditLabels"
              :model-value="labelIds"
              :labels="labels ?? []"
              :loading="isLabelsLoading"
              placeholder="Add labels"
              creatable
              manageable
              class="w-full"
              :ui="{
                base: 'h-10 rounded-[4px] border-line bg-raised text-sm text-ink',
              }"
              @update:model-value="saveLabels"
              @create="addNewLabel"
              @manage="isLabelsOpen = true"
            />
            <div v-if="attendee.labels.length" class="flex flex-wrap gap-1.5">
              <UiLabelChip
                v-for="label in attendee.labels"
                :key="label.id"
                :label="label"
              />
            </div>
          </div>
        </section>
      </div>
    </template>

    <template v-if="attendee && isReviewable" #footer>
      <div class="flex w-full items-center justify-between gap-3">
        <UTooltip v-if="attendee.hasEmail" text="View Persona Card">
          <UButton
            icon="i-lucide-eye"
            color="neutral"
            variant="ghost"
            size="xl"
            class="cursor-pointer rounded-full text-muted"
            aria-label="View Persona Card"
            :to="personaCardUrl"
            :target="personaCardUrl ? '_blank' : undefined"
            @click="onViewPersona"
          />
        </UTooltip>
        <div class="ml-auto flex items-center gap-2">
          <UButton
            label="Decline"
            color="neutral"
            class="h-10 cursor-pointer rounded-full bg-raised px-6 text-sm font-medium text-ink hover:bg-line disabled:bg-raised"
            :disabled="reviewing"
            @click="emit('decline', attendee)"
          />
          <UButton
            label="Approve"
            color="neutral"
            class="h-10 cursor-pointer justify-center rounded-full bg-ink px-6 text-sm font-medium text-ink-inverse hover:bg-ink/90"
            :loading="reviewing"
            @click="emit('approve', attendee)"
          />
        </div>
      </div>
    </template>

    <template v-else-if="attendee?.hasEmail" #footer>
      <div class="flex w-full justify-end">
        <UButton
          label="View Persona Card"
          leading-icon="i-lucide-eye"
          color="neutral"
          :to="personaCardUrl"
          :target="personaCardUrl ? '_blank' : undefined"
          class="h-10 cursor-pointer justify-center rounded-full bg-ink pr-6 pl-5 text-sm font-medium text-ink-inverse hover:bg-ink/90"
          @click="onViewPersona"
        />
      </div>
    </template>
  </USlideover>

  <EventAttendeeLabelsSlideover
    v-if="canEditLabels"
    v-model:open="isLabelsOpen"
    :organization-slug="organizationSlug"
  />
</template>

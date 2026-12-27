<script setup lang="ts">
import { format } from 'date-fns';
import type { DropdownMenuItem, TableColumn, TabsItem } from '@nuxt/ui';
import { useQueryClient } from '@tanstack/vue-query';
import type { CardDetail } from '~~/shared/contracts/card';
import type { CompanyCard } from '~~/shared/contracts/company';
import { organizationQueryKeys } from '~/features/organization/composables/use-user-organizations';
import { DEFAULT_PHONE_COUNTRY_CODE } from '~~/shared/utils/phone';
import {
  resolveSocialLinksForSubmission,
  type SocialFormLink,
} from '~~/shared/utils/social-links';

const props = defineProps<{ organizationSlug: string }>();
const toast = useToast();

type MemberTab = 'all' | CompanyCard['state'];

const queryClient = useQueryClient();
const {
  data,
  isLoading: isCardsLoading,
  error: cardsError,
} = useCompanyCardsQuery(() => props.organizationSlug);
const { data: departments } = useDepartmentsQuery(() => props.organizationSlug);
const cards = computed(() => data.value ?? []);

function refreshCards() {
  return queryClient.invalidateQueries({
    queryKey: organizationQueryKeys.companyCards(props.organizationSlug),
  });
}

const searchQuery = ref('');
const activeTab = useQueryState<MemberTab>('tab', 'all', {
  push: true,
  values: ['all', 'active', 'pending', 'vacant'],
});
const page = useQueryPage();
const itemsPerPage = 10;
const { siblingCount, showEdges } = usePaginationWindow();
const isInfoOpen = ref(false);
const open = ref(false);
const selected = ref<CompanyCard | null>(null);
const cardToOffboard = ref<CompanyCard | null>(null);
const isOffboarding = ref(false);
const isHoldersOpen = ref(false);
// Kept after closing, so the list doesn't empty while it slides out.
const holdersCardSlug = ref('');
const isRemoveOpen = computed({
  get: () => cardToOffboard.value !== null,
  set: (value) => {
    if (!value) cardToOffboard.value = null;
  },
});

// A vacant card's new holder: their full card details and the invite email.
// Held and pending cards are edited on the card page instead.
const cardForm = reactive({
  firstName: '',
  lastName: '',
  position: '',
  email: '',
  phone: '',
  phoneCountryCode: DEFAULT_PHONE_COUNTRY_CODE,
  website: '',
  departmentId: null as string | null,
  socials: [] as SocialFormLink[],
});
const isCardLoading = ref(false);
const isSavingCard = ref(false);
const { normalizeUrlWithHttps, normalizeLinkValuesWithHttps } =
  useUrlNormalization();

const departmentItems = computed(() => [
  { label: 'No department', value: null as string | null },
  ...(departments.value ?? []).map((item) => ({
    label: item.name,
    value: item.id,
  })),
]);

const tabCounts = computed(() => ({
  all: cards.value.length,
  active: cards.value.filter((card) => card.state === 'active').length,
  pending: cards.value.filter((card) => card.state === 'pending').length,
  vacant: cards.value.filter((card) => card.state === 'vacant').length,
}));
const tabItems = computed<TabsItem[]>(() => {
  const counts = tabCounts.value;
  return [
    { label: `All (${counts.all})`, value: 'all' },
    { label: `Active (${counts.active})`, value: 'active' },
    { label: `Pending (${counts.pending})`, value: 'pending' },
    { label: `Vacant (${counts.vacant})`, value: 'vacant' },
  ];
});
const selectedTab = computed({
  get: () => activeTab.value,
  set: (value: string | number) => {
    activeTab.value = String(value) as MemberTab;
  },
});

function displayName(card: CompanyCard) {
  if (card.state === 'vacant') return 'Vacant';
  if (card.state === 'pending') return card.inviteEmail || 'Invite pending';
  return (
    `${card.firstName} ${card.lastName ?? ''}`.trim() || card.holderName || ''
  );
}

function statusLabel(state: CompanyCard['state']) {
  if (state === 'pending') return 'Pending';
  if (state === 'vacant') return 'Vacant';
  return 'Active';
}

const SUBSCRIPTION_LABELS: Record<string, string> = {
  active: 'Active',
  expired: 'Expired',
  grace: 'Grace period',
  pending_approval: 'Pending approval',
  submitted: 'Awaiting review',
  rejected: 'Rejected',
  trial: 'Trial',
};

function subscriptionLabel(status: string | null) {
  if (!status) return 'No plan';
  return SUBSCRIPTION_LABELS[status] ?? 'Active';
}

function subscriptionWhen(status: string | null, periodEnd: string | null) {
  if (!status || !periodEnd) return null;
  const date = format(new Date(periodEnd), 'd MMM yyyy');
  const label = subscriptionLabel(status);
  if (label === 'Expired' || label === 'Rejected') return `Ended ${date}`;
  return `Through ${date}`;
}

const filteredCards = computed(() => {
  const query = searchQuery.value.trim().toLowerCase();
  return cards.value.filter((card) => {
    if (activeTab.value !== 'all' && card.state !== activeTab.value)
      return false;
    if (!query) return true;
    return [
      displayName(card),
      card.position,
      card.departmentName,
      card.email,
      card.inviteEmail,
    ]
      .filter(Boolean)
      .some((value) => value!.toLowerCase().includes(query));
  });
});
const total = computed(() => filteredCards.value.length);
const pagedCards = computed(() => {
  const start = (page.value - 1) * itemsPerPage;
  return filteredCards.value.slice(start, start + itemsPerPage);
});

watch([searchQuery, activeTab], () => {
  page.value = 1;
});

const columns: TableColumn<CompanyCard>[] = [
  { accessorKey: 'name', header: 'NAME' },
  { accessorKey: 'departmentName', header: 'DEPARTMENT' },
  { accessorKey: 'contactCount', header: 'CONTACTS' },
  { accessorKey: 'subscriptionStatus', header: 'SUBSCRIPTION' },
  { accessorKey: 'state', header: 'STATUS' },
  {
    id: 'actions',
    header: '',
    meta: { class: { th: STICKY_ACTIONS_CELL, td: STICKY_ACTIONS_CELL } },
  },
];

const inputUi = {
  base: 'h-[47px] rounded-[4px] border-line bg-raised text-sm text-ink placeholder:text-ink/50',
};
const selectUi = {
  base: 'h-[47px] w-full rounded-[4px] border border-line bg-raised px-4 text-sm text-ink',
  content: 'border border-line bg-surface',
  item: 'text-ink data-[highlighted]:bg-raised',
  value: 'text-ink',
  placeholder: 'text-ink/50',
};
const formFieldClass =
  '[&_label]:mb-0.5 [&_label]:text-sm [&_label]:font-medium [&_label]:text-ink';

function openInfo() {
  isInfoOpen.value = true;
}

function showError(title: string, error: unknown) {
  toast.add({ title, description: apiErrorMessage(error), color: 'error' });
}

function cardPath(card: CompanyCard) {
  return `/platform/${props.organizationSlug}/cards/${card.slug}`;
}

function openRow(card: CompanyCard) {
  if (card.state === 'vacant') openAssign(card);
  else navigateTo(cardPath(card));
}

async function openAssign(card: CompanyCard) {
  selected.value = card;
  // The card still carries the last holder's details; the new person starts
  // blank and keeps only the role, department and website.
  Object.assign(cardForm, {
    firstName: '',
    lastName: '',
    position: card.position,
    email: '',
    phone: '',
    phoneCountryCode: DEFAULT_PHONE_COUNTRY_CODE,
    website: '',
    departmentId: card.departmentId,
    socials: [],
  });
  open.value = true;
  isCardLoading.value = true;
  try {
    const detail = await $fetch<CardDetail>(
      `/api/cards/${card.slug}` as string
    );
    if (selected.value?.id !== card.id) return;
    cardForm.website = detail.website ?? '';
  } catch (error) {
    showError('Could not load the card', error);
  } finally {
    isCardLoading.value = false;
  }
}

async function assignCard() {
  const card = selected.value;
  if (!card) return;
  isSavingCard.value = true;
  try {
    const assigned = await $fetch<{ emailSent: boolean }>(
      `/api/cards/${card.slug}/invitations` as string,
      {
        method: 'POST',
        body: {
          firstName: cardForm.firstName,
          lastName: cardForm.lastName,
          position: cardForm.position,
          email: cardForm.email,
          phone: cardForm.phone,
          phoneCountryCode: cardForm.phoneCountryCode,
          website: normalizeUrlWithHttps(cardForm.website),
          departmentId: cardForm.departmentId,
          socials: normalizeLinkValuesWithHttps(
            resolveSocialLinksForSubmission(cardForm.socials)
          ).filter((link) => link.label && link.value),
        },
      }
    );
    toast.add(
      assigned.emailSent
        ? { title: 'Invite sent', color: 'success' }
        : {
            title: "Card saved, but the email didn't send",
            description: 'Use Resend invite to try\u00a0again.',
            color: 'warning',
          }
    );
    open.value = false;
    await refreshCards();
  } catch (error) {
    showError('Could not send the invite', error);
  } finally {
    isSavingCard.value = false;
  }
}

async function confirmOffboard() {
  const card = cardToOffboard.value;
  if (!card?.memberId) return;
  isOffboarding.value = true;
  try {
    await $fetch(`/api/members/${card.memberId}` as string, {
      method: 'DELETE',
    });
    toast.add({ title: 'Member offboarded', color: 'success' });
    cardToOffboard.value = null;
    open.value = false;
    await refreshCards();
  } catch (error) {
    showError('Could not offboard', error);
  } finally {
    isOffboarding.value = false;
  }
}

async function cancelInvite(card: CompanyCard) {
  if (!card.inviteId) return;
  try {
    await $fetch(`/api/invitations/${card.inviteId}` as string, {
      method: 'PATCH',
      body: { status: 'canceled' },
    });
    toast.add({ title: 'Invite cancelled', color: 'success' });
    open.value = false;
    await refreshCards();
  } catch (error) {
    showError('Could not cancel', error);
  }
}

async function resendInvite(card: CompanyCard) {
  try {
    await $fetch(`/api/cards/${card.slug}/invitation-resends` as string, {
      method: 'POST',
    });
    toast.add({ title: 'Invite sent again', color: 'success' });
  } catch (error) {
    showError('Could not resend', error);
  }
}

function actionItems(card: CompanyCard): DropdownMenuItem[][] {
  const items: DropdownMenuItem[] = [
    {
      label: 'View card',
      icon: 'i-lucide-external-link',
      to: `/c/${card.slug}`,
      target: '_blank',
    },
    {
      label: 'Edit card',
      icon: 'i-lucide-pencil',
      to: cardPath(card),
    },
    {
      label: 'View card holders',
      icon: 'i-lucide-history',
      onSelect: () => {
        holdersCardSlug.value = card.slug;
        isHoldersOpen.value = true;
      },
    },
  ];
  if (card.state === 'vacant') {
    items.push({
      label: 'Assign to someone new',
      icon: 'i-lucide-user-plus',
      onSelect: () => openAssign(card),
    });
  }
  if (card.state === 'active' && !card.isLastAdmin) {
    items.push({
      label: 'Offboard',
      icon: 'i-lucide-user-minus',
      color: 'error',
      onSelect: () => {
        cardToOffboard.value = card;
      },
    });
  }
  if (card.state === 'pending') {
    items.push(
      {
        label: 'Resend invite',
        icon: 'i-lucide-mail',
        onSelect: () => resendInvite(card),
      },
      {
        label: 'Cancel invite',
        icon: 'i-lucide-x',
        color: 'error',
        onSelect: () => cancelInvite(card),
      }
    );
  }
  return [items];
}
</script>

<template>
  <div class="flex flex-col">
    <div class="flex flex-col gap-8 pt-2 sm:pt-0">
      <div class="flex items-center gap-3">
        <h1
          class="text-xl font-normal leading-tight tracking-widest uppercase text-ink sm:text-2xl"
        >
          Members
        </h1>
        <UTooltip text="What are company cards?">
          <UButton
            icon="i-material-symbols:info-outline"
            color="neutral"
            variant="ghost"
            class="size-5 cursor-pointer p-0 text-ink hover:bg-transparent"
            aria-label="What are company cards?"
            @click="openInfo"
          />
        </UTooltip>
      </div>

      <div class="flex flex-col gap-6">
        <UInput
          v-model="searchQuery"
          placeholder="Search by name, position, or department"
          trailing-icon="i-lucide-search"
          color="neutral"
          variant="soft"
          class="w-full flex-1"
          :ui="{
            base: 'h-10 rounded-full border-0 bg-raised px-5 text-sm font-medium text-ink ring-0 placeholder:text-subtle focus-visible:ring-0',
            trailing: 'pe-4',
            trailingIcon: 'size-4 text-subtle',
          }"
        />
        <UTabs
          v-model="selectedTab"
          :items="tabItems"
          :content="false"
          color="neutral"
          variant="pill"
          :ui="{
            root: 'w-full sm:w-fit',
            list: 'bg-surface w-full sm:w-fit rounded-lg p-1',
            indicator: 'bg-raised',
            trigger:
              'data-[state=active]:text-ink data-[state=inactive]:text-subtle rounded-sm px-4 py-2.5 grow-0 whitespace-nowrap text-center sm:text-left w-full sm:w-fit',
          }"
        />
      </div>
    </div>

    <div v-if="isCardsLoading" class="flex flex-col gap-2 pt-2 pb-6">
      <USkeleton v-for="i in 6" :key="i" class="h-16 w-full rounded-md" />
    </div>
    <div
      v-else-if="cardsError && !data"
      class="flex flex-col items-start gap-4 pt-2 pb-6"
    >
      <p class="text-sm text-subtle">
        {{ apiErrorMessage(cardsError, 'Could not load the cards.') }}
      </p>
      <UButton
        label="Try again"
        color="neutral"
        class="h-10 rounded-full bg-ink px-5 text-sm font-medium text-ink-inverse hover:bg-ink/90"
        @click="refreshCards"
      />
    </div>
    <div v-else class="shrink-0 pt-2 pb-6">
      <UTable
        data-ph-mask-rows
        :data="pagedCards"
        :columns="columns"
        :ui="{
          base: 'w-full min-w-225',
          th: 'px-4 py-4 border-b border-raised text-xs font-medium tracking-wide uppercase text-ink',
          td: 'px-4 py-4 border-b border-raised text-sm',
          tr: 'bg-transparent cursor-pointer hover:bg-raised/50',
          empty: 'py-16 text-center text-sm text-muted',
        }"
        class="hide-scrollbar w-full"
        @select="(_event, row) => openRow(row.original)"
      >
        <template #name-cell="{ row }">
          <div class="flex items-center gap-3">
            <!-- A vacant card has no person behind it, so no initials. -->
            <span
              v-if="row.original.state === 'vacant'"
              class="flex size-10 shrink-0 items-center justify-center rounded-full border border-dashed border-line-strong"
            >
              <UIcon name="i-lucide-user-plus" class="size-4 text-subtle" />
            </span>
            <UiAvatar
              v-else
              :name="
                `${row.original.firstName} ${row.original.lastName ?? ''}`.trim() ||
                row.original.holderName ||
                ''
              "
              :src="resolveObjectStorageUrl(row.original.avatarUrl)"
              :size="40"
            />
            <div class="flex min-w-0 flex-col gap-0.5">
              <span class="font-medium text-ink">{{
                displayName(row.original)
              }}</span>
              <span class="text-sm text-subtle">{{
                row.original.position
              }}</span>
            </div>
          </div>
        </template>
        <template #departmentName-cell="{ row }">
          <span class="text-subtle">{{
            row.original.departmentName || '—'
          }}</span>
        </template>
        <template #contactCount-cell="{ row }">
          <span class="text-subtle">{{ row.original.contactCount }}</span>
        </template>
        <template #subscriptionStatus-cell="{ row }">
          <div class="flex flex-col gap-0.5">
            <span class="font-medium text-ink">{{
              subscriptionLabel(row.original.subscriptionStatus)
            }}</span>
            <span
              v-if="
                subscriptionWhen(
                  row.original.subscriptionStatus,
                  row.original.periodEnd
                )
              "
              class="text-xs text-subtle"
            >
              {{
                subscriptionWhen(
                  row.original.subscriptionStatus,
                  row.original.periodEnd
                )
              }}
            </span>
          </div>
        </template>
        <template #state-cell="{ row }">
          <span
            :class="
              row.original.state === 'active' ? 'text-ink' : 'text-subtle'
            "
          >
            {{ statusLabel(row.original.state) }}
          </span>
        </template>
        <template #actions-cell="{ row }">
          <UDropdownMenu :items="actionItems(row.original)">
            <UTooltip
              :ui="{ text: 'ph-mask' }"
              :text="`Actions for ${displayName(row.original)}`"
            >
              <UButton
                size="xl"
                icon="i-mdi-dots-vertical"
                color="neutral"
                variant="ghost"
                class="text-muted"
                :aria-label="`Actions for ${displayName(row.original)}`"
                @click.stop
              />
            </UTooltip>
          </UDropdownMenu>
        </template>
      </UTable>
    </div>

    <div
      class="flex w-full min-w-0 items-center justify-center pt-2 sm:justify-end"
    >
      <UPagination
        v-model:page="page"
        :total="total"
        :items-per-page="itemsPerPage"
        :sibling-count="siblingCount"
        :show-edges="showEdges"
        show-controls
        color="neutral"
        variant="outline"
      />
    </div>
  </div>

  <USlideover
    v-model:open="open"
    side="right"
    inset
    title="Assign card"
    :ui="{
      header: 'border-b-2 border-raised px-6 py-6',
      title: 'text-sm font-medium tracking-[1.4px] text-ink uppercase',
      body: 'px-6',
    }"
  >
    <template v-if="selected" #body>
      <form class="flex flex-col gap-4 py-2" @submit.prevent="assignCard">
        <p class="text-sm leading-relaxed text-subtle">
          Fill in the new holder's details. They get an invite at this email to
          claim the&nbsp;card.
        </p>
        <fieldset :disabled="isCardLoading" class="flex flex-col gap-4">
          <UFormField label="First name" :class="formFieldClass" required>
            <UInput v-model="cardForm.firstName" class="w-full" :ui="inputUi" />
          </UFormField>
          <UFormField label="Last name" :class="formFieldClass">
            <UInput v-model="cardForm.lastName" class="w-full" :ui="inputUi" />
          </UFormField>
          <UFormField label="Position" :class="formFieldClass" required>
            <UInput v-model="cardForm.position" class="w-full" :ui="inputUi" />
          </UFormField>
          <UFormField label="Email" :class="formFieldClass" required>
            <UInput
              v-model="cardForm.email"
              type="email"
              class="w-full"
              :ui="inputUi"
            />
          </UFormField>
          <UFormField label="Phone" :class="formFieldClass">
            <UiPhoneField
              v-model="cardForm.phone"
              v-model:country-code="cardForm.phoneCountryCode"
              name="phone"
              :ui="inputUi"
            />
          </UFormField>
          <UFormField label="Website" :class="formFieldClass">
            <UInput v-model="cardForm.website" class="w-full" :ui="inputUi" />
          </UFormField>
          <UFormField label="Department" :class="formFieldClass">
            <USelect
              v-model="cardForm.departmentId"
              :items="departmentItems"
              value-key="value"
              class="w-full"
              :ui="selectUi"
            />
          </UFormField>
          <CardSocialLinksField v-model="cardForm.socials" />
        </fieldset>
        <div class="flex flex-wrap items-center justify-end gap-2">
          <UButton
            type="submit"
            label="Send invite"
            leading-icon="i-lucide-send"
            :loading="isSavingCard"
            :disabled="isCardLoading"
            color="neutral"
            class="h-10 cursor-pointer rounded-full bg-ink pr-6 pl-5 text-sm font-medium text-ink-inverse hover:bg-ink/90"
          />
        </div>
      </form>
    </template>
  </USlideover>

  <OrganizationCardHoldersSlideover
    v-if="holdersCardSlug"
    v-model:open="isHoldersOpen"
    :card-slug="holdersCardSlug"
  />

  <UiConfirmDeleteModal
    v-model:open="isRemoveOpen"
    title="Offboard member?"
    confirm-label="Offboard"
    :pending="isOffboarding"
    @confirm="confirmOffboard"
  >
    <template v-if="cardToOffboard">
      <span data-ph-mask>{{ displayName(cardToOffboard) }}</span> loses this
      company card. Their contacts stay with the card for the next person. Their
      personal account is not removed.
    </template>
  </UiConfirmDeleteModal>

  <UModal
    v-model:open="isInfoOpen"
    title="What are company cards?"
    :ui="{
      content: 'sm:max-w-120 rounded-lg bg-surface',
      title: 'text-sm font-medium uppercase tracking-widest text-ink',
      body: 'px-5 py-4 sm:px-6 sm:py-5',
    }"
  >
    <template #body>
      <p class="text-sm leading-relaxed text-subtle">
        Each person has one company card. Offboard a departing employee, then
        assign the vacant card to someone new. The old link retires and the
        contact history stays on the card.
      </p>
    </template>
  </UModal>
</template>

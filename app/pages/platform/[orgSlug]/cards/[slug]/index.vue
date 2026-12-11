<script setup lang="ts">
import type { TabsItem } from '@nuxt/ui';
import {
  CARD_PAYMENT_KINDS,
  type CardPaymentKind,
} from '~~/shared/contracts/billing';
import { ORGANIZATION_TYPES } from '~~/shared/utils/constants';
import { roleHasPermission } from '~~/shared/permissions/organization';
import {
  cardHolderName,
  isCommunityCard,
  isOrganizationCard,
} from '~/features/card/utils/card-badge';

definePageMeta({
  layout: 'platform',
});

useSeoMeta({ ...getSeoTitle('Edit Card - LA PERSONA') });

const route = useRoute();
const router = useRouter();
const orgSlug = computed(() => String(route.params.orgSlug || ''));
const slug = computed(() => String(route.params.slug || ''));

const {
  data: card,
  isPending: isCardPending,
  error: cardError,
} = useCardQuery(slug);
const showCardUnavailable = computed(
  () => !isCardPending.value && (!!cardError.value || !card.value)
);
const isCommunity = computed(() => !!card.value && isCommunityCard(card.value));
const isOrganization = computed(
  () => !!card.value && isOrganizationCard(card.value)
);
const { data: userOrgs } = useUserOrganizations();
// Company admins open members' cards from the Members page.
const isCompanyManager = computed(() => {
  const org = userOrgs.value?.find((item) => item.slug === orgSlug.value);
  return (
    org?.type === ORGANIZATION_TYPES.COMPANY &&
    roleHasPermission(org.role, 'card:readAll')
  );
});
const backPath = computed(() =>
  isCompanyManager.value
    ? `/platform/${orgSlug.value}/members`
    : `/platform/${orgSlug.value}/cards`
);
const backLabel = computed(() =>
  isCompanyManager.value ? 'Back to members' : 'Back to cards'
);
const isHoldersOpen = ref(false);

function openHolders() {
  isHoldersOpen.value = true;
}

const { data: subscription } = useCardSubscriptionQuery(slug, {
  enabled: () => !!card.value && !isCommunity.value,
});

const isPendingApproval = computed(() => {
  const status = card.value?.subscription?.status;
  return status === 'pending_approval' || status === 'submitted';
});
const isTrial = computed(
  () =>
    !!card.value?.subscription?.isTrial ||
    card.value?.subscription?.status === 'trial'
);

const badgeLabel = computed(() => {
  if (!card.value) return '';
  if (isOrganization.value) return card.value.organization.name;
  if (isPendingApproval.value) return 'Pending';
  const planCode = card.value.subscription?.planCode;
  if (!planCode || isTrial.value) return 'Standard (Trial)';
  if (planCode === 'founder-club') return "Founders' Club";
  if (planCode === 'premium') return 'Premium';
  return 'Standard';
});

const showUpgradeButton = computed(() => {
  const planCode = card.value?.subscription?.planCode;
  if (isOrganization.value) return false;
  if (planCode === 'premium' || planCode === 'founder-club') return false;
  return isTrial.value || planCode === 'standard';
});
const upgradeButtonLabel = computed(() =>
  isTrial.value ? 'Upgrade to Premium' : 'Update to Premium'
);

// Kept in the URL so links (e.g. a paused public card) can open the slideover.
const paymentKind = computed<CardPaymentKind | null>(() => {
  const kind = route.query.payment;
  return CARD_PAYMENT_KINDS.includes(kind as CardPaymentKind)
    ? (kind as CardPaymentKind)
    : null;
});

function setPaymentKind(kind: CardPaymentKind | null) {
  const { payment: _payment, ...query } = route.query;
  router.replace({ query: kind ? { ...query, payment: kind } : query });
}

const isPaymentOpen = computed({
  get: () => paymentKind.value !== null,
  set: (open) => {
    if (!open) setPaymentKind(null);
  },
});

function openRenewal() {
  setPaymentKind('renewal');
}

function openPremiumUpgrade() {
  setPaymentKind('premium_upgrade');
}

const isPendingInfoOpen = ref(false);

function openPendingInfo() {
  if (isPendingApproval.value) isPendingInfoOpen.value = true;
}

const tabs: TabsItem[] = [
  { label: 'Contact Info', value: 'contact' },
  { label: 'QR & Wallpaper', value: 'wallpaper' },
];

const activeTab = computed({
  get: () => (route.query.tab as string) || 'contact',
  set: (tab) => router.push({ path: route.path, query: { tab } }),
});
</script>

<template>
  <div
    v-if="isCardPending"
    class="flex min-h-[calc(100vh-7rem)] items-center justify-center"
  >
    <UIcon name="i-lucide-loader-2" class="size-8 animate-spin text-ink/70" />
  </div>

  <div
    v-else-if="showCardUnavailable"
    class="flex min-h-[calc(100vh-7rem)] flex-col items-center justify-center gap-4"
  >
    <UIcon
      name="i-material-symbols:cards-stack-outline-sharp"
      class="size-8 text-muted"
    />
    <h2 class="text-base font-medium uppercase tracking-widest text-ink">
      Card not found
    </h2>
    <p class="max-w-[20rem] text-center text-sm text-muted">
      This card does not exist or you do not have permission to access it.
    </p>
    <UButton
      :label="isCompanyManager ? 'Back to Members' : 'Back to Cards'"
      icon="i-lucide-arrow-left"
      color="neutral"
      class="mt-2 h-10 text-sm rounded-full bg-ink px-5 font-medium text-ink-inverse hover:bg-ink/90"
      :to="backPath"
    />
  </div>

  <template v-else>
    <BillingSubscriptionBanner
      v-if="subscription && !isCommunity"
      :overview="subscription"
      @renew="openRenewal"
    />

    <div class="flex flex-col gap-8 pt-2 sm:pt-0">
      <div class="flex min-w-0 items-start gap-3">
        <UTooltip :text="backLabel">
          <UButton
            icon="i-lucide-chevron-left"
            color="primary"
            class="size-7! bg-ink/5 mt-1 mr-1 sm:mr-2 text-ink hover:bg-ink/10 flex items-center justify-center"
            :aria-label="backLabel"
            :to="backPath"
          />
        </UTooltip>
        <div class="mt-1 min-w-0 max-w-3xl">
          <!-- Inline so the badge follows the name's last word when it wraps. -->
          <div class="text-xl leading-[1.2] text-balance sm:text-2xl">
            <h1 class="inline font-normal tracking-widest uppercase text-ink">
              {{ card?.firstName }} {{ card?.lastName }}
            </h1>
            <UBadge
              class="relative -top-0.5 ml-3 inline-block rounded-md px-2 py-1.25 align-middle text-[0.625rem] leading-none font-medium tracking-wider"
              :class="[
                isPendingApproval
                  ? 'cursor-pointer bg-amber-500/20 text-amber-700 dark:text-amber-300'
                  : 'bg-ink/10 text-ink',
                isOrganization ? 'normal-case' : 'uppercase',
              ]"
              @click="openPendingInfo"
            >
              {{ badgeLabel }}
            </UBadge>
          </div>
          <p class="mt-2 text-sm leading-5 text-muted">
            Manage your contact information, QR, and wallpaper.
          </p>
        </div>
      </div>

      <div
        class="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between"
      >
        <UTabs
          v-model="activeTab"
          :items="tabs"
          :content="false"
          color="neutral"
          variant="pill"
          size="lg"
          :ui="{
            root: 'items-start w-fit max-w-full',
            list: 'bg-surface w-fit max-w-full rounded-lg p-1 overflow-x-auto',
            indicator: 'bg-raised',
            trigger:
              'data-[state=active]:text-ink data-[state=inactive]:text-subtle rounded-sm px-4 py-2.5 grow-0',
          }"
        />
        <UButton
          v-if="showUpgradeButton"
          :label="upgradeButtonLabel"
          leading-icon="i-lucide-chevrons-up"
          color="neutral"
          :ui="{ leadingIcon: 'size-4' }"
          class="h-11 w-fit cursor-pointer rounded-full bg-ink pr-6 pl-5 text-sm font-medium text-ink-inverse hover:bg-ink/90"
          @click="openPremiumUpgrade"
        />
        <UButton
          v-if="isCompanyManager"
          label="Holders"
          leading-icon="i-lucide-history"
          color="neutral"
          :ui="{ leadingIcon: 'size-4' }"
          class="h-11 w-fit cursor-pointer rounded-full bg-ink pr-6 pl-5 text-sm font-medium text-ink-inverse hover:bg-ink/90"
          @click="openHolders"
        />
      </div>
    </div>

    <CardInfoForm
      v-if="activeTab === 'contact'"
      :is-company-manager="isCompanyManager"
    />
    <CardWallpaperDownload v-if="activeTab === 'wallpaper'" />

    <BillingCardPaymentSlideover
      v-if="card"
      v-model:open="isPaymentOpen"
      :card-slug="card.slug"
      :organization-slug="card.organization.slug"
      :kind="paymentKind"
    />

    <OrganizationCardHoldersSlideover
      v-if="card && isCompanyManager"
      v-model:open="isHoldersOpen"
      :card-slug="card.slug"
    />

    <CardPendingApprovalInfo
      v-model:open="isPendingInfoOpen"
      :card-name="card ? cardHolderName(card) : 'This card'"
    />
  </template>
</template>

<script setup lang="ts">
import type { CardDetail } from '~~/shared/contracts/card';
import { ORGANIZATION_TYPES } from '~~/shared/utils/constants';
import { communityCardPath } from '~~/shared/utils/routes';
import {
  cardBadgeColor,
  cardBadgeLabel,
  cardEditorPath,
  cardHolderName,
  isCardPendingApproval,
  isOrganizationCard,
} from '~/features/card/utils/card-badge';

const props = defineProps<{ card: CardDetail }>();
const emit = defineEmits<{
  delete: [card: CardDetail];
  showPendingInfo: [cardName: string];
  showQr: [card: CardDetail];
}>();

const isOrganization = computed(() => isOrganizationCard(props.card));
// Community and company cards belong to the organization; only Thakhin or an admin removes them.
const isPersonal = computed(
  () => props.card.organization.type === ORGANIZATION_TYPES.PERSONAL
);
const isPending = computed(
  () => !isOrganization.value && isCardPendingApproval(props.card)
);
const hasSplinePreview = computed(() => !!props.card.splineUrl?.trim());

const toast = useToast();
const { mutateAsync: updateCard, isPending: isUpdatingVisibility } =
  useUpdateCardMutation(() => props.card.slug);
const isPublic = computed(() => props.card.visibility === 'public');
const visibilityHint = computed(() => {
  const label = cardBadgeLabel(props.card);
  return isPublic.value
    ? `Anyone can see your ${label}\u00a0card.`
    : `Only LA PERSONA users can see your ${label}\u00a0card.`;
});

async function changeVisibility(makePublic: boolean) {
  try {
    await updateCard({ visibility: makePublic ? 'public' : 'members' });
    const label = cardBadgeLabel(props.card);
    toast.add({
      title: makePublic ? 'Card is public' : 'Card is members only',
      description: makePublic
        ? `Anyone can see your ${label} card\u00a0now.`
        : `Only LA PERSONA users can see your ${label} card\u00a0now.`,
      color: 'success',
    });
  } catch (error) {
    toast.add({
      title: 'Could not change card visibility',
      description: apiErrorMessage(error),
      color: 'error',
    });
  }
}

const { mutateAsync: updateSearchListing, isPending: isUpdatingSearch } =
  useUpdateCardMutation(() => props.card.slug);
const isHiddenByOrganization = computed(
  () => props.card.organization.hideCardsFromSearch
);
const isListedInSearch = computed(
  () => !props.card.hideFromSearch && !isHiddenByOrganization.value
);
const searchHint = computed(() => {
  if (isHiddenByOrganization.value)
    return `${props.card.organization.name} hides its cards from search\u00a0engines.`;
  return isListedInSearch.value
    ? 'Search engines like Google can list this\u00a0card.'
    : "Search engines won't list this\u00a0card.";
});

async function changeSearchListing(isListed: boolean) {
  try {
    await updateSearchListing({ hideFromSearch: !isListed });
    toast.add({
      title: isListed
        ? 'Card is visible to search engines'
        : 'Card is hidden from search engines',
      description: isListed
        ? 'Google and other search engines can list it\u00a0again.'
        : 'It still opens from your QR code and\u00a0link.',
      color: 'success',
    });
  } catch (error) {
    toast.add({
      title: 'Could not change search visibility',
      description: apiErrorMessage(error),
      color: 'error',
    });
  }
}

function onBadgeClick() {
  if (isPending.value) emit('showPendingInfo', cardHolderName(props.card));
}
</script>

<template>
  <UCard
    variant="outline"
    class="aspect-[1/0.9] w-full min-h-0 cursor-pointer overflow-hidden bg-raised"
    :ui="{
      root: 'relative flex h-full min-h-0 flex-col rounded-xl',
      body: 'min-h-0 flex-1 p-8 lg:p-10',
      footer: 'shrink-0 bg-surface',
    }"
    @click="navigateTo(cardEditorPath(card))"
  >
    <div class="relative h-full min-h-0">
      <UiSkeletonImage
        v-if="card.cardBackUrl"
        :src="resolveObjectStorageUrl(card.cardBackUrl)"
        :alt="`${cardHolderName(card)} card back`"
        width="640"
        class="absolute inset-0 m-auto size-full rounded-md object-contain"
      />
      <div
        v-else
        class="flex h-full w-full items-center justify-center rounded-md border border-line bg-[#ececef] dark:bg-[#1f1f1f]"
      >
        <UIcon
          name="i-material-symbols:cards-star-outline-rounded"
          class="size-8 text-subtle"
        />
      </div>
    </div>
    <!-- Pinned to the card: 12px corner, 8px gap, so the badge's own 4px corner. -->
    <UBadge
      class="absolute top-2 right-2 z-1 max-w-[70%] font-semibold"
      :class="[
        isOrganization ? 'normal-case' : 'uppercase',
        isPending
          ? 'cursor-pointer bg-amber-500/20 text-amber-700 dark:text-amber-300'
          : 'bg-surface text-ink',
      ]"
      :color="cardBadgeColor(card)"
      size="sm"
      @click.stop="onBadgeClick"
    >
      <UiOverflowMarquee v-if="isOrganization" :text="cardBadgeLabel(card)" />
      <template v-else>{{ cardBadgeLabel(card) }}</template>
    </UBadge>

    <template #footer>
      <div>{{ cardHolderName(card) }}</div>
      <div
        class="mt-4 flex flex-wrap items-center justify-start gap-x-1.5 gap-y-3"
        @click.stop
      >
        <UButton
          v-if="hasSplinePreview"
          label="View"
          icon="i-lucide-scan-eye"
          color="primary"
          size="sm"
          class="h-7 rounded-full bg-ink/5 px-2.5 text-ink hover:bg-ink/15"
          :ui="{ leadingIcon: 'size-3.5' }"
          :to="communityCardPath(card.slug)"
        />
        <UPopover
          v-else
          :ui="{
            content:
              'max-w-[240px] rounded-md border border-line bg-surface p-3 text-sm text-ink leading-relaxed',
          }"
        >
          <UButton
            label="View"
            icon="i-lucide-scan-eye"
            color="primary"
            size="sm"
            class="h-7 rounded-full bg-ink/5 px-2.5 text-ink hover:bg-ink/15"
            :ui="{ leadingIcon: 'size-3.5' }"
          />
          <template #content>3D card is still cooking.</template>
        </UPopover>
        <UButton
          label="Edit"
          icon="i-lucide-square-pen"
          color="primary"
          size="sm"
          class="h-7 rounded-full bg-ink/5 px-2.5 text-ink hover:bg-ink/15"
          :ui="{ leadingIcon: 'size-3.5' }"
          :href="cardEditorPath(card)"
        />
        <UButton
          label="QR"
          color="primary"
          size="sm"
          class="h-7 rounded-full bg-ink/5 px-2.5 text-ink hover:bg-ink/15"
          @click="emit('showQr', card)"
        >
          <template #leading>
            <IconQrCode class="size-3.5" />
          </template>
        </UButton>
        <div class="ml-auto flex items-center gap-3">
          <UTooltip v-if="isPersonal" text="Delete card">
            <UButton
              icon="i-lucide-trash-2"
              color="error"
              variant="soft"
              size="sm"
              aria-label="Delete card"
              @click="emit('delete', card)"
            />
          </UTooltip>
          <!-- The span takes the tooltip's data-state; on USwitch it would override checked/unchecked. -->
          <UTooltip :text="visibilityHint">
            <span class="flex">
              <USwitch
                :model-value="isPublic"
                :disabled="isUpdatingVisibility"
                checked-icon="i-lucide-globe"
                unchecked-icon="i-lucide-lock"
                size="md"
                :ui="{
                  container: 'h-7',
                  base: 'h-7 w-12 px-0.5 data-[state=checked]:bg-ink/5 data-[state=unchecked]:bg-ink/5',
                  thumb:
                    'size-5 shadow-none data-[state=checked]:translate-x-5 data-[state=checked]:bg-ink data-[state=unchecked]:bg-ink/20',
                  icon: 'size-3 group-data-[state=checked]:text-dark group-data-[state=unchecked]:text-ink',
                }"
                :aria-label="visibilityHint"
                @update:model-value="changeVisibility"
              />
            </span>
          </UTooltip>
          <UTooltip :text="searchHint">
            <span class="flex">
              <USwitch
                :model-value="isListedInSearch"
                :disabled="isUpdatingSearch || isHiddenByOrganization"
                checked-icon="i-lucide-search"
                unchecked-icon="i-lucide-search-x"
                size="md"
                :ui="{
                  container: 'h-7',
                  base: 'h-7 w-12 px-0.5 data-[state=checked]:bg-ink/5 data-[state=unchecked]:bg-ink/5',
                  thumb:
                    'size-5 shadow-none data-[state=checked]:translate-x-5 data-[state=checked]:bg-ink data-[state=unchecked]:bg-ink/20',
                  icon: 'size-3 group-data-[state=checked]:text-dark group-data-[state=unchecked]:text-ink',
                }"
                :aria-label="searchHint"
                @update:model-value="changeSearchListing"
              />
            </span>
          </UTooltip>
        </div>
      </div>
    </template>
  </UCard>
</template>

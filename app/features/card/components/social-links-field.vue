<script setup lang="ts">
import {
  CARD_LINK_SELECT_ITEMS,
  defaultNewLinkLabel,
  toCardLinkMenuItems,
} from '~~/shared/constants/card-link-options';
import {
  CUSTOM_SOCIAL_LABEL,
  createLinkTypeItemsWithCustom,
  type SocialFormLink,
} from '~~/shared/utils/social-links';

const MAX_LINKS = 30;

const links = defineModel<SocialFormLink[]>({ required: true });

const linkTypeItems = computed(() =>
  toCardLinkMenuItems(createLinkTypeItemsWithCustom(CARD_LINK_SELECT_ITEMS))
);
const inputUi = {
  base: 'h-[47px] rounded-[4px] border-line bg-raised text-sm text-ink placeholder:text-ink/50',
};

function addLink() {
  links.value.push({
    label: defaultNewLinkLabel(
      linkTypeItems.value.flat().map((item) => item.label),
      links.value.map((link) => link.label)
    ),
    value: '',
    customLabel: '',
  });
}

function removeLink(index: number) {
  links.value.splice(index, 1);
}
</script>

<template>
  <div class="flex flex-col gap-3">
    <div class="flex items-center justify-between">
      <p class="text-sm font-medium text-ink">Social / professional links</p>
      <UButton
        v-if="links.length < MAX_LINKS"
        type="button"
        icon="i-heroicons-plus-circle"
        label="Add link"
        size="sm"
        class="rounded-full bg-raised px-3 text-xs text-ink hover:bg-line"
        @click="addLink"
      />
    </div>
    <p
      v-if="!links.length"
      class="rounded-[6px] border border-dashed border-ink/10 px-4 py-5 text-center text-sm text-muted"
    >
      No links&nbsp;yet.
    </p>
    <div
      v-for="(link, index) in links"
      :key="index"
      class="flex flex-col gap-2 rounded-[6px] border border-ink/10 bg-ink/5 p-3"
    >
      <div class="flex items-center gap-2">
        <div class="min-w-0 flex-1">
          <CardLinkTypeSelect v-model="link.label" :items="linkTypeItems" />
        </div>
        <UTooltip text="Remove link">
          <UButton
            type="button"
            icon="i-lucide-trash-2"
            color="error"
            variant="ghost"
            class="hover:bg-error/10"
            aria-label="Remove link"
            @click="removeLink(index)"
          />
        </UTooltip>
      </div>
      <UInput
        v-if="link.label === CUSTOM_SOCIAL_LABEL"
        v-model="link.customLabel"
        placeholder="Custom label"
        aria-label="Custom label"
        class="w-full"
        :ui="inputUi"
      />
      <UInput
        v-model="link.value"
        placeholder="Link"
        aria-label="Link"
        class="w-full"
        :ui="inputUi"
      />
    </div>
  </div>
</template>

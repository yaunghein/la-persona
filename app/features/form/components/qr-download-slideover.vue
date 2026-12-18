<script setup lang="ts">
import { slugify } from '~~/shared/utils/slugify';
import type { FormSource } from '~~/shared/contracts/form';
import type { QrArtworkLayout } from '~/features/form/utils/qr-artwork';

const props = defineProps<{
  source: FormSource | null;
  formTitle: string;
  layouts: { value: QrArtworkLayout; label: string; description: string }[];
}>();

const open = defineModel<boolean>('open', { required: true });

const toast = useToast();
const layout = ref<QrArtworkLayout>('full');
const preview = ref('');
const isExporting = ref(false);

const artworkInput = computed(() =>
  props.source
    ? {
        url: props.source.url,
        layout: layout.value,
        title: props.formTitle,
        sourceName: props.source.name,
      }
    : null
);

watch(
  [artworkInput, open],
  async ([input, isOpen]) => {
    if (!input || !isOpen || !import.meta.client) return;
    const svg = await renderQrArtworkSvg(input);
    preview.value = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  },
  { immediate: true }
);

function fileName(extension: 'png' | 'svg') {
  const base = slugify(`${props.formTitle} ${props.source?.name ?? ''}`).slice(
    0,
    64
  );
  return `${base || 'form-qr'}-qr.${extension}`;
}

async function download(format: 'png' | 'svg') {
  if (!artworkInput.value) return;
  isExporting.value = true;
  try {
    const blob =
      format === 'png'
        ? await renderQrArtworkPng(artworkInput.value)
        : new Blob([await renderQrArtworkSvg(artworkInput.value)], {
            type: 'image/svg+xml',
          });
    downloadFile({ blob, fileName: fileName(format) });
  } catch {
    toast.add({
      title: 'Download failed',
      description: 'Could not create the QR image. Please try again.',
      color: 'error',
    });
  } finally {
    isExporting.value = false;
  }
}
</script>

<template>
  <USlideover
    v-model:open="open"
    side="right"
    inset
    title="Download QR"
    close-icon="i-material-symbols:close-small"
    :ui="{
      content: 'bg-surface',
      header: 'border-b-2 border-raised px-6 py-6',
      title: 'text-sm font-medium tracking-[1.4px] text-ink uppercase',
      body: 'px-6',
    }"
  >
    <template #body>
      <div class="flex flex-col gap-8 py-8">
        <div class="space-y-3">
          <h3 class="text-sm font-medium text-ink">{{ source?.name }}</h3>
          <p class="text-sm leading-normal text-subtle">
            Choose what to print with the code. PNG works everywhere; SVG stays
            sharp at any size for print&nbsp;shops.
          </p>
        </div>

        <URadioGroup
          v-model="layout"
          :items="layouts"
          value-key="value"
          color="neutral"
          variant="card"
          :ui="{
            fieldset: 'gap-2',
            item: 'rounded-lg border-line bg-raised/40 has-data-[state=checked]:border-ink',
            label: 'text-sm font-medium text-ink',
            description: 'text-sm text-subtle',
            base: 'ring-ink/40',
          }"
        />

        <div
          class="flex justify-center rounded-xl border border-raised bg-white p-4"
        >
          <img
            v-if="preview"
            :src="preview"
            alt="QR preview"
            class="max-h-90 w-auto"
          />
        </div>
      </div>
    </template>

    <template #footer>
      <div class="flex w-full items-center justify-end gap-2">
        <UButton
          label="SVG"
          leading-icon="i-lucide-download"
          color="neutral"
          class="h-10 cursor-pointer rounded-full bg-raised pr-6 pl-5 text-sm font-medium text-ink hover:bg-line disabled:bg-raised"
          :loading="isExporting"
          @click="download('svg')"
        />
        <UButton
          label="PNG"
          leading-icon="i-lucide-download"
          color="neutral"
          class="h-10 cursor-pointer rounded-full bg-ink pr-6 pl-5 text-sm font-medium text-ink-inverse hover:bg-ink/90"
          :loading="isExporting"
          @click="download('png')"
        />
      </div>
    </template>
  </USlideover>
</template>

<script setup lang="ts">
const props = defineProps<{
  content: string;
}>();

const isHtml = computed(() => /<[a-z][^>]*>/i.test(props.content));
</script>

<template>
  <div
    v-if="isHtml"
    :lang="textLang(content)"
    class="community-rich-text-view"
    v-html="content"
  />
  <p v-else :lang="textLang(content)" class="whitespace-pre-line">
    {{ content }}
  </p>
</template>

<style scoped>
.community-rich-text-view :deep(p) {
  margin: 0;
}

.community-rich-text-view :deep(p + p) {
  margin-top: 0.75rem;
}

.community-rich-text-view :deep(ul) {
  list-style-type: disc;
  list-style-position: outside;
  margin: 0.5rem 0 0.75rem;
  padding-inline-start: 1.25rem;
}

.community-rich-text-view :deep(ol) {
  list-style-type: decimal;
  list-style-position: outside;
  margin: 0.5rem 0 0.75rem;
  padding-inline-start: 1.25rem;
}

.community-rich-text-view :deep(li) {
  margin: 0;
}

.community-rich-text-view :deep(li + li) {
  margin-top: 0.25rem;
}

.community-rich-text-view :deep(li p + p) {
  margin-top: 0;
}

.community-rich-text-view :deep(strong) {
  color: var(--lp-ink);
}

.community-rich-text-view :deep(a) {
  text-decoration: underline;
}
</style>

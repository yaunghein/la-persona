<script setup lang="ts">
defineProps<{
  /** `href` makes the value a link styled as plain text (mailto:, tel:). */
  rows: { label: string; value: string; href?: string }[];
}>();
</script>

<template>
  <table
    role="presentation"
    cellpadding="0"
    cellspacing="0"
    style="margin: 24px 0 0; border-collapse: collapse"
  >
    <tr v-for="row in rows" :key="row.label">
      <td
        style="
          padding: 5px 20px 5px 0;
          font-size: 14px;
          line-height: 1.5;
          font-weight: 700;
          white-space: nowrap;
          vertical-align: top;
        "
      >
        {{ row.label }}:
      </td>
      <td
        style="
          padding: 5px 0;
          font-size: 14px;
          line-height: 1.5;
          vertical-align: top;
          white-space: pre-line;
          word-break: break-word;
        "
      >
        <a
          v-if="row.href && row.value"
          :href="row.href"
          style="color: #121212; text-decoration: none"
          >{{ row.value }}</a
        >
        <template v-else>{{ row.value || 'N/A' }}</template>
      </td>
    </tr>
  </table>
</template>

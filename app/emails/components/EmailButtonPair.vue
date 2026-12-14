<script setup lang="ts">
import EmailButton from './EmailButton.vue';

defineProps<{ primaryHref: string; secondaryHref: string }>();

// A border, not text-underline-offset, so the gap shows in every mail app.
const linkStyle =
  'color: #00041f; text-decoration: none; border-bottom: 1px solid #00041f; padding-bottom: 2px';
</script>

<template>
  <!-- The main action as a button, the other as a quieter link beside it. A table keeps them on one line in every mail app. -->
  <table
    role="presentation"
    cellpadding="0"
    cellspacing="0"
    style="margin: 20px 0 0; border-collapse: collapse"
  >
    <tbody>
      <tr>
        <td style="vertical-align: middle">
          <EmailButton :href="primaryHref" style="margin: 0">
            <slot name="primary" />
          </EmailButton>
        </td>
        <!-- Same type as the button's label, so the two read as a pair. -->
        <td
          style="
            padding-left: 24px;
            vertical-align: middle;
            font-size: 14px;
            line-height: 16px;
            font-weight: 700;
            color: #00041f;
            white-space: nowrap;
          "
        >
          <a :href="secondaryHref" target="_blank" :style="linkStyle">
            <slot name="secondary" />
          </a>
        </td>
      </tr>
    </tbody>
  </table>
</template>

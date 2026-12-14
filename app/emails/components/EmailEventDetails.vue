<script setup lang="ts">
import { computed } from 'vue';
import { emailAsset, ink, sectionTitleStyle, textStyle } from './email-styles';

const props = defineProps<{
  eventDate: string;
  eventTime: string;
  eventLocation: string;
  directionsUrl?: string | null;
  assetBaseUrl: string;
}>();

const valueStyle = `margin: 0; ${textStyle}; font-weight: 500`;

// Keeps "14 May" and "6 PM" together when a narrow screen wraps the line.
const date = computed(() => props.eventDate.replace(/^(\d+) /, '$1 '));
const time = computed(() => props.eventTime.replace(/ (AM|PM)/g, ' $1'));
</script>

<template>
  <EText :style="sectionTitleStyle"><strong>Event</strong> Details</EText>
  <ERow
    v-for="row in [
      { icon: 'email-icon-calendar.png', lines: [date, time] },
      { icon: 'email-icon-location.png', lines: [eventLocation] },
    ]"
    :key="row.icon"
    style="margin-top: 12px"
  >
    <EColumn style="width: 64px; padding: 4px; vertical-align: middle">
      <EImg
        :src="emailAsset(assetBaseUrl, row.icon)"
        alt=""
        width="56"
        height="56"
        style="display: block; width: 56px; height: 56px"
      />
    </EColumn>
    <EColumn style="padding-left: 8px; vertical-align: middle">
      <EText v-for="line in row.lines" :key="line" :style="valueStyle">
        {{ line }}
      </EText>
      <EText
        v-if="row.icon === 'email-icon-location.png' && directionsUrl"
        style="margin: 2px 0 0"
      >
        <ELink
          :href="directionsUrl"
          target="_blank"
          :style="`font-size: 12px; line-height: 1.5; font-weight: 500; letter-spacing: 1.2px; text-decoration: underline; ${ink}`"
        >
          Get&nbsp;Directions
        </ELink>
      </EText>
    </EColumn>
  </ERow>
</template>

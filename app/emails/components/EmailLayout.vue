<script setup lang="ts">
import { provide } from 'vue';
import type { EmailBrand } from '../../../shared/utils/email-brand';
import { BUTTON_COLOR_KEY, DEFAULT_BUTTON_COLOR } from './email-styles';

/*
 * Templates don't declare `brand`, `reason` or `unsubscribeUrl`:
 * the notification passes them to the template and Vue's attribute
 * fallthrough hands them to this root layout.
 */
const props = withDefaults(
  defineProps<{
    preview?: string;
    /** Marketing banner; only the Welcome email shows it. */
    showBanner?: boolean;
    /** Event emails turn the border off; their sections draw their own. */
    boxed?: boolean;
    brand?: EmailBrand;
    /** "You received this because …" line in the footer. */
    reason?: string;
    /** Footer link to the unsubscribe page; bulk emails only. */
    unsubscribeUrl?: string;
  }>(),
  {
    preview: '',
    showBanner: false,
    boxed: true,
    brand: () => ({ type: 'platform' }),
    reason: '',
    unsubscribeUrl: '',
  }
);

// EmailButton sits in the template's slot, so the brand reaches it from here.
provide(
  BUTTON_COLOR_KEY,
  (props.brand.type !== 'platform' && props.brand.brandColor) ||
    DEFAULT_BUTTON_COLOR
);

const BANNER_URL =
  'https://www.la-persona.com/images/emails/welcome-email-banner.jpg';
const HELP_URL = 'https://m.me/61571393589144';
const WEBSITE_URL = 'https://www.la-persona.com';

const footerText =
  'margin: 0 0 12px; font-size: 12px; line-height: 1.5; color: #121212';
const footerLink =
  // A border, not text-underline-offset, so the gap shows in every mail app.
  'font-size: 12px; line-height: 1.5; color: #121212; text-decoration: none; border-bottom: 1px solid #121212; padding-bottom: 1px';
// Bottom padding lifts the links 2px in the middle-aligned row: their
// underline and descenders sit low beside the all-caps wordmark.
const footerLinks =
  'margin: 0; padding-bottom: 4px; font-size: 12px; line-height: 1.5; color: #121212';
const wordmark =
  'margin: 0; font-size: 11px; line-height: 1.5; letter-spacing: 3px; color: #121212; text-align: right';
</script>

<template>
  <EHtml>
    <EHead>
      <!-- Stop mail apps from turning emails and phone numbers into blue links. -->
      <meta
        name="format-detection"
        content="telephone=no, email=no, address=no, date=no"
      />
      <EStyle>* { font-family: Arial, Helvetica, sans-serif; }</EStyle>
      <EStyle>
        a[x-apple-data-detectors] { color: inherit !important; text-decoration:
        none !important; font-size: inherit !important; font-weight: inherit
        !important; line-height: inherit !important; }
      </EStyle>
      <!-- Older templates style text inline; this evens out their lines too. -->
      <EStyle>p, h1, h2, h3, h4 { text-wrap: pretty; }</EStyle>
    </EHead>
    <EPreview v-if="preview">{{ preview }}</EPreview>
    <EBody
      style="background-color: #f0f0f0; color: #121212; margin: 0; padding: 0"
    >
      <EContainer
        style="
          max-width: 400px;
          margin: 0 auto;
          padding: 32px 0 24px;
          letter-spacing: 0.2px;
        "
      >
        <!-- 3px extra on top: the all-caps wordmark's unused descender space adds ~3px below. -->
        <EContainer
          v-if="brand.type === 'platform'"
          style="padding: 3px 0 32px; text-align: center"
        >
          <EText
            style="
              margin: 0;
              font-size: 15px;
              font-weight: 500;
              letter-spacing: 4px;
            "
          >
            LA&nbsp;<strong>PERSONA</strong>
          </EText>
        </EContainer>
        <EContainer
          v-else-if="brand.logoUrl"
          style="padding: 0 0 32px; text-align: center"
        >
          <!-- Circle like the app's logo avatars; Outlook desktop ignores the radius and shows a square. -->
          <EImg
            :src="brand.logoUrl"
            alt=""
            width="66"
            height="66"
            style="
              display: block;
              margin: 0 auto;
              width: 66px;
              height: 66px;
              border-radius: 50%;
              object-fit: cover;
            "
          />
        </EContainer>

        <EContainer
          :style="`background-color: #ffffff; ${boxed ? 'border: 1px solid #d9d9d9' : ''}`"
        >
          <EImg
            v-if="showBanner"
            :src="BANNER_URL"
            alt="LA PERSONA digital card preview"
            style="width: 100%"
          />
          <EContainer :style="`padding: ${boxed ? '32px' : '24px 16px'}`">
            <slot />
          </EContainer>
        </EContainer>

        <EContainer style="padding: 24px 24px 0">
          <EText v-if="reason" :style="footerText">{{ reason }}</EText>
          <ERow>
            <EColumn style="vertical-align: middle">
              <!-- In a sized paragraph so the cell's default line height doesn't push the links below the wordmark. -->
              <EText :style="footerLinks">
                <template v-if="unsubscribeUrl">
                  <a :href="unsubscribeUrl" target="_blank" :style="footerLink">
                    Unsubscribe
                  </a>
                  &nbsp;·&nbsp;
                </template>
                <a :href="HELP_URL" target="_blank" :style="footerLink">
                  Need help?
                </a>
              </EText>
            </EColumn>
            <EColumn style="vertical-align: middle">
              <EText :style="wordmark">
                <a
                  :href="WEBSITE_URL"
                  target="_blank"
                  style="color: #121212; text-decoration: none"
                >
                  LA&nbsp;<strong>PERSONA</strong>
                </a>
              </EText>
            </EColumn>
          </ERow>
        </EContainer>
      </EContainer>
    </EBody>
  </EHtml>
</template>

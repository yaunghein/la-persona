<script setup lang="ts">
import EmailButton from './components/EmailButton.vue';
import EmailLayout from './components/EmailLayout.vue';
import {
  bodyStyle,
  dividerStyle,
  sectionTitleStyle,
  textStyle,
} from './components/email-styles';

interface Props {
  name: string;
}

const props = defineProps<Props>();

const listStyle = `margin: 4px 0 0; padding: 0 0 0 21px; ${textStyle}`;
const linkStyle = 'color: #00041f; text-decoration: underline';
</script>

<template>
  <EmailLayout
    preview="Welcome to LA PERSONA — your Founders' Club invitation"
    show-banner
  >
    <EText :style="bodyStyle">Hi&nbsp;{{ props.name }},</EText>
    <EText :style="bodyStyle">
      Welcome to <strong>LA&nbsp;PERSONA</strong>.
    </EText>
    <EText :style="bodyStyle">
      I'm Min, one of the co-founders. Thank you for your interest in our
      Founders' Club&nbsp;invitation.
    </EText>

    <EText :style="sectionTitleStyle">
      At LA&nbsp;<strong>PERSONA</strong>
    </EText>
    <EText :style="`${bodyStyle}; margin-top: 4px`">
      We design premium, modern 3D digital cards that elevate how professionals
      present&nbsp;themselves.
    </EText>

    <EText :style="sectionTitleStyle">
      Our mission is&nbsp;<strong>simple</strong>
    </EText>
    <EText :style="`${bodyStyle}; margin-top: 4px`">
      To help elevate your&nbsp;presence.
    </EText>

    <EmailButton href="https://www.la-persona.com/minhtetmyet">
      Explore Sample Card
    </EmailButton>

    <EHr :style="dividerStyle" />

    <EText :style="sectionTitleStyle">
      What is <strong>Founders'&nbsp;Club</strong>?
    </EText>
    <EText :style="`${bodyStyle}; margin-top: 4px`">
      Founders' Club offer is not a regular membership. It's a limited early
      access circle created to reward our first supporters with lifetime
      recognition, exclusive benefits, and a premium digital identity experience
      that won't be available again after product&nbsp;launch.
    </EText>
    <ul :style="listStyle">
      <li>Limited to 20 members</li>
      <li>VIP care</li>
      <li>Fully&nbsp;personalized</li>
    </ul>
    <EText :style="bodyStyle">
      Download to see the exclusive benefits of Founders' Club.
      <a
        :style="linkStyle"
        download="founders-club-flyer"
        href="https://temporary.la-persona.com/pdfs/founders-club-flyer.pdf"
      >
        Download the&nbsp;Flyer
      </a>
    </EText>

    <EHr :style="dividerStyle" />

    <EText :style="sectionTitleStyle"><strong>Investment</strong></EText>
    <ul :style="listStyle">
      <li>Founders' Club Rate: <strong>MMK 120,000</strong></li>
      <li>Regular Rate: MMK&nbsp;180,000</li>
    </ul>
    <EText :style="`${bodyStyle}; margin-top: 4px`">
      Flexible payment: one-time or&nbsp;split.
    </EText>

    <EText :style="sectionTitleStyle">
      <strong>Hosting fee</strong> after 1&nbsp;year
    </EText>
    <ul :style="listStyle">
      <li>
        Founders' Club Rate: <strong>MMK 19,000</strong>/year
        <strong>(Lifelong)</strong>
      </li>
      <li>Regular Rate: MMK&nbsp;48,000/year</li>
    </ul>

    <EHr :style="dividerStyle" />

    <EText :style="sectionTitleStyle">
      Join in 3 simple&nbsp;<strong>steps</strong>
    </EText>
    <ol :style="listStyle">
      <li>
        <strong>Reach out to us.</strong> Start the conversation by sending us a
        message through any of the following&nbsp;channels:
        <a
          :style="linkStyle"
          href="https://www.facebook.com/share/1A3rzUmSoh/"
          target="_blank"
          >Facebook</a
        >,
        <a
          :style="linkStyle"
          href="https://www.linkedin.com/company/la-persona-mm/"
          target="_blank"
          >LinkedIn</a
        >
        or
        <a :style="linkStyle" href="mailto:minhtetmyet24@gmail.com">Email</a>.
      </li>
      <li>
        <strong>Confirm your order.</strong> We'll guide you through the details
        and finalize your&nbsp;confirmation.
      </li>
      <li>
        <strong>Schedule your design consultation.</strong> Book a dedicated
        session to craft your bespoke digital card with our&nbsp;team.
      </li>
    </ol>

    <EText :style="bodyStyle">
      Feel free to DM us to explore more or ask any&nbsp;questions.
    </EText>

    <EText :style="bodyStyle">
      Warmest Regards,<br />
      Min Htet Myet<br />
      Co-founder, <strong>LA&nbsp;PERSONA</strong>
    </EText>
  </EmailLayout>
</template>

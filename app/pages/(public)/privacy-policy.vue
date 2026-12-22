<script setup lang="ts">
definePageMeta({ layout: 'legal' });

usePageSeo({
  title: 'Privacy Policy & Terms - LA PERSONA',
  description:
    'How LA PERSONA collects, uses, stores and deletes your data, and the terms for using our digital business cards.',
});

type LegalSection = {
  id: string;
  title: string;
  body?: string[];
  bullets?: string[];
};

const lastUpdated = 'December 22, 2026';
const contactEmail = 'duodesignlab.mm@gmail.com';

const privacySections: LegalSection[] = [
  {
    id: 'information-we-collect',
    title: 'Information we collect',
    body: [
      'We collect only what we need to run your card, your communities and your\u00a0events.',
    ],
    bullets: [
      'Account details: your name, email address, and the sign-in provider you choose (email link, Google, GitHub or\u00a0LinkedIn).',
      'Card details: name, job title, company, phone number, email, website, social links and\u00a0photo.',
      'Community and event details: registrations, form answers, check-ins, opportunity applications and the files you\u00a0upload.',
      'Contacts: the details people share with you, and you with them, through contact\u00a0exchange.',
      'Payments: the plan, the amount and the receipt you upload when you pay for a\u00a0card.',
      'Usage and device data: card views and link clicks, and the IP address and browser of each signed-in\u00a0session.',
    ],
  },
  {
    id: 'how-we-use-it',
    title: 'How we use your information',
    bullets: [
      'Create, show and share your digital\u00a0card.',
      'Run contact exchange, event registration and community\u00a0features.',
      'Send emails about your account, your events and the communities you\u00a0join.',
      'Keep the platform secure, prevent abuse and limit request\u00a0rates.',
      'Understand usage and improve our\u00a0features.',
    ],
  },
  {
    id: 'communities-and-companies',
    title: 'Communities and companies',
    body: [
      'When you join a community or a company, its organizers and admins can see your card and the details you give that\u00a0organization.',
      'Organizers can export member lists. Each export, delete, role change and settings change is recorded in the audit log, which organizers can\u00a0read.',
      'LA PERSONA staff actions on an organization are recorded in the same audit log. Staff cannot sign in as a\u00a0user.',
    ],
  },
  {
    id: 'contact-exchange',
    title: 'Contact exchange',
    bullets: [
      'People receive only the information you choose to\u00a0share.',
      'We do not sell or rent contact\u00a0data.',
      'Each exchange is logged for your\u00a0reference.',
    ],
  },
  {
    id: 'search-engines',
    title: 'Public cards and search engines',
    body: [
      'Your card is public to anyone with its link or QR code. You can hide a card from search engines, and organizers can hide every card in their organization. Hidden cards tell search engines not to index\u00a0them.',
    ],
  },
  {
    id: 'where-we-store-it',
    title: 'Where we store your data',
    body: [
      'Our application, database, uploaded files and email service run in Singapore. Data moves between your device and our servers over an encrypted (HTTPS)\u00a0connection.',
    ],
  },
  {
    id: 'service-providers',
    title: 'Service providers',
    body: [
      'We do not sell your personal data. We share only the data each provider needs to do its job for\u00a0us:',
    ],
    bullets: [
      'Railway: hosts our application and\u00a0database.',
      'Amazon Web Services: stores uploaded files and sends our\u00a0emails.',
      'Google Analytics: measures how people use our\u00a0website.',
      'Google, GitHub and LinkedIn: sign you in, if you choose one of\u00a0them.',
    ],
  },
  {
    id: 'security',
    title: 'Security',
    body: [
      'No online service can guarantee 100% security, but we work to protect your data at every\u00a0step.',
    ],
    bullets: [
      'Encrypted connections (HTTPS) for every\u00a0request.',
      'Access by role: each member sees only what their role\u00a0allows.',
      'Rate limits on sign-in and public\u00a0forms.',
      'When an account is banned or deleted, all of its sessions end at\u00a0once.',
    ],
  },
  {
    id: 'deleting-your-data',
    title: 'Deleting your data',
    bullets: [
      'Delete your account yourself from your Account page. This removes your personal cards, your personal workspace, your community cards and your sign-in\u00a0sessions.',
      'Cards issued by a company stay with that company. Your access to them ends when your account is\u00a0deleted.',
      'Organizers can delete their community from its settings. This removes its members, cards, events, forms and uploaded\u00a0files.',
      'If you are the only organizer of a community, delete the community first, or ask us to add another\u00a0organizer.',
    ],
  },
  {
    id: 'your-rights',
    title: 'Your rights',
    bullets: [
      'See and correct your data: edit your card and account at any\u00a0time.',
      'Delete your data: use self-service deletion, or email\u00a0us.',
      'Stop emails: unsubscribe with the link in our emails or in your email\u00a0settings.',
      'Ask a question about your data: email us and we will\u00a0answer.',
    ],
  },
  {
    id: 'cookies',
    title: 'Cookies',
    body: [
      'We use a cookie to keep you signed in. Google Analytics also sets cookies to measure how people use our\u00a0website.',
    ],
  },
  {
    id: 'policy-updates',
    title: 'Updates to this policy',
    body: [
      'We may update this policy as the platform changes. We post every change on this page and update the date at the\u00a0top.',
    ],
  },
];

const termsSections: LegalSection[] = [
  {
    id: 'about',
    title: 'About LA PERSONA',
    body: [
      'LA PERSONA provides digital business cards and related tools that help professionals present, share and manage their contact information and links\u00a0online.',
      'By using LA PERSONA, you agree to these\u00a0Terms.',
    ],
  },
  {
    id: 'your-account',
    title: 'Your account',
    bullets: [
      'You are responsible for the accuracy of the information you\u00a0provide.',
      'You must keep your sign-in access\u00a0secure.',
      'You may not use LA PERSONA for unlawful, misleading or harmful\u00a0purposes.',
    ],
  },
  {
    id: 'your-content',
    title: 'Your content',
    body: [
      'You keep full ownership of all content you upload or link to (name, contact details, portfolio links, media and so\u00a0on).',
      'You give us permission to show your content on your digital card, share it when someone scans or opens your card, and store and process it to provide our\u00a0services.',
      'We do not claim ownership of your\u00a0content.',
    ],
  },
  {
    id: 'cards-and-availability',
    title: 'Digital cards and availability',
    bullets: [
      'Your digital card is hosted on our platform and opens from a link or QR\u00a0code.',
      'We aim for reliable availability but do not guarantee uninterrupted access at all\u00a0times.',
      'Features and designs may change as we improve the\u00a0platform.',
    ],
  },
  {
    id: 'payments',
    title: 'Payments and subscriptions',
    bullets: [
      'We show one-time and recurring fees (for example hosting or updates) before you\u00a0pay.',
      'Payments are non-refundable unless we state\u00a0otherwise.',
      'If you do not renew a paid service, we may limit or deactivate\u00a0it.',
    ],
  },
  {
    id: 'acceptable-use',
    title: 'Acceptable use',
    bullets: [
      'Do not upload illegal, abusive or misleading\u00a0content.',
      'Do not impersonate others or misrepresent your\u00a0identity.',
      'Do not attempt to disrupt or exploit the\u00a0platform.',
      'We may suspend or terminate accounts that break these\u00a0rules.',
    ],
  },
  {
    id: 'termination',
    title: 'Termination',
    body: [
      'You may stop using LA PERSONA and delete your account at any time from your Account\u00a0page.',
      'We may suspend or terminate access if these Terms are\u00a0broken.',
    ],
  },
  {
    id: 'liability',
    title: 'Limitation of liability',
    bullets: [
      'LA PERSONA is provided "as\u00a0is".',
      'We are not liable for lost business\u00a0opportunities.',
      'We are not liable for data loss caused by third\u00a0parties.',
      'We are not liable for indirect or consequential\u00a0damages.',
    ],
  },
  {
    id: 'terms-updates',
    title: 'Changes to these terms',
    body: [
      'We may update these Terms from time to time. If you continue to use LA PERSONA, you accept the updated\u00a0version.',
    ],
  },
];

const documents = [
  {
    value: 'privacy',
    label: 'Privacy Policy',
    sections: privacySections,
    contactLabel: 'Questions about your data?',
  },
  {
    value: 'terms',
    label: 'Terms of Service',
    sections: termsSections,
    contactLabel: 'Questions about these Terms?',
  },
];

// The hash keeps the open document in shareable links (/privacy-policy#terms).
const route = useRoute();
const router = useRouter();
const activeDocument = computed({
  get: () => {
    const hash = route.hash.slice(1);
    return hash === 'terms' ||
      termsSections.some((section) => section.id === hash)
      ? 'terms'
      : 'privacy';
  },
  set: (value: string | number) =>
    router.replace({ hash: value === 'terms' ? '#terms' : '' }),
});
</script>

<template>
  <MarketingLegalHero
    eyebrow="Legal"
    title="Privacy Policy &amp;&nbsp;Terms"
    lead="How LA PERSONA handles your data, and the rules for using our&nbsp;platform."
    :last-updated="lastUpdated"
  />

  <UTabs
    v-model="activeDocument"
    :items="documents"
    :unmount-on-hide="false"
    color="neutral"
    variant="pill"
    size="lg"
    class="mt-12 gap-8 sm:mt-16"
    :ui="{
      root: 'items-start',
      list: 'bg-surface w-fit max-w-full rounded-lg p-1 overflow-x-auto',
      indicator: 'bg-raised',
      trigger:
        'data-[state=active]:text-ink data-[state=inactive]:text-subtle rounded-sm px-4 py-2.5 grow-0',
      content: 'w-full',
    }"
  >
    <template #content="{ item }">
      <MarketingLegalDocument
        :title="item.label"
        :sections="item.sections"
        :contact-label="item.contactLabel"
        :contact-email="contactEmail"
      />
    </template>
  </UTabs>
</template>

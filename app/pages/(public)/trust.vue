<script setup lang="ts">
definePageMeta({ layout: 'legal' });

usePageSeo({
  title: 'Trust & Security - LA PERSONA',
  description:
    'How LA PERSONA protects your data: where it is stored, who can see it, staff access, the audit log and self-service deletion.',
});

const lastUpdated = 'December 22, 2026';
const contactEmail = 'duodesignlab.mm@gmail.com';

const sections = [
  {
    id: 'data-we-hold',
    title: 'The data we hold',
    body: [
      'LA PERSONA is a networking platform. Most of our data is business card information that people choose to share: name, job title, company, contact details and\u00a0links.',
      'Communities also collect event registrations, form answers and opportunity applications from the people who send\u00a0them.',
    ],
  },
  {
    id: 'where-data-lives',
    title: 'Where your data lives',
    bullets: [
      'Application and database: Railway, in\u00a0Singapore.',
      'Uploaded files and email: Amazon Web Services, in Singapore\u00a0(ap-southeast-1).',
    ],
  },
  {
    id: 'encryption',
    title: 'Encryption',
    bullets: [
      'All traffic between your device and our servers uses\u00a0HTTPS.',
      'Uploaded files are encrypted at rest with\u00a0AES-256.',
    ],
  },
  {
    id: 'who-can-see-what',
    title: 'Who can see what',
    bullets: [
      'Each organization gives its people a role: organizer, member, participant or volunteer. Our server checks the role on every\u00a0request.',
      'People outside an organization cannot see its\u00a0data.',
      'A members-only card opens only for people who are signed\u00a0in.',
      'Form uploads, payment receipts and opportunity applications are private. They open only through a link that expires after a few minutes, and only for people who are allowed to see\u00a0them.',
    ],
  },
  {
    id: 'staff-access',
    title: 'Staff access',
    bullets: [
      'LA PERSONA staff cannot sign in as a user. The platform has no impersonation\u00a0feature.',
      'When staff change an organization, the change is recorded in that organization’s audit\u00a0log.',
    ],
  },
  {
    id: 'audit-log',
    title: 'Audit log',
    body: [
      'Each organization has an audit log that its organizers can read. It records exports, deletes, role changes, settings changes and staff\u00a0actions.',
    ],
  },
  {
    id: 'deletion',
    title: 'Deletion',
    bullets: [
      'Anyone can delete their account from the Account page, without asking\u00a0us.',
      'Organizers can delete their community from its settings. This also deletes its uploaded files from\u00a0storage.',
      'When an account is deleted or banned, all of its sessions end at\u00a0once.',
    ],
  },
  {
    id: 'search-engines',
    title: 'Search engines',
    body: [
      'Any card, or every card in an organization, can be hidden from search engines. Hidden cards tell search engines not to index\u00a0them.',
    ],
  },
  {
    id: 'sign-in-protection',
    title: 'Sign-in and platform protection',
    bullets: [
      'You sign in with an email link, Google, GitHub or LinkedIn. We do not store\u00a0passwords.',
      'Sign-in and public forms have rate\u00a0limits.',
      'Changes sent from other websites are\u00a0rejected.',
      'Uploads accept only JPG, PNG and WebP images, and our server names each\u00a0file.',
    ],
  },
  {
    id: 'email-security',
    title: 'Email security',
    body: [
      'Our emails are signed with DKIM and checked with SPF. Our DMARC policy tells mail providers to quarantine email that pretends to come from\u00a0us.',
    ],
  },
  {
    id: 'report-an-issue',
    title: 'Report a security issue',
    body: [
      'If you find a security problem, email us with the details. Please do not access or change other people’s data while you\u00a0test.',
    ],
  },
];
</script>

<template>
  <MarketingLegalHero
    eyebrow="Trust"
    title="Trust &amp;&nbsp;Security"
    lead="How we store, protect and delete the data on LA&nbsp;PERSONA."
    :last-updated="lastUpdated"
  />

  <div class="mt-12 sm:mt-16">
    <MarketingLegalDocument
      title="Security controls"
      :sections="sections"
      contact-label="Questions about security?"
      :contact-email="contactEmail"
    />
  </div>
</template>

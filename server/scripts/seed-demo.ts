import { eq } from 'drizzle-orm';
import { nanoid } from 'nanoid';
import { env } from '../../env';
import { db } from '../db';
import {
  analytics,
  attendeeLabel,
  auditEvent,
  card,
  cardAssignment,
  cardSubscription,
  communitySetting,
  companySetting,
  contactExchange,
  contactLabel,
  contactLabelAssignment,
  department,
  event,
  eventRegistration,
  form,
  formSource,
  formSubmission,
  formView,
  invitation,
  member,
  opportunity,
  opportunityApplication,
  opportunityView,
  organization,
  registrationLabel,
  subscriptionPayment,
  subscriptionPaymentItem,
  user,
} from '../db/schema';
import type { FormAnswers, FormField } from '../../shared/contracts/form';

// "Your Community" and "Your Company": the shared demo workspaces, with a
// little data in every feature. Re-running skips a workspace that exists, so
// changes made during demos stay. Demo people get +aliases of the admin's
// address named for their role (+member, +volunteer, …), so any email the app
// sends lands in the admin's inbox.
//
// Images are object keys the script expects in the bucket (copy them first):
//   uploads/{wallpaper,back}-{your-community,your-company}.webp  (Founder design)
//   uploads/demo/{community-logo,community-cover,company-logo,company-cover,
//                 event-1,event-2,event-3,form-cover}.{jpg,png}
//
//   railway run -e staging -s la-persona -- sh -c \
//     'DATABASE_URL=$DATABASE_PUBLIC_URL bun run db:seed-demo -- --admin=<email>'

const COMMUNITY_SLUG = 'your-community';
const COMPANY_SLUG = 'your-company';
const FOUNDER_SPLINE =
  'https://prod.spline.design/6cleevEOZ7wfurwy/scene.splinecode';
const DAY = 24 * 60 * 60 * 1000;

const adminEmail = process.argv
  .find((arg) => arg.startsWith('--admin='))
  ?.slice('--admin='.length)
  .toLowerCase();

/** `name+tag@domain` from the admin's address, ignoring any tag it already has. */
function alias(tag: string) {
  const [local = '', domain = ''] = adminEmail!.split('@');
  return `${local.split('+')[0]}+${tag}@${domain}`;
}

/** `days` from now (negative is past) at a Yangon wall-clock hour. */
function at(days: number, yangonHour = 10, minute = 0) {
  const date = new Date(Date.now() + days * DAY);
  date.setUTCHours(yangonHour - 6, minute - 30, 0, 0);
  return date;
}

function slugFor(firstName: string, lastName: string) {
  const name = `${firstName}-${lastName}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-');
  return `${name}-${nanoid(6)
    .toLowerCase()
    .replace(/[^a-z0-9]/g, 'x')}`;
}

const field = (
  type: FormField['type'],
  label: string,
  extra: Partial<FormField> = {}
): FormField => ({
  id: nanoid(10),
  type,
  label,
  required: false,
  helpText: '',
  placeholder: '',
  ...extra,
});

const options = (...labels: string[]) =>
  labels.map((label) => ({ id: nanoid(10), label }));

async function person(email: string, name: string) {
  const [found] = await db
    .select()
    .from(user)
    .where(eq(user.email, email))
    .limit(1);
  if (found) return found;
  const now = new Date();
  const [created] = await db
    .insert(user)
    .values({
      id: nanoid(),
      name,
      email,
      emailVerified: true,
      role: 'user',
      createdAt: now,
      updatedAt: now,
    })
    .returning();
  if (!created) throw new Error(`Could not create ${email}`);
  return created;
}

async function slugTaken(slug: string) {
  const [row] = await db
    .select({ id: organization.id })
    .from(organization)
    .where(eq(organization.slug, slug))
    .limit(1);
  return !!row;
}

type Person = {
  firstName: string;
  lastName: string;
  position: string;
  company: string;
  phone: string;
};

const socials = (handle: string) => [
  { label: 'LinkedIn', value: `https://www.linkedin.com/in/${handle}` },
  { label: 'Website', value: 'https://example.com' },
];

async function seedCommunity(admin: typeof user.$inferSelect) {
  const orgId = nanoid();
  const design = {
    splineUrl: FOUNDER_SPLINE,
    wallpaperUrl: `uploads/wallpaper-${COMMUNITY_SLUG}.webp`,
    cardBackUrl: `uploads/back-${COMMUNITY_SLUG}.webp`,
  };

  await db.insert(organization).values({
    id: orgId,
    name: 'Your Community',
    slug: COMMUNITY_SLUG,
    type: 'community',
    logo: 'uploads/demo/community-logo.jpg',
    createdAt: at(-90),
  });

  const people: (Person & {
    email: string;
    role: 'admin' | 'member' | 'volunteer' | 'participant';
  })[] = [
    {
      email: admin.email,
      role: 'admin',
      firstName: 'Yan',
      lastName: 'Aung Hein',
      position: 'Community Lead',
      company: 'Your Community',
      phone: '09 7700 11001',
    },
    {
      email: alias('member'),
      role: 'member',
      firstName: 'Thiri',
      lastName: 'Aung',
      position: 'Product Designer',
      company: 'Golden Lotus Studio',
      phone: '09 7700 11002',
    },
    {
      email: alias('member2'),
      role: 'member',
      firstName: 'Htet Aung',
      lastName: 'Lin',
      position: 'Software Engineer',
      company: 'Ayeyar Tech',
      phone: '09 7700 11003',
    },
    {
      email: alias('volunteer'),
      role: 'volunteer',
      firstName: 'Khin',
      lastName: 'Sandar',
      position: 'Events Coordinator',
      company: 'Freelance',
      phone: '09 7700 11004',
    },
    {
      email: alias('participant'),
      role: 'participant',
      firstName: 'Zaw Min',
      lastName: 'Oo',
      position: 'Marketing Lead',
      company: 'Inya Media',
      phone: '09 7700 11005',
    },
    {
      email: alias('participant2'),
      role: 'participant',
      firstName: 'May Thu',
      lastName: 'Kyaw',
      position: 'Student',
      company: 'Yangon Technological University',
      phone: '09 7700 11006',
    },
  ];

  const seats: ((typeof people)[number] & {
    user: typeof user.$inferSelect;
    memberId: string;
    cardId: string;
  })[] = [];
  for (const [index, item] of people.entries()) {
    const account =
      item.email === admin.email
        ? admin
        : await person(item.email, `${item.firstName} ${item.lastName}`);
    const memberId = nanoid();
    const cardId = nanoid();
    seats.push({ ...item, user: account, memberId, cardId });
    await db.insert(member).values({
      id: memberId,
      organizationId: orgId,
      userId: account.id,
      role: item.role,
      createdAt: at(-80 + index * 10),
    });
    await db.insert(card).values({
      id: cardId,
      organizationId: orgId,
      userId: account.id,
      firstName: item.firstName,
      lastName: item.lastName,
      slug: slugFor(item.firstName, item.lastName),
      position: item.position,
      company: item.company,
      phone: item.phone,
      phoneCountryCode: 'MM',
      email: account.email,
      socials: socials(`${item.firstName}-${item.lastName}`.toLowerCase()),
      ...design,
      createdAt: at(-80 + index * 10),
    });
  }
  const [you, thiri, htet, khin, zaw, maythu] = seats;
  if (!you || !thiri || !htet || !khin || !zaw || !maythu) {
    throw new Error('Missing community seats.');
  }

  await db.insert(communitySetting).values({
    organizationId: orgId,
    ...design,
    coverUrl: 'uploads/demo/community-cover.jpg',
    description:
      '<p>A friendly community in Yangon for people who build, design and grow products. We meet every month to share work, learn from each other and make new connections.</p>',
    guidelines:
      '<ul><li><p>Be kind and respectful.</p></li><li><p>Share what you know.</p></li><li><p>Ask before you post someone’s photo.</p></li></ul>',
    whyJoin:
      '<p>Monthly meetups, workshops with people who do the work, and first access to jobs from our partners.</p>',
    foundedYear: 2024,
    organizerMemberId: you.memberId,
  });

  await db.insert(invitation).values({
    id: nanoid(),
    organizationId: orgId,
    email: alias('invited'),
    role: 'member',
    status: 'pending',
    expiresAt: at(14),
    inviterId: admin.id,
    createdAt: at(-1),
  });

  // ── Events ────────────────────────────────────────────────────────────────

  const heardFrom = field('radio', 'How did you hear about this event?', {
    required: true,
    options: options('A friend', 'Social media', 'Email', 'Other'),
  });
  const role = field('dropdown', 'What do you do?', {
    options: options('Design', 'Engineering', 'Marketing', 'Student', 'Other'),
  });
  const eventFields = [heardFrom, role];
  const answers = (heard: number, job: number): FormAnswers => ({
    [heardFrom.id]: heardFrom.options![heard]!.id,
    [role.id]: role.options![job]!.id,
  });

  const base = {
    organizationId: orgId,
    userId: admin.id,
    timeZone: 'Asia/Yangon',
    fields: eventFields,
  };
  const inPerson = {
    format: 'in_person' as const,
    location: 'Pansodan Hall, 2nd Floor, Pansodan Road, Kyauktada, Yangon',
    mapUrl: 'https://maps.google.com/?q=Pansodan+Road+Yangon',
  };
  const online = {
    format: 'online' as const,
    meetingUrl: 'https://meet.google.com/new',
  };

  const events = {
    meetup: nanoid(),
    review: nanoid(),
    fireside: nanoid(),
    workshop: nanoid(),
    pastMeetup: nanoid(),
    pastTalk: nanoid(),
  };
  await db.insert(event).values([
    {
      ...base,
      ...inPerson,
      id: events.meetup,
      title: 'Monthly Meetup',
      description:
        '<p>Our monthly get-together. Short talks, snacks and time to meet new people.</p>',
      startsAt: at(7, 18, 30),
      endsAt: at(7, 21),
      capacity: 50,
      coverUrl: 'uploads/demo/event-1.jpg',
      photoUrls: ['uploads/demo/event-2.jpg'],
    },
    {
      ...base,
      ...inPerson,
      id: events.review,
      title: 'Portfolio Review Night',
      description:
        '<p>Bring your work and get honest feedback from senior designers. Seats are limited, so we review each request.</p>',
      startsAt: at(14, 18),
      endsAt: at(14, 20),
      capacity: 20,
      approvalMode: 'manual',
      coverUrl: 'uploads/demo/event-2.jpg',
    },
    {
      ...base,
      ...inPerson,
      id: events.fireside,
      title: 'Founder Fireside Chat',
      description:
        '<p>An open conversation with a local founder. A small room, so it fills up fast.</p>',
      startsAt: at(10, 17),
      endsAt: at(10, 19),
      capacity: 2,
      waitlistEnabled: true,
      coverUrl: 'uploads/demo/event-3.jpg',
    },
    {
      ...base,
      ...online,
      id: events.workshop,
      title: 'Online Workshop: Build Your Portfolio',
      description:
        '<p>A hands-on online session. Your personal join link arrives by email.</p>',
      startsAt: at(3, 19),
      endsAt: at(3, 20, 30),
      capacity: null,
      coverUrl: 'uploads/demo/event-3.jpg',
    },
    {
      ...base,
      ...inPerson,
      id: events.pastMeetup,
      title: 'Networking Night',
      description: '<p>An evening to meet the community and swap cards.</p>',
      startsAt: at(-20, 18),
      endsAt: at(-20, 21),
      capacity: 40,
      coverUrl: 'uploads/demo/event-1.jpg',
      reminderEmailSentAt: at(-21, 9),
    },
    {
      ...base,
      ...online,
      id: events.pastTalk,
      title: 'Online Talk: Growing a Community',
      description:
        '<p>A talk about growing and keeping an active community.</p>',
      startsAt: at(-10, 19),
      endsAt: at(-10, 20),
      capacity: null,
      recordingUrl: 'https://www.youtube.com/',
      recordingVisibility: 'registered',
      coverUrl: 'uploads/demo/event-2.jpg',
      dayReminderSentAt: at(-11, 19),
      startReminderSentAt: at(-10, 18, 45),
    },
  ]);

  const registration = (
    eventId: string,
    who: (typeof seats)[number],
    status: typeof eventRegistration.$inferInsert.status,
    registeredDaysAgo: number,
    extra: Partial<typeof eventRegistration.$inferInsert> = {}
  ) => ({
    id: nanoid(),
    eventId,
    userId: who.user.id,
    source: 'online' as const,
    status,
    answers: answers(registeredDaysAgo % 4, registeredDaysAgo % 5),
    registeredAt: at(-registeredDaysAgo),
    ...extra,
  });

  const speakerOnMeetup = registration(events.meetup, thiri, 'registered', 3);
  const speakerAtPast = registration(
    events.pastMeetup,
    thiri,
    'checked_in',
    25,
    {
      checkedInAt: at(-20, 18, 40),
    }
  );
  await db.insert(eventRegistration).values([
    speakerOnMeetup,
    registration(events.meetup, htet, 'registered', 2),
    registration(events.meetup, zaw, 'registered', 1),
    registration(events.review, thiri, 'registered', 4),
    registration(events.review, maythu, 'pending', 2),
    registration(events.review, zaw, 'declined', 3, {
      declineReason:
        'This session is for people with a portfolio ready. We’d love to see you at the next one.',
    }),
    registration(events.fireside, thiri, 'registered', 5),
    registration(events.fireside, htet, 'registered', 4),
    registration(events.fireside, zaw, 'waitlisted', 3),
    registration(events.fireside, maythu, 'waitlisted', 2),
    registration(events.workshop, thiri, 'registered', 2),
    registration(events.workshop, maythu, 'registered', 1),
    speakerAtPast,
    registration(events.pastMeetup, htet, 'checked_in', 24, {
      checkedInAt: at(-20, 18, 45),
    }),
    registration(events.pastMeetup, khin, 'checked_in', 23, {
      checkedInAt: at(-20, 18, 35),
    }),
    registration(events.pastMeetup, zaw, 'registered', 22),
    {
      id: nanoid(),
      eventId: events.pastMeetup,
      guestName: 'Naing Lin',
      guestPhone: '09 7700 22001',
      guestPhoneCountryCode: 'MM',
      guestPosition: 'Shop Owner',
      guestCompany: 'Self-employed',
      createdByUserId: khin.user.id,
      source: 'walk_in' as const,
      status: 'checked_in' as const,
      registeredAt: at(-20, 19),
      checkedInAt: at(-20, 19),
    },
    registration(events.pastTalk, thiri, 'checked_in', 12, {
      checkedInAt: at(-10, 19, 2),
    }),
    registration(events.pastTalk, htet, 'registered', 11),
  ]);

  const [speaker] = await db
    .insert(attendeeLabel)
    .values([
      {
        organizationId: orgId,
        name: 'Speaker',
        color: '#c8a97e',
        carriesOver: true,
      },
      { organizationId: orgId, name: 'First time', color: '#6fae8a' },
    ])
    .returning();
  await db.insert(registrationLabel).values([
    { registrationId: speakerOnMeetup.id, labelId: speaker!.id },
    { registrationId: speakerAtPast.id, labelId: speaker!.id },
  ]);

  // ── Contacts and insights ─────────────────────────────────────────────────

  const contacts = await db
    .insert(contactExchange)
    .values([
      {
        name: 'Ei Mon Kyaw',
        phone: '09 7700 33001',
        phoneCountryCode: 'MM',
        email: alias('contact'),
        company: 'Shwe Pyi Trading',
        position: 'Head of Growth',
        cardId: you.cardId,
        source: 'public_form',
        eventId: events.pastMeetup,
        createdAt: at(-20, 19, 15),
      },
      {
        name: 'Thiri Aung',
        phone: thiri.phone,
        phoneCountryCode: 'MM',
        email: thiri.user.email,
        company: thiri.company,
        position: thiri.position,
        cardId: you.cardId,
        source: 'seamless_exchange',
        laPersonaUserId: thiri.user.id,
        laPersonaCardId: thiri.cardId,
        eventId: events.pastMeetup,
        createdAt: at(-20, 19, 30),
      },
      {
        name: 'Nandar Hlaing',
        phone: '09 7700 33002',
        phoneCountryCode: 'MM',
        email: alias('invited'),
        company: 'Ayeyar Ventures',
        position: 'Investor',
        cardId: you.cardId,
        source: 'manual',
        note: 'Wants to sponsor the next meetup.',
        createdAt: at(-6),
      },
      {
        name: 'Nilar Win',
        phone: '09 7700 33003',
        phoneCountryCode: 'MM',
        company: 'Golden Print House',
        position: 'Owner',
        cardId: thiri.cardId,
        source: 'public_form',
        createdAt: at(-4),
      },
    ])
    .returning({ id: contactExchange.id });

  const [partner, followUp] = await db
    .insert(contactLabel)
    .values([
      { userId: admin.id, name: 'Partner', color: '#6f8fd8' },
      { userId: admin.id, name: 'Follow up', color: '#e07a5f' },
    ])
    .onConflictDoNothing()
    .returning();
  if (partner && followUp) {
    await db.insert(contactLabelAssignment).values([
      { contactId: contacts[0]!.id, labelId: followUp.id },
      { contactId: contacts[2]!.id, labelId: partner.id },
    ]);
  }

  await db.insert(analytics).values(
    seats.flatMap((seat, index) =>
      Array.from({ length: 14 - index * 2 }, (_, view) => ({
        type: (
          ['view', 'view', 'link_click', 'social_click', 'save_action'] as const
        )[view % 5],
        organizationId: orgId,
        cardId: seat.cardId,
        metadata:
          view % 5 === 2
            ? { label: 'Website' }
            : view % 5 === 3
              ? { platform: 'LinkedIn' }
              : view % 5 === 4
                ? { action: 'save_contact' }
                : null,
        createdAt: at(-view * 2, 11 + (view % 8)),
      }))
    )
  );

  // ── Form ──────────────────────────────────────────────────────────────────

  const name = field('input', 'Full name', {
    inputType: 'text',
    required: true,
  });
  const email = field('input', 'Email', { inputType: 'email', required: true });
  const interest = field('radio', 'What brings you here?', {
    required: true,
    options: options('Looking for a job', 'Hiring', 'Learning', 'Networking'),
  });
  const topics = field('checkboxes', 'Which topics interest you?', {
    options: options('Design', 'Engineering', 'Marketing', 'Startups'),
  });
  const rating = field('radio_grid', 'Rate our booth', {
    rows: options('Friendly staff', 'Useful information'),
    options: options('Poor', 'Okay', 'Great'),
  });
  const formId = nanoid();
  await db.insert(form).values({
    id: formId,
    organizationId: orgId,
    title: 'Booth Sign-up',
    description:
      '<p>Leave your details and we’ll keep you posted about events and jobs.</p>',
    imageKey: 'uploads/demo/form-cover.jpg',
    fields: [name, email, interest, topics, rating],
    isOpen: true,
    notifyUserIds: [admin.id],
    successButtonLabel: 'Join Our Community',
    successButtonUrl: `${env.BASE_URL}/community/${COMMUNITY_SLUG}`,
    createdByUserId: admin.id,
    createdAt: at(-30),
  });
  const [mainBooth, entrance] = await db
    .insert(formSource)
    .values([
      { formId, name: 'Main Booth' },
      { formId, name: 'Entrance' },
    ])
    .returning();
  const visitors = [
    'Su Myat Noe',
    'Nay Lin Aung',
    'Hnin Wai Phyo',
    'Phyo Thet Paing',
    'Yoon Nadi',
    'Min Thant Zin',
  ];
  await db.insert(formSubmission).values(
    visitors.map((visitor, index) => ({
      formId,
      sourceId: (index % 3 === 0 ? entrance : mainBooth)!.id,
      submittedAt: at(-20 + index, 18 + (index % 3)),
      answers: {
        [name.id]: visitor,
        [email.id]: alias(`form-visitor${index + 1}`),
        [interest.id]: interest.options![index % 4]!.id,
        [topics.id]: [topics.options![index % 4]!.id, topics.options![3]!.id],
        [rating.id]: {
          [rating.rows![0]!.id]: rating.options![2 - (index % 2)]!.id,
          [rating.rows![1]!.id]: rating.options![index % 3]!.id,
        },
      },
    }))
  );
  await db.insert(formView).values(
    Array.from({ length: 18 }, (_, index) => ({
      formId,
      sourceId: (index % 3 === 0 ? entrance : mainBooth)!.id,
      viewedAt: at(-20 + (index % 6), 18),
    }))
  );

  // ── Opportunities ─────────────────────────────────────────────────────────

  const portfolio = field('input', 'Portfolio link', {
    inputType: 'text',
    required: true,
    placeholder: 'https://…',
  });
  const experience = field('radio', 'Years of experience', {
    required: true,
    options: options('Less than 1', '1–2 years', '3–5 years', 'More than 5'),
  });
  const story = field('textarea', 'Tell us about a project you’re proud of');
  const designer = nanoid();
  const intern = nanoid();
  await db.insert(opportunity).values([
    {
      id: designer,
      organizationId: orgId,
      postedByUserId: admin.id,
      createdByUserId: admin.id,
      title: 'Junior Product Designer',
      companyName: 'Your Company',
      type: 'full_time',
      experienceLevel: 'junior',
      workMode: 'hybrid',
      location: 'Yangon, Kamayut',
      compensation: 'MMK 1,200,000 – 1,800,000 per month',
      openings: 2,
      fields: [portfolio, experience, story],
      closesAt: at(22, 0),
      description:
        '<p><strong>About the role</strong></p><p>Design simple, useful screens with a small product team.</p><p><strong>What you’ll do</strong></p><ul><li><p>Turn ideas into flows and screens</p></li><li><p>Test designs with real users</p></li></ul>',
      createdAt: at(-12),
    },
    {
      id: intern,
      organizationId: orgId,
      postedByUserId: admin.id,
      createdByUserId: admin.id,
      title: 'Marketing Intern',
      companyName: 'Inya Media',
      type: 'internship',
      experienceLevel: 'entry',
      workMode: 'on_site',
      location: 'Yangon, Bahan',
      fields: [story],
      isOpen: false,
      closeNote: 'We found our intern. Thank you to everyone who applied!',
      description: '<p>Help plan campaigns and events for a growing brand.</p>',
      createdAt: at(-40),
    },
  ]);
  const apply = (
    opportunityId: string,
    who: (typeof seats)[number],
    status: typeof opportunityApplication.$inferInsert.status,
    daysAgo: number,
    extra: Partial<typeof opportunityApplication.$inferInsert> = {}
  ) => ({
    opportunityId,
    userId: who.user.id,
    cardId: who.cardId,
    status,
    submittedAt: at(-daysAgo),
    statusChangedAt: status === 'applied' ? null : at(-daysAgo + 1),
    statusChangedByUserId: status === 'applied' ? null : admin.id,
    answers: {
      [portfolio.id]: `https://example.com/${who.firstName.replace(/ /g, '').toLowerCase()}`,
      [experience.id]: experience.options![daysAgo % 4]!.id,
      [story.id]:
        'A booking app for clinics in Mandalay that cut wait times in half.',
    },
    ...extra,
  });
  await db.insert(opportunityApplication).values([
    apply(designer, thiri, 'shortlisted', 9),
    apply(designer, htet, 'interview', 8, {
      interviewFormat: 'online',
      interviewAt: at(4, 15),
      interviewMeetingUrl: 'https://meet.google.com/new',
      interviewContactUserId: admin.id,
    }),
    apply(designer, zaw, 'applied', 2),
    apply(designer, maythu, 'not_selected', 7, {
      statusNote: 'We need a bit more experience for this role.',
    }),
    {
      ...apply(intern, maythu, 'selected', 35),
      answers: {
        [story.id]:
          'I ran the Facebook page for my university’s Thingyan festival.',
      },
    },
  ]);
  await db.insert(opportunityView).values(
    Array.from({ length: 24 }, (_, index) => ({
      opportunityId: index % 3 === 0 ? intern : designer,
      viewedAt: at(-(index % 12), 12),
    }))
  );

  // ── Audit log ─────────────────────────────────────────────────────────────

  await db.insert(auditEvent).values([
    {
      organizationId: orgId,
      actorUserId: admin.id,
      actorEmail: admin.email,
      action: 'settings.updated',
      createdAt: at(-30),
    },
    {
      organizationId: orgId,
      actorUserId: admin.id,
      actorEmail: admin.email,
      action: 'invitation.sent',
      targetType: 'invitation',
      targetLabel: alias('invited'),
      createdAt: at(-1),
    },
    {
      organizationId: orgId,
      actorUserId: admin.id,
      actorEmail: admin.email,
      action: 'members.exported',
      metadata: { rows: seats.length },
      createdAt: at(-1, 15),
    },
  ]);

  console.log(`Your Community → /platform/${COMMUNITY_SLUG}`);
}

async function seedCompany(admin: typeof user.$inferSelect) {
  const orgId = nanoid();
  const design = {
    splineUrl: FOUNDER_SPLINE,
    wallpaperUrl: `uploads/wallpaper-${COMPANY_SLUG}.webp`,
    cardBackUrl: `uploads/back-${COMPANY_SLUG}.webp`,
  };
  const website = 'https://example.com';

  await db.insert(organization).values({
    id: orgId,
    name: 'Your Company',
    slug: COMPANY_SLUG,
    type: 'company',
    logo: 'uploads/demo/company-logo.png',
    createdAt: at(-60),
  });
  await db.insert(companySetting).values({
    organizationId: orgId,
    website,
    coverUrl: 'uploads/demo/company-cover.jpg',
    ...design,
  });

  const [sales, designTeam, engineering] = await db
    .insert(department)
    .values([
      { organizationId: orgId, name: 'Sales' },
      { organizationId: orgId, name: 'Design' },
      { organizationId: orgId, name: 'Engineering' },
    ])
    .returning();

  const waiyan = await person(alias('company-member'), 'Wai Yan Htun');
  const eithandar = await person(alias('company-member2'), 'Ei Thandar Win');
  await db.insert(member).values([
    {
      id: nanoid(),
      organizationId: orgId,
      userId: admin.id,
      role: 'admin',
      createdAt: at(-60),
    },
    {
      id: nanoid(),
      organizationId: orgId,
      userId: waiyan.id,
      role: 'member',
      createdAt: at(-20),
    },
    {
      id: nanoid(),
      organizationId: orgId,
      userId: eithandar.id,
      role: 'member',
      createdAt: at(-45),
    },
  ]);

  const shared = {
    organizationId: orgId,
    company: 'Your Company',
    website,
    phoneCountryCode: 'MM',
    ...design,
  };
  const cards = {
    admin: nanoid(),
    waiyan: nanoid(),
    eithandar: nanoid(),
    vacant: nanoid(),
    pending: nanoid(),
  };
  await db.insert(card).values([
    {
      ...shared,
      id: cards.admin,
      firstName: 'Yan',
      lastName: 'Aung Hein',
      slug: slugFor('yan', 'aung-hein'),
      position: 'Managing Director',
      phone: '09 7700 44001',
      email: admin.email,
      departmentId: sales!.id,
      userId: admin.id,
      socials: socials('yan-aung-hein'),
    },
    {
      ...shared,
      id: cards.waiyan,
      firstName: 'Wai Yan',
      lastName: 'Htun',
      slug: slugFor('wai-yan', 'htun'),
      position: 'Design Lead',
      phone: '09 7700 44002',
      email: waiyan.email,
      departmentId: designTeam!.id,
      userId: waiyan.id,
      socials: socials('wai-yan-htun'),
    },
    {
      ...shared,
      id: cards.eithandar,
      firstName: 'Ei Thandar',
      lastName: 'Win',
      slug: slugFor('ei-thandar', 'win'),
      position: 'Software Engineer',
      phone: '09 7700 44003',
      email: eithandar.email,
      departmentId: engineering!.id,
      userId: eithandar.id,
      socials: socials('ei-thandar-win'),
    },
    {
      ...shared,
      id: cards.vacant,
      firstName: 'Open',
      lastName: 'Seat',
      slug: slugFor('open', 'seat'),
      position: 'Account Manager',
      departmentId: sales!.id,
    },
    {
      ...shared,
      id: cards.pending,
      firstName: 'Aye Chan',
      lastName: 'Moe',
      slug: slugFor('aye-chan', 'moe'),
      position: 'Sales Associate',
      email: alias('company-invited'),
      departmentId: sales!.id,
    },
  ]);

  const assignments = {
    admin: nanoid(),
    former: nanoid(),
    waiyan: nanoid(),
    eithandar: nanoid(),
  };
  await db.insert(cardAssignment).values([
    {
      id: assignments.admin,
      cardId: cards.admin,
      userId: admin.id,
      holderName: 'Yan Aung Hein',
      holderEmail: admin.email,
      startedAt: at(-60),
    },
    {
      id: assignments.former,
      cardId: cards.waiyan,
      holderName: 'Aung Ko Ko',
      holderEmail: alias('company-former-member'),
      startedAt: at(-60),
      endedAt: at(-20),
      endedByUserId: admin.id,
    },
    {
      id: assignments.waiyan,
      cardId: cards.waiyan,
      userId: waiyan.id,
      holderName: 'Wai Yan Htun',
      holderEmail: waiyan.email,
      startedAt: at(-20),
    },
    {
      id: assignments.eithandar,
      cardId: cards.eithandar,
      userId: eithandar.id,
      holderName: 'Ei Thandar Win',
      holderEmail: eithandar.email,
      startedAt: at(-45),
    },
  ]);

  await db.insert(invitation).values({
    id: nanoid(),
    organizationId: orgId,
    email: alias('company-invited'),
    role: 'member',
    status: 'pending',
    expiresAt: at(14),
    inviterId: admin.id,
    cardId: cards.pending,
    createdAt: at(-1),
  });

  const paymentId = nanoid();
  const start = at(-60);
  const end = at(305);
  await db.insert(subscriptionPayment).values({
    id: paymentId,
    organizationId: orgId,
    paidByUserId: admin.id,
    paymentMethod: 'manual',
    status: 'approved',
    paymentReference: 'YC-2026-001',
    note: 'First year, five cards',
    createdAt: start,
    updatedAt: start,
  });
  const items = Object.values(cards).map((cardId) => ({
    id: nanoid(),
    paymentId,
    cardId,
    planCode: 'standard',
    startAt: start,
    endAt: end,
    amountMinor: 120000,
    currency: 'MMK',
  }));
  await db.insert(subscriptionPaymentItem).values(items);
  await db.insert(cardSubscription).values(
    items.map((item) => ({
      cardId: item.cardId,
      planCode: 'standard',
      status: 'active',
      isTrial: false,
      currentPeriodStartAt: start,
      currentPeriodEndAt: end,
      lastPaymentItemId: item.id,
      activatedAt: start,
    }))
  );

  await db.insert(contactExchange).values([
    {
      name: 'Thura Aung',
      phone: '09 7700 55001',
      phoneCountryCode: 'MM',
      email: alias('company-contact'),
      company: 'Shwe Retail',
      position: 'Buyer',
      cardId: cards.admin,
      cardAssignmentId: assignments.admin,
      source: 'public_form',
      note: 'Asked for a price list.',
      createdAt: at(-8),
    },
    {
      name: 'Myo Min Tun',
      phone: '09 7700 55002',
      phoneCountryCode: 'MM',
      company: 'Ayeyar Logistics',
      position: 'Operations Manager',
      cardId: cards.waiyan,
      cardAssignmentId: assignments.former,
      source: 'public_form',
      note: 'Met while Aung Ko Ko held this card.',
      createdAt: at(-30),
    },
    {
      name: 'Khin Myat Noe',
      phone: '09 7700 55003',
      phoneCountryCode: 'MM',
      email: alias('company-contact2'),
      company: 'Mandalay Foods',
      position: 'Founder',
      cardId: cards.waiyan,
      cardAssignmentId: assignments.waiyan,
      source: 'public_form',
      createdAt: at(-5),
    },
    {
      name: 'Kyaw Swar',
      phone: '09 7700 55004',
      phoneCountryCode: 'MM',
      company: 'Golden Lotus Studio',
      position: 'Engineer',
      cardId: cards.eithandar,
      cardAssignmentId: assignments.eithandar,
      source: 'manual',
      createdAt: at(-3),
    },
  ]);

  const holders = [
    { cardId: cards.admin, assignment: assignments.admin, views: 16 },
    { cardId: cards.waiyan, assignment: assignments.former, views: 6 },
    { cardId: cards.waiyan, assignment: assignments.waiyan, views: 10 },
    { cardId: cards.eithandar, assignment: assignments.eithandar, views: 8 },
  ];
  await db.insert(analytics).values(
    holders.flatMap((holder) =>
      Array.from({ length: holder.views }, (_, view) => ({
        type: (['view', 'view', 'link_click', 'save_action'] as const)[
          view % 4
        ],
        organizationId: orgId,
        cardId: holder.cardId,
        cardAssignmentId: holder.assignment,
        metadata:
          view % 4 === 2
            ? { label: 'Website' }
            : view % 4 === 3
              ? { action: 'save_contact' }
              : null,
        createdAt: at(
          holder.assignment === assignments.former ? -25 - view : -view * 2,
          12
        ),
      }))
    )
  );

  await db.insert(auditEvent).values({
    organizationId: orgId,
    actorUserId: admin.id,
    actorEmail: admin.email,
    action: 'member.removed',
    targetType: 'member',
    targetLabel: alias('company-former-member'),
    createdAt: at(-20),
  });

  console.log(`Your Company → /platform/${COMPANY_SLUG}`);
}

async function main() {
  if (env.RAILWAY_ENVIRONMENT_NAME === 'production') {
    throw new Error('The demo seed never runs against production.');
  }
  if (!adminEmail) {
    throw new Error('Pass the admin: bun run db:seed-demo -- --admin=<email>');
  }
  const [admin] = await db
    .select()
    .from(user)
    .where(eq(user.email, adminEmail))
    .limit(1);
  if (!admin) {
    throw new Error(`${adminEmail} has no account. Sign in once, then rerun.`);
  }
  // A new account's name is its email's local part; the demo shows a person.
  if (admin.name === adminEmail.split('@')[0]) {
    await db
      .update(user)
      .set({ name: 'Yan Aung Hein' })
      .where(eq(user.id, admin.id));
  }

  for (const [slug, seed] of [
    [COMMUNITY_SLUG, seedCommunity],
    [COMPANY_SLUG, seedCompany],
  ] as const) {
    if (await slugTaken(slug)) {
      console.log(`/platform/${slug} already exists; skipped.`);
      continue;
    }
    await seed(admin);
  }

  console.log(`Demo people sign in as ${alias('<role>')}.`);
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });

import { eq } from 'drizzle-orm';
import { nanoid } from 'nanoid';
import { env } from '../../env';
import { db } from '../db';
import {
  card,
  communitySetting,
  formTemplate,
  member,
  opportunity,
  opportunityApplication,
  opportunityView,
  organization,
  user,
} from '../db/schema';
import { addYangonDays, yangonDay, yangonDayStart } from '../lib/yangon-time';
import type { FormAnswers, FormField } from '../../shared/contracts/form';
import type {
  ApplicationStatus,
  InterviewFormat,
} from '../../shared/contracts/opportunity';

// Local demo of Opportunities: one community with organizers, members, cards,
// opportunities in every state and applications at every step. Re-running
// deletes and rebuilds only this community. No emails are sent.
//   bun run db:seed-opportunities -- --organizer=<email> --member=<email>

const SLUG = 'yangon-creatives-demo';
const DAY = 24 * 60 * 60 * 1000;

function argument(name: string) {
  const prefix = `--${name}=`;
  return process.argv
    .find((arg) => arg.startsWith(prefix))
    ?.slice(prefix.length);
}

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

const daysAgo = (days: number, hour = 10) => {
  const date = new Date(Date.now() - days * DAY);
  date.setUTCHours(hour - 6, 30, 0, 0);
  return date;
};

/** Start of the Yangon day after `deadline`, as the app stores it. */
const closesAfter = (daysFromToday: number) =>
  yangonDayStart(addYangonDays(yangonDay(), daysFromToday + 1));

async function main() {
  // It deletes and rebuilds a community by slug; never against a real database.
  if (env.NODE_ENV === 'production' || env.RAILWAY_ENVIRONMENT_NAME) {
    throw new Error('This demo seed only runs against a local database.');
  }
  const organizerEmail = argument('organizer');
  const memberEmail = argument('member');
  if (!organizerEmail || !memberEmail) {
    throw new Error(
      'Pass both accounts: bun run db:seed-opportunities -- --organizer=<email> --member=<email>'
    );
  }

  const [existing] = await db
    .select({ id: organization.id })
    .from(organization)
    .where(eq(organization.slug, SLUG))
    .limit(1);
  if (existing) {
    // Members, cards, opportunities, applications and templates cascade.
    await db.delete(organization).where(eq(organization.id, existing.id));
    console.log('Removed the previous Yangon Creatives demo.');
  }

  const orgId = nanoid();
  const now = new Date();
  await db.insert(organization).values({
    id: orgId,
    name: 'Yangon Creatives',
    slug: SLUG,
    type: 'community',
    createdAt: daysAgo(60),
  });
  await db.insert(communitySetting).values({
    organizationId: orgId,
    splineUrl: env.DEFAULT_SPLINE_URL,
    wallpaperUrl: env.DEFAULT_WALLPAPER_URL,
    cardBackUrl: env.DEFAULT_CARD_BACK_URL,
    description:
      'Designers, developers, writers and photographers in Yangon who meet monthly to share work and opportunities.',
  });

  const you = await person(organizerEmail, 'Demo Organizer');
  const youAsMember = await person(memberEmail, 'Demo Member');
  const nameParts = (name: string) => {
    const [first, ...rest] = name.trim().split(/\s+/);
    return { firstName: first || 'Member', lastName: rest.join(' ') };
  };

  type Seat = {
    user: typeof user.$inferSelect;
    role: 'admin' | 'member' | 'volunteer';
    firstName: string;
    lastName: string;
    position: string;
    company: string | null;
    phone: string;
  };

  const demo = async (
    email: string,
    firstName: string,
    lastName: string,
    role: Seat['role'],
    position: string,
    company: string | null,
    phone: string
  ): Promise<Seat> => ({
    user: await person(email, `${firstName} ${lastName}`),
    role,
    firstName,
    lastName,
    position,
    company,
    phone,
  });

  const seats: Seat[] = [
    {
      user: you,
      role: 'admin',
      ...nameParts(you.name),
      position: 'Community Lead',
      company: 'Yangon Creatives',
      phone: '09 4500 11223',
    },
    {
      user: youAsMember,
      role: 'member',
      ...nameParts(youAsMember.name),
      position: 'Product Designer',
      company: 'Freelance',
      phone: '09 7700 44556',
    },
    await demo(
      'thiri.aung.demo@la-persona.test',
      'Thiri',
      'Aung',
      'admin',
      'Programs Manager',
      'Yangon Creatives',
      '09 2501 33445'
    ),
    await demo(
      'kyaw.zin.htet.demo@la-persona.test',
      'Kyaw Zin',
      'Htet',
      'admin',
      'Partnerships',
      'Yangon Creatives',
      '09 7811 20934'
    ),
    await demo(
      'su.myat.noe.demo@la-persona.test',
      'Su Myat',
      'Noe',
      'member',
      'Graphic Designer',
      'Freelance',
      '09 4211 87650'
    ),
    await demo(
      'htet.aung.lin.demo@la-persona.test',
      'Htet Aung',
      'Lin',
      'member',
      'Frontend Developer',
      'Wave Money',
      '09 9700 12345'
    ),
    await demo(
      'may.thu.kyaw.demo@la-persona.test',
      'May Thu',
      'Kyaw',
      'member',
      'Brand Designer',
      'Ogilvy Myanmar',
      '09 2540 77881'
    ),
    await demo(
      'zaw.min.oo.demo@la-persona.test',
      'Zaw Min',
      'Oo',
      'member',
      'Photographer',
      null,
      '09 4480 66120'
    ),
    await demo(
      'ei.phyu.sin.demo@la-persona.test',
      'Ei Phyu',
      'Sin',
      'member',
      'Content Writer',
      'Frontier Myanmar',
      '09 7966 30021'
    ),
    await demo(
      'nay.lin.aung.demo@la-persona.test',
      'Nay Lin',
      'Aung',
      'member',
      'Full-stack Developer',
      'Kyaw Thar Tech',
      '09 2600 44190'
    ),
    await demo(
      'hnin.wai.phyo.demo@la-persona.test',
      'Hnin Wai',
      'Phyo',
      'member',
      'UX Researcher',
      'Yoma Bank',
      '09 4210 55873'
    ),
    await demo(
      'aung.kaung.myat.demo@la-persona.test',
      'Aung Kaung',
      'Myat',
      'member',
      'Marketing Associate',
      'City Mart',
      '09 7890 21456'
    ),
    await demo(
      'khin.sandar.demo@la-persona.test',
      'Khin',
      'Sandar',
      'volunteer',
      'Events Coordinator',
      'Freelance',
      '09 2533 90871'
    ),
    await demo(
      'phyo.thet.paing.demo@la-persona.test',
      'Phyo Thet',
      'Paing',
      'member',
      'Motion Designer',
      'Brainwave',
      '09 4499 10237'
    ),
    await demo(
      'yoon.nadi.demo@la-persona.test',
      'Yoon',
      'Nadi',
      'member',
      'Student',
      'Yangon Technological University',
      '09 9650 78123'
    ),
    await demo(
      'min.thant.zin.demo@la-persona.test',
      'Min Thant',
      'Zin',
      'member',
      'Copywriter',
      'Mango Marketing',
      '09 7710 64428'
    ),
  ];

  await db.insert(member).values(
    seats.map((seat) => ({
      id: nanoid(),
      organizationId: orgId,
      userId: seat.user.id,
      role: seat.role,
      createdAt: daysAgo(45),
    }))
  );

  const cardIds = new Map<string, string>();
  await db.insert(card).values(
    seats.map((seat) => {
      const id = nanoid();
      cardIds.set(seat.user.id, id);
      return {
        id,
        firstName: seat.firstName,
        lastName: seat.lastName || null,
        slug: `${`${seat.firstName}-${seat.lastName}`
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '')}-${nanoid(6)
          .toLowerCase()
          .replace(/[^a-z0-9]/g, 'x')}`,
        position: seat.position,
        company: seat.company,
        phone: seat.phone,
        phoneCountryCode: 'MM',
        email: seat.user.email,
        userId: seat.user.id,
        organizationId: orgId,
        splineUrl: env.DEFAULT_SPLINE_URL,
        wallpaperUrl: env.DEFAULT_WALLPAPER_URL,
        cardBackUrl: env.DEFAULT_CARD_BACK_URL,
      };
    })
  );

  const seat = (email: string) => {
    const found = seats.find((item) => item.user.email === email);
    if (!found) throw new Error(`No seat for ${email}`);
    return found;
  };
  const thiri = seat('thiri.aung.demo@la-persona.test');
  const kyaw = seat('kyaw.zin.htet.demo@la-persona.test');

  // ── Templates ─────────────────────────────────────────────────────────────

  await db.insert(formTemplate).values([
    {
      organizationId: orgId,
      name: 'Design role application',
      createdByUserId: you.id,
      fields: [
        field('textarea', 'Tell us about a project you’re proud of', {
          required: true,
        }),
        field('input', 'Portfolio link', {
          inputType: 'text',
          required: true,
          placeholder: 'https://behance.net/…',
        }),
        field('file', 'CV / Resume', {
          required: true,
          helpText: 'PDF, up to 10 MB.',
        }),
        field('radio', 'Years of design experience', {
          required: true,
          options: options(
            'Less than 1',
            '1–2 years',
            '3–5 years',
            'More than 5'
          ),
        }),
      ],
    },
    {
      organizationId: orgId,
      name: 'Volunteer sign-up',
      createdByUserId: thiri.user.id,
      fields: [
        field('textarea', 'Why do you want to volunteer?', { required: true }),
        field('checkboxes', 'Which days can you help?', {
          required: true,
          options: options('Weekday evenings', 'Saturday', 'Sunday'),
        }),
        field('radio', 'T-shirt size', {
          options: options('S', 'M', 'L', 'XL'),
        }),
      ],
    },
  ]);

  // ── Opportunities ─────────────────────────────────────────────────────────

  type Application = {
    who: Seat;
    status: ApplicationStatus;
    answers: (fields: FormField[]) => FormAnswers;
    submittedDaysAgo: number;
    note?: string;
    interview?: {
      format: InterviewFormat;
      inDays: number | null;
      meetingUrl?: string;
      address?: string;
      mapUrl?: string;
      contact: Seat;
    };
  };

  type Seed = {
    values: Omit<typeof opportunity.$inferInsert, 'organizationId' | 'id'>;
    createdDaysAgo: number;
    views: number;
    applications: Application[];
  };

  const designFields = () => [
    field('textarea', 'Why are you a good fit?', {
      required: true,
      helpText: 'A few lines about your experience.',
    }),
    field('input', 'Portfolio link', {
      inputType: 'text',
      required: true,
      placeholder: 'https://',
    }),
    field('file', 'CV / Resume', {
      required: true,
      helpText: 'PDF preferred, up to 10 MB.',
    }),
    field('radio', 'Years of design experience', {
      required: true,
      options: options('Less than 1', '1–2 years', '3–5 years', 'More than 5'),
    }),
  ];

  const fileAnswer = (opportunityId: string, name: string) => ({
    // Placeholder key: nothing is uploaded, so "open file" shows an error.
    key: `organizations/${orgId}/opportunities/${opportunityId}/${crypto.randomUUID()}.pdf`,
    name,
    contentType: 'application/pdf' as const,
    size: 184_320,
  });

  const designAnswers =
    (
      opportunityId: string,
      fit: string,
      portfolio: string,
      years: number,
      cv: string
    ) =>
    (fields: FormField[]): FormAnswers => ({
      [fields[0]!.id]: fit,
      [fields[1]!.id]: portfolio,
      [fields[2]!.id]: fileAnswer(opportunityId, cv),
      [fields[3]!.id]: fields[3]!.options![years]!.id,
    });

  const ids = {
    brand: nanoid(),
    frontend: nanoid(),
    intern: nanoid(),
    photographer: nanoid(),
    marketing: nanoid(),
    volunteer: nanoid(),
    research: nanoid(),
    writer: nanoid(),
  };

  const description = (about: string, tasks: string[], fit: string[]) =>
    `<p><strong>About the opportunity</strong></p><p>${about}</p><p><strong>What you’ll do</strong></p><ul>${tasks.map((task) => `<li><p>${task}</p></li>`).join('')}</ul><p><strong>You may be a fit if</strong></p><ul>${fit.map((item) => `<li><p>${item}</p></li>`).join('')}</ul>`;

  const brandFields = designFields();
  const frontendFields = [
    field('input', 'GitHub or portfolio link', {
      inputType: 'text',
      required: true,
      placeholder: 'https://github.com/…',
    }),
    field('radio', 'Which framework do you know best?', {
      required: true,
      options: options('Vue / Nuxt', 'React / Next.js', 'Svelte', 'Other'),
    }),
    field('textarea', 'Tell us about something you shipped', {
      required: true,
    }),
    field('file', 'CV / Resume', { required: false }),
  ];
  const internFields = [
    field('textarea', 'Why do you want to join our events team?', {
      required: true,
    }),
    field('checkboxes', 'Which days can you help?', {
      required: true,
      options: options('Weekday evenings', 'Saturday', 'Sunday'),
    }),
    field('input', 'Phone for quick calls', { inputType: 'phone' }),
  ];
  const photoFields = [
    field('input', 'Portfolio or Instagram link', {
      inputType: 'text',
      required: true,
    }),
    field('radio', 'Do you have your own gear?', {
      required: true,
      options: options('Yes, full kit', 'Camera only', 'No'),
    }),
    field('input', 'Day rate (MMK)', { inputType: 'number' }),
  ];
  const marketingFields = [
    field('textarea', 'Describe a campaign you ran and its results', {
      required: true,
    }),
    field('file', 'CV / Resume', { required: true }),
  ];
  const volunteerFields = [
    field('textarea', 'Why do you want to volunteer?', { required: true }),
    field('radio', 'T-shirt size', { options: options('S', 'M', 'L', 'XL') }),
  ];
  const researchFields = [
    field('textarea', 'Share a study you ran and what changed because of it', {
      required: true,
    }),
    field('file', 'CV / Resume', { required: true }),
  ];
  const writerFields = [
    field('input', 'Links to two published pieces', {
      inputType: 'text',
      required: true,
    }),
    field('radio', 'Which language do you write best in?', {
      required: true,
      options: options('Burmese', 'English', 'Both equally'),
    }),
  ];

  const seeds: (Seed & { id: string })[] = [
    {
      id: ids.brand,
      createdDaysAgo: 9,
      views: 142,
      values: {
        title: 'Junior Brand Designer',
        companyName: 'Rangoon Tea House',
        companyAbout:
          'Rangoon Tea House reimagines Myanmar’s tea shop culture with three restaurants in Yangon and a growing packaged tea line.',
        type: 'full_time',
        experienceLevel: 'junior',
        workMode: 'hybrid',
        location: 'Yangon, Bahan',
        compensation: 'MMK 900,000–1,200,000 / month',
        openings: 1,
        closesAt: closesAfter(14),
        postedByUserId: you.id,
        createdByUserId: you.id,
        announcedAt: daysAgo(9, 12),
        fields: brandFields,
        description: description(
          'Join a small in-house team shaping the look of Rangoon Tea House across menus, packaging and social.',
          [
            'Design menus, packaging and in-store signage',
            'Create weekly social posts with the marketing team',
            'Keep the brand guide up to date',
          ],
          [
            'You have 1–2 years of brand or graphic design experience',
            'You’re fluent in Figma and Adobe Illustrator',
            'You love food, tea and Yangon street culture',
          ]
        ),
      },
      applications: [
        {
          who: seat(memberEmail),
          status: 'interview',
          submittedDaysAgo: 7,
          note: 'Loved your packaging work. Please bring two pieces you’re proud of.',
          answers: designAnswers(
            ids.brand,
            'I’ve designed packaging for two local snack brands and want to grow in a food brand team.',
            'https://behance.net/demo-member',
            2,
            'my-cv.pdf'
          ),
          interview: {
            format: 'online',
            inDays: 3,
            meetingUrl: 'https://meet.google.com/rth-brnd-jnr',
            contact: seats[0]!,
          },
        },
        {
          who: seat('may.thu.kyaw.demo@la-persona.test'),
          status: 'interview',
          submittedDaysAgo: 8,
          answers: designAnswers(
            ids.brand,
            'Three years at Ogilvy on FMCG accounts; ready for an in-house role.',
            'https://behance.net/maythukyaw',
            2,
            'may-thu-kyaw-resume.pdf'
          ),
          interview: {
            format: 'on_site',
            inDays: 4,
            address:
              'Rangoon Tea House, 77-79 Pansodan Road (Lower Middle Block), Kyauktada Township, Yangon',
            mapUrl: 'https://maps.google.com/?q=Rangoon+Tea+House',
            contact: thiri,
          },
        },
        {
          who: seat('su.myat.noe.demo@la-persona.test'),
          status: 'shortlisted',
          submittedDaysAgo: 6,
          answers: designAnswers(
            ids.brand,
            'Freelance illustrator moving into branding; I hand-letter in Burmese.',
            'https://instagram.com/sumyatnoe.art',
            1,
            'su-myat-noe.pdf'
          ),
        },
        {
          who: seat('phyo.thet.paing.demo@la-persona.test'),
          status: 'in_review',
          submittedDaysAgo: 4,
          answers: designAnswers(
            ids.brand,
            'Motion designer who wants to do more static brand work.',
            'https://vimeo.com/phyothetpaing',
            1,
            'phyo-thet-paing-cv.pdf'
          ),
        },
        {
          who: seat('yoon.nadi.demo@la-persona.test'),
          status: 'applied',
          submittedDaysAgo: 1,
          answers: designAnswers(
            ids.brand,
            'Final-year student; I designed posters for our university festival.',
            'https://behance.net/yoonnadi',
            0,
            'yoon-nadi-cv.pdf'
          ),
        },
        {
          who: seat('aung.kaung.myat.demo@la-persona.test'),
          status: 'not_selected',
          submittedDaysAgo: 8,
          note: 'Thank you! We’re looking for someone with more packaging work this time.',
          answers: designAnswers(
            ids.brand,
            'Marketing associate who designs our in-store promos.',
            'https://linkedin.com/in/aungkaungmyat',
            0,
            'aung-kaung-myat.pdf'
          ),
        },
      ],
    },
    {
      id: ids.frontend,
      createdDaysAgo: 12,
      views: 96,
      values: {
        title: 'Frontend Developer (Vue / Nuxt)',
        companyName: 'Kyaw Thar Tech',
        companyAbout:
          'Kyaw Thar Tech builds booking and payments software for clinics and salons across Myanmar.',
        type: 'contract',
        experienceLevel: 'mid',
        workMode: 'remote',
        location: 'Anywhere in Myanmar',
        compensation: 'USD 1,200–1,800 / month',
        openings: 2,
        closesAt: closesAfter(21),
        postedByUserId: thiri.user.id,
        createdByUserId: thiri.user.id,
        fields: frontendFields,
        description: description(
          'A six-month contract, likely to extend, building the clinic dashboard in Nuxt.',
          [
            'Build screens in Nuxt 4 and Nuxt UI',
            'Work with the designer on a shared component library',
            'Review pull requests',
          ],
          [
            'You’ve shipped a Vue or Nuxt app to production',
            'You write clear TypeScript',
            'You can work Yangon hours remotely',
          ]
        ),
      },
      applications: [
        {
          who: seat(memberEmail),
          status: 'shortlisted',
          submittedDaysAgo: 10,
          note: 'Strong portfolio. We’ll schedule interviews next week.',
          answers: (fields) => ({
            [fields[0]!.id]: 'https://github.com/demo-member',
            [fields[1]!.id]: fields[1]!.options![0]!.id,
            [fields[2]!.id]:
              'A Nuxt booking flow for a Yangon yoga studio, 2,000 bookings a month.',
          }),
        },
        {
          who: seat('htet.aung.lin.demo@la-persona.test'),
          status: 'selected',
          submittedDaysAgo: 11,
          note: 'Welcome aboard! Thiri will send the contract this week.',
          answers: (fields) => ({
            [fields[0]!.id]: 'https://github.com/htetaunglin',
            [fields[1]!.id]: fields[1]!.options![0]!.id,
            [fields[2]!.id]: 'Wave Money merchant dashboard in Vue 3.',
            [fields[3]!.id]: fileAnswer(ids.frontend, 'htet-aung-lin-cv.pdf'),
          }),
        },
        {
          who: seat('nay.lin.aung.demo@la-persona.test'),
          status: 'in_review',
          submittedDaysAgo: 3,
          answers: (fields) => ({
            [fields[0]!.id]: 'https://github.com/naylinaung',
            [fields[1]!.id]: fields[1]!.options![1]!.id,
            [fields[2]!.id]:
              'An internal HR tool in Next.js used by 300 staff.',
          }),
        },
      ],
    },
    {
      id: ids.intern,
      createdDaysAgo: 5,
      views: 64,
      values: {
        title: 'Community Events Intern',
        companyName: null,
        type: 'internship',
        experienceLevel: 'entry',
        workMode: 'on_site',
        location: 'Yangon, Kamaryut',
        compensation: 'Unpaid, lunch and transport covered',
        openings: 2,
        maxApplications: 20,
        postedByUserId: you.id,
        createdByUserId: you.id,
        announcedAt: daysAgo(5, 15),
        fields: internFields,
        description: description(
          'Help us run our monthly meetups and the year-end showcase.',
          [
            'Coordinate venues and speakers',
            'Run check-in on event days',
            'Post event recaps',
          ],
          [
            'You’re a student or recent graduate',
            'You enjoy meeting people',
            'You can help on weekends',
          ]
        ),
      },
      applications: [
        {
          who: seat(memberEmail),
          status: 'applied',
          submittedDaysAgo: 1,
          answers: (fields) => ({
            [fields[0]!.id]:
              'I’ve attended every meetup this year and want to help run them.',
            [fields[1]!.id]: [
              fields[1]!.options![1]!.id,
              fields[1]!.options![2]!.id,
            ],
            [fields[2]!.id]: '+959770044556',
          }),
        },
        {
          who: seat('khin.sandar.demo@la-persona.test'),
          status: 'shortlisted',
          submittedDaysAgo: 4,
          answers: (fields) => ({
            [fields[0]!.id]:
              'I volunteer at check-in already and want to do more.',
            [fields[1]!.id]: [
              fields[1]!.options![0]!.id,
              fields[1]!.options![1]!.id,
            ],
          }),
        },
        {
          who: seat('yoon.nadi.demo@la-persona.test'),
          status: 'applied',
          submittedDaysAgo: 2,
          answers: (fields) => ({
            [fields[0]!.id]: 'I organize our university design club events.',
            [fields[1]!.id]: [fields[1]!.options![1]!.id],
          }),
        },
      ],
    },
    {
      id: ids.photographer,
      createdDaysAgo: 3,
      views: 38,
      values: {
        title: 'Freelance Photographer for Thingyan Coverage',
        companyName: 'Myanmar Times Lifestyle',
        companyAbout:
          'The lifestyle desk of a Yangon-based English-language newspaper.',
        type: 'freelance',
        experienceLevel: 'any',
        workMode: 'on_site',
        location: 'Yangon, Downtown',
        compensation: 'MMK 250,000 / day',
        openings: 3,
        closesAt: closesAfter(30),
        postedByUserId: kyaw.user.id,
        createdByUserId: kyaw.user.id,
        fields: photoFields,
        description: description(
          'Four days of street and pandal coverage during Thingyan for print and online.',
          [
            'Shoot pandals, crowds and portraits',
            'Deliver 40 edited photos a day',
            'Caption in English',
          ],
          [
            'You have a festival or street portfolio',
            'You can work long days in the heat',
            'You have your own camera',
          ]
        ),
      },
      // No applicants yet: the organizer's empty state, and one the member can still apply to.
      applications: [],
    },
    {
      id: ids.marketing,
      createdDaysAgo: 28,
      views: 211,
      values: {
        title: 'Marketing Executive',
        companyName: 'Shwe Taung Digital',
        type: 'full_time',
        experienceLevel: 'mid',
        workMode: 'on_site',
        location: 'Yangon, Sanchaung',
        compensation: 'Negotiable',
        openings: 1,
        // Past deadline: closed on its own, with the organizer's "move the deadline" alert.
        closesAt: closesAfter(-3),
        postedByUserId: kyaw.user.id,
        createdByUserId: kyaw.user.id,
        announcedAt: daysAgo(28, 11),
        fields: marketingFields,
        description: description(
          'Lead digital campaigns for a growing agency’s retail clients.',
          [
            'Plan monthly campaigns',
            'Manage a small ads budget',
            'Report results to clients',
          ],
          [
            'You have 2–4 years in digital marketing',
            'You write well in Burmese and English',
          ]
        ),
      },
      applications: [
        {
          who: seat(memberEmail),
          status: 'not_selected',
          submittedDaysAgo: 20,
          note: 'Thanks for applying! We went with someone with more retail experience. We’d love to see you apply again.',
          answers: (fields) => ({
            [fields[0]!.id]:
              'Ran a launch campaign for a design studio that doubled inquiries in a month.',
            [fields[1]!.id]: fileAnswer(ids.marketing, 'my-cv.pdf'),
          }),
        },
        {
          who: seat('aung.kaung.myat.demo@la-persona.test'),
          status: 'selected',
          submittedDaysAgo: 25,
          answers: (fields) => ({
            [fields[0]!.id]: 'City Mart Thingyan campaign: 18% sales lift.',
            [fields[1]!.id]: fileAnswer(
              ids.marketing,
              'aung-kaung-myat-cv.pdf'
            ),
          }),
        },
        {
          who: seat('min.thant.zin.demo@la-persona.test'),
          status: 'not_selected',
          submittedDaysAgo: 22,
          answers: (fields) => ({
            [fields[0]!.id]: 'Copy for a telecom brand’s 4G launch.',
            [fields[1]!.id]: fileAnswer(ids.marketing, 'min-thant-zin-cv.pdf'),
          }),
        },
      ],
    },
    {
      id: ids.volunteer,
      createdDaysAgo: 20,
      views: 87,
      values: {
        title: 'Volunteer Coordinator, Year-end Showcase',
        companyName: null,
        type: 'volunteer',
        experienceLevel: 'any',
        workMode: 'on_site',
        location: 'Yangon',
        openings: 1,
        isOpen: false,
        closeNote: 'Position filled, thank you to everyone who applied!',
        postedByUserId: thiri.user.id,
        createdByUserId: thiri.user.id,
        fields: volunteerFields,
        description: description(
          'Lead our volunteer crew for the December showcase.',
          [
            'Recruit and brief 15 volunteers',
            'Plan shifts',
            'Be the day-of contact',
          ],
          ['You’ve volunteered at our events before']
        ),
      },
      applications: [
        {
          who: seat(memberEmail),
          status: 'selected',
          submittedDaysAgo: 18,
          note: 'You’re our coordinator! Thiri will add you to the showcase group chat.',
          answers: (fields) => ({
            [fields[0]!.id]:
              'I want to give back to the community that helped me find clients.',
            [fields[1]!.id]: fields[1]!.options![1]!.id,
          }),
        },
        {
          who: seat('khin.sandar.demo@la-persona.test'),
          status: 'not_selected',
          submittedDaysAgo: 17,
          answers: (fields) => ({
            [fields[0]!.id]: 'I coordinate check-in already.',
            [fields[1]!.id]: fields[1]!.options![0]!.id,
          }),
        },
      ],
    },
    {
      id: ids.research,
      createdDaysAgo: 15,
      views: 73,
      values: {
        title: 'UX Researcher (Part-time)',
        companyName: 'Yoma Bank',
        type: 'part_time',
        experienceLevel: 'senior',
        workMode: 'remote',
        compensation: 'MMK 1,500,000 / month (20 hrs a week)',
        openings: 1,
        maxApplications: 3,
        postedByUserId: you.id,
        createdByUserId: you.id,
        fields: researchFields,
        description: description(
          'Run interviews and usability tests for a mobile banking app used by millions.',
          ['Plan and run studies', 'Synthesize findings for product teams'],
          [
            'You have 5+ years of research experience',
            'You can moderate in Burmese',
          ]
        ),
      },
      applications: ['hnin.wai.phyo', 'ei.phyu.sin', 'nay.lin.aung'].map(
        (handle, index): Application => ({
          who: seat(`${handle}.demo@la-persona.test`),
          status: (['in_review', 'applied', 'not_selected'] as const)[index]!,
          submittedDaysAgo: 12 - index * 3,
          answers: (fields) => ({
            [fields[0]!.id]:
              'Diary study on remittances that reshaped the transfer flow.',
            [fields[1]!.id]: fileAnswer(ids.research, `${handle}-cv.pdf`),
          }),
        })
      ),
    },
    {
      id: ids.writer,
      createdDaysAgo: 6,
      views: 51,
      values: {
        title: 'Content Writer (Burmese & English)',
        companyName: 'Frontier Myanmar',
        type: 'part_time',
        experienceLevel: 'junior',
        workMode: 'hybrid',
        location: 'Yangon, Kamayut',
        compensation: 'MMK 60,000 per article',
        closesAt: closesAfter(10),
        postedByUserId: thiri.user.id,
        createdByUserId: thiri.user.id,
        fields: writerFields,
        description: description(
          'Write two features a month about Yangon’s creative scene.',
          [
            'Pitch and write 1,200-word features',
            'Interview designers and founders',
          ],
          [
            'You write clearly in both languages',
            'You know the local creative scene',
          ]
        ),
      },
      applications: [
        {
          who: seat(memberEmail),
          status: 'in_review',
          submittedDaysAgo: 3,
          answers: (fields) => ({
            [fields[0]!.id]:
              'https://medium.com/@demo-member/yangon-type, https://medium.com/@demo-member/tea-shops',
            [fields[1]!.id]: fields[1]!.options![2]!.id,
          }),
        },
        {
          who: seat('ei.phyu.sin.demo@la-persona.test'),
          status: 'interview',
          submittedDaysAgo: 5,
          answers: (fields) => ({
            [fields[0]!.id]:
              'https://frontiermyanmar.net/en/eiphyusin-1, https://frontiermyanmar.net/en/eiphyusin-2',
            [fields[1]!.id]: fields[1]!.options![2]!.id,
          }),
          interview: { format: 'phone', inDays: null, contact: thiri },
        },
        {
          who: seat('min.thant.zin.demo@la-persona.test'),
          status: 'applied',
          submittedDaysAgo: 2,
          answers: (fields) => ({
            [fields[0]!.id]:
              'https://medium.com/@minthantzin/a, https://medium.com/@minthantzin/b',
            [fields[1]!.id]: fields[1]!.options![1]!.id,
          }),
        },
      ],
    },
  ];

  for (const item of seeds) {
    const createdAt = daysAgo(item.createdDaysAgo, 9);
    await db.insert(opportunity).values({
      ...item.values,
      id: item.id,
      organizationId: orgId,
      createdAt,
      updatedAt: createdAt,
    });

    if (item.applications.length) {
      await db.insert(opportunityApplication).values(
        item.applications.map((application) => {
          const submittedAt = daysAgo(application.submittedDaysAgo, 11);
          const decided = application.status !== 'applied';
          const interview = application.interview;
          const interviewAt =
            interview?.inDays === null || !interview
              ? null
              : new Date(daysAgo(-interview.inDays, 14));
          return {
            opportunityId: item.id,
            userId: application.who.user.id,
            cardId: cardIds.get(application.who.user.id)!,
            answers: application.answers(item.values.fields as FormField[]),
            status: application.status,
            statusNote: application.note ?? null,
            statusChangedAt: decided
              ? new Date(submittedAt.getTime() + DAY)
              : null,
            statusChangedByUserId: decided
              ? (item.values.postedByUserId ?? null)
              : null,
            interviewFormat: interview?.format ?? null,
            interviewAt,
            interviewMeetingUrl: interview?.meetingUrl ?? null,
            interviewAddress: interview?.address ?? null,
            interviewMapUrl: interview?.mapUrl ?? null,
            interviewContactUserId: interview?.contact.user.id ?? null,
            submittedAt,
            updatedAt: submittedAt,
          };
        })
      );
    }

    // Views spread from the posting day to now, busier in the first days.
    const span = Math.max(1, item.createdDaysAgo);
    await db.insert(opportunityView).values(
      Array.from({ length: item.views }, (_, index) => {
        const offset = Math.floor((index / item.views) ** 2 * span * DAY);
        return {
          opportunityId: item.id,
          viewedAt: new Date(
            createdAt.getTime() + offset + (index % 7) * 3_600_000
          ),
        };
      })
    );
  }

  console.log('Seeded Yangon Creatives with 8 opportunities.');
  console.log(
    `Organizer: ${organizerEmail}  →  /platform/${SLUG}/opportunities`
  );
  console.log(`Member:    ${memberEmail}  →  /platform/${SLUG}/opportunities`);
  console.log(`Generated ${now.toISOString()}.`);
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });

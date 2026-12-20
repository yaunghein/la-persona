// Steps mirror tests/guides/07.opportunities.md; keep the numbers in sync.
import { gotoHydrated } from './support/auth';
import {
  addMember,
  addOrganizer,
  createCommunity,
  expect,
  test,
  type Community,
} from './support/communities';
import {
  auditRows,
  emailsTo,
  expectError,
  latestEmailHtml,
  setEmailDown,
  sql,
  waitForEmail,
  type Person,
  type World,
} from './support/companies';

const WHY_YOU = {
  type: 'input',
  inputType: 'text',
  label: 'Why you?',
  required: true,
};

type Opportunity = {
  id: string;
  title: string;
  updatedAt: string;
  fields: { id: string; label: string; hiddenAt?: string | null }[];
};

/** Yangon Devs with an organizer, two members and a volunteer. */
async function yangonDevs(world: World) {
  const { community, O } = await createCommunity(world);
  const M = await addMember(world, community, O, 'member');
  const M2 = await addMember(world, community, O, 'member2');
  const VOL = await addMember(world, community, O, 'vol', 'volunteer');
  return { community, O, M, M2, VOL };
}

function yangonDate(offsetDays = 0) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Yangon' }).format(
    new Date(Date.now() + offsetDays * 86_400_000)
  );
}

function draft(poster: Person, overrides: Record<string, unknown> = {}) {
  return {
    title: `Frontend Developer ${crypto.randomUUID().slice(0, 6)}`,
    description: '<p>Build the app</p>',
    postedByUserId: poster.userId,
    companyName: 'Acme',
    companyLogoUrl: null,
    companyAbout: null,
    type: 'full_time',
    experienceLevel: 'mid',
    workMode: 'remote',
    location: null,
    compensation: null,
    openings: null,
    deadline: null,
    maxApplications: null,
    fields: [WHY_YOU],
    ...overrides,
  };
}

function postRequest(
  person: Person,
  community: Community,
  data: Record<string, unknown>
) {
  return person.api.post(`/api/organizations/${community.slug}/opportunities`, {
    data,
  });
}

async function post(
  organizer: Person,
  community: Community,
  overrides: Record<string, unknown> = {}
): Promise<Opportunity> {
  const response = await postRequest(
    organizer,
    community,
    draft(organizer, overrides)
  );
  expect(response.status(), await response.text()).toBe(201);
  return response.json();
}

async function detail(person: Person, opportunityId: string) {
  const response = await person.api.get(`/api/opportunities/${opportunityId}`);
  expect(response.status(), await response.text()).toBe(200);
  return response.json();
}

/** Saves from the current version; for setup, not for conflict tests. */
async function edit(
  organizer: Person,
  opportunityId: string,
  data: Record<string, unknown>
) {
  const current = await detail(organizer, opportunityId);
  const response = await organizer.api.patch(
    `/api/opportunities/${opportunityId}`,
    { data: { ...data, expectedUpdatedAt: current.updatedAt } }
  );
  expect(response.status(), await response.text()).toBe(200);
  return response.json();
}

function why(opportunity: Opportunity, text = 'I ship fast') {
  return { [opportunity.fields[0]!.id]: text };
}

function apply(
  person: Person,
  opportunity: Opportunity,
  answers: Record<string, unknown> = why(opportunity),
  version = opportunity.updatedAt
) {
  return person.api.post(`/api/opportunities/${opportunity.id}/applications`, {
    data: { answers, version },
  });
}

async function applied(person: Person, opportunity: Opportunity) {
  const response = await apply(person, opportunity);
  expect(response.status(), await response.text()).toBe(201);
  return (await response.json()).id as string;
}

function move(
  reviewer: Person,
  applicationId: string,
  data: Record<string, unknown>
) {
  return reviewer.api.patch(`/api/opportunity-applications/${applicationId}`, {
    data,
  });
}

async function applicationOf(opportunity: Opportunity, person: Person) {
  const [row] = await sql(
    `select id, status, status_note, answers from opportunity_application
     where opportunity_id = $1 and user_id = $2`,
    [opportunity.id, person.userId]
  );
  return row ?? null;
}

async function applicationCount(opportunity: Opportunity) {
  const [row] = await sql<{ n: number }>(
    `select count(*)::int as n from opportunity_application where opportunity_id = $1`,
    [opportunity.id]
  );
  return row!.n;
}

function announce(person: Person, opportunity: Opportunity) {
  return person.api.post(`/api/opportunities/${opportunity.id}/announcements`);
}

/** Lets the next announcement through, as if 15 days passed. */
async function endCooldown(opportunity: Opportunity) {
  await sql(
    `update opportunity set announced_at = now() - interval '15 days' where id = $1`,
    [opportunity.id]
  );
}

async function setTimeZone(
  organizer: Person,
  community: Community,
  timeZone: string
) {
  const response = await organizer.api.patch(
    `/api/organizations/${community.slug}`,
    {
      data: {
        name: community.name,
        description: '',
        guidelines: '',
        whyJoin: '',
        timeZone,
      },
    }
  );
  expect(response.status(), await response.text()).toBe(200);
}

function statuses(responses: { status(): number }[]) {
  return responses.map((response) => response.status()).sort();
}

test.describe('Part 7.1: Post and manage', () => {
  test('7.1.1 post', async ({ world }) => {
    const { community, O, M } = await yangonDevs(world);
    // nuxt-security's XSS validator refuses the body before the handler runs.
    for (const description of [
      '<p>Build</p><script>alert(1)</script>',
      '<p>Build</p><img src=x onerror=alert(1)>',
    ]) {
      await expectError(
        await postRequest(O, community, draft(O, { description })),
        400
      );
    }
    const opportunity = await post(O, community);

    const seen = await detail(M, opportunity.id);
    expect(seen.description).toBe('<p>Build the app</p>');
    expect(seen.fields.map((field: { label: string }) => field.label)).toEqual([
      'Why you?',
    ]);
    const listFor = async (person: Person) =>
      (
        await (
          await person.api.get(
            `/api/organizations/${community.slug}/opportunities`
          )
        ).json()
      ).items.find((item: { id: string }) => item.id === opportunity.id);
    expect((await listFor(M)).stats).toBeNull();
    expect((await listFor(O)).stats).toEqual({ applications: 0, views: 0 });

    await expectError(
      await postRequest(O, community, draft(M)),
      400,
      'Choose an organizer of this community.'
    );
    await expectError(
      await postRequest(O, community, draft(O, { deadline: yangonDate(-1) })),
      400,
      'Pick today or a later date.'
    );
    const [row] = await sql(
      `select count(*)::int as n from opportunity where organization_id = $1`,
      [community.id]
    );
    expect(row?.n).toBe(1);
  });

  test('7.1.2 who can post', async ({ world }) => {
    const { community, O, M, VOL } = await yangonDevs(world);
    const X = await world.person('outsider');
    const { O: O3 } = await createCommunity(world, await world.person('beta'));
    const company = await world.company();
    const A = await world.person('admin');
    await world.hire(company, A, { role: 'admin' });

    for (const [person, status] of [
      [M, 403],
      [VOL, 403],
      [X, 404],
      [O3, 404],
    ] as const) {
      expect(
        (await postRequest(person, community, draft(O))).status(),
        person.email
      ).toBe(status);
    }
    await expectError(
      await postRequest(A, company, draft(A)),
      403,
      'This is only available for community organizations.'
    );
    const [row] = await sql(
      `select count(*)::int as n from opportunity where organization_id in ($1, $2)`,
      [community.id, company.id]
    );
    expect(row?.n).toBe(0);
  });

  test('7.1.3 two editors, one opportunity', async ({ world }) => {
    const { community, O } = await createCommunity(world);
    const O2 = await addOrganizer(world, community);
    const opportunity = await post(O, community);
    const save = (person: Person, title: string) =>
      person.api.patch(`/api/opportunities/${opportunity.id}`, {
        data: { title, expectedUpdatedAt: opportunity.updatedAt },
      });

    expect((await save(O, 'Saved by O')).status()).toBe(200);
    await expectError(
      await save(O2, 'Saved by O2'),
      409,
      'Someone else edited this opportunity. Reload to see their changes.'
    );
    expect((await detail(O, opportunity.id)).title).toBe('Saved by O');
  });

  test('7.1.4 close and reopen', async ({ world }) => {
    const { community, O, M } = await yangonDevs(world);
    const opportunity = await post(O, community);

    await expectError(
      await O.api.patch(`/api/opportunities/${opportunity.id}`, {
        data: { isOpen: false, expectedUpdatedAt: opportunity.updatedAt },
      }),
      400
    );
    expect((await detail(M, opportunity.id)).closedReason).toBeNull();

    await edit(O, opportunity.id, {
      isOpen: false,
      closeNote: 'Position filled',
    });
    expect(await detail(M, opportunity.id)).toMatchObject({
      closedReason: 'closed',
      closeNote: 'Position filled',
    });
    await expectError(
      await apply(M, opportunity),
      409,
      'This opportunity is no longer taking applications.'
    );
    expect(await applicationCount(opportunity)).toBe(0);

    await edit(O, opportunity.id, { isOpen: true });
    expect(await detail(M, opportunity.id)).toMatchObject({
      closedReason: null,
      closeNote: null,
    });
    expect((await apply(M, opportunity)).status()).toBe(201);
  });

  test('7.1.5 deadline', async ({ world }) => {
    const { community, O, M, M2 } = await yangonDevs(world);
    const opportunity = await post(O, community, { deadline: yangonDate() });
    expect((await detail(M, opportunity.id)).closedReason).toBeNull();
    await applied(M, opportunity);

    // The deadline day is over.
    await sql(
      `update opportunity set closes_at = now() - interval '1 minute' where id = $1`,
      [opportunity.id]
    );
    expect((await detail(M2, opportunity.id)).closedReason).toBe('expired');
    await expectError(await apply(M2, opportunity), 409);
    expect(await applicationCount(opportunity)).toBe(1);
  });

  test('7.1.6 delete', async ({ world }) => {
    const { community, O, M } = await yangonDevs(world);
    const opportunity = await post(O, community);
    await applied(M, opportunity);

    await expectError(
      await O.api.delete(`/api/opportunities/${opportunity.id}`),
      409,
      'People have applied to this opportunity, so it can only be closed.'
    );
    expect((await detail(O, opportunity.id)).id).toBe(opportunity.id);
  });

  test('7.1.7 deadline in the community time zone', async ({ world }) => {
    const { community, O, M } = await yangonDevs(world);
    await setTimeZone(O, community, 'Pacific/Honolulu');
    const day = new Date(Date.now() + 10 * 86_400_000);
    const deadline = day.toISOString().slice(0, 10);
    const nextMidnightUtc = Date.UTC(
      day.getUTCFullYear(),
      day.getUTCMonth(),
      day.getUTCDate() + 1
    );
    const opportunity = await post(O, community, { deadline });
    const closesAt = async () =>
      (
        await sql<{ closes_at: Date }>(
          `select closes_at from opportunity where id = $1`,
          [opportunity.id]
        )
      )[0]!.closes_at.toISOString();

    // Midnight after the deadline day in Honolulu (UTC-10).
    expect(await closesAt()).toBe(
      new Date(nextMidnightUtc + 10 * 3_600_000).toISOString()
    );
    expect((await detail(M, opportunity.id)).deadline).toBe(deadline);

    // Same day, now ending at midnight in Tokyo (UTC+9).
    await setTimeZone(O, community, 'Asia/Tokyo');
    expect(await closesAt()).toBe(
      new Date(nextMidnightUtc - 9 * 3_600_000).toISOString()
    );
    expect((await detail(M, opportunity.id)).deadline).toBe(deadline);
  });
});

test.describe('Part 7.2: Apply', () => {
  test('7.2.1 apply from the page', async ({ world }) => {
    const { community, O, M } = await yangonDevs(world);
    const opportunity = await post(O, community);

    const page = await M.context.newPage();
    await gotoHydrated(
      page,
      `/platform/${community.slug}/opportunities/${opportunity.id}`
    );
    await page.getByRole('button', { name: 'Grab This Opportunity' }).click();
    await page.getByLabel('Why you?').fill('I ship fast');
    await page.getByRole('button', { name: 'Send My Application' }).click();
    await expect(
      page.getByText('You’re in the running!', { exact: true })
    ).toBeVisible();

    const application = await applicationOf(opportunity, M);
    expect(application?.status).toBe('applied');
    expect(application?.answers).toEqual(why(opportunity, 'I ship fast'));
    await waitForEmail(M.email, `Application received: ${opportunity.title}`);
    await waitForEmail(O.email, `New application: ${opportunity.title}`);
  });

  test('7.2.2 rules', async ({ world }) => {
    const { community, O, M } = await yangonDevs(world);
    const opportunity = await post(O, community);

    await expectError(await apply(M, opportunity, {}), 400);
    expect(await applicationCount(opportunity)).toBe(0);

    await applied(M, opportunity);
    await expectError(
      await apply(M, opportunity),
      409,
      'You already applied to this opportunity.'
    );
    expect(await applicationCount(opportunity)).toBe(1);
    const subject = `Application received: ${opportunity.title}`;
    await waitForEmail(M.email, subject);
    expect(await emailsTo(M.email, subject)).toBe(1);
  });

  test('7.2.3 application limit', async ({ world }) => {
    const { community, O, M, M2 } = await yangonDevs(world);
    const opportunity = await post(O, community, { maxApplications: 1 });
    await applied(M, opportunity);

    expect((await detail(M2, opportunity.id)).closedReason).toBe('full');
    await expectError(await apply(M2, opportunity), 409);
    expect(await applicationCount(opportunity)).toBe(1);
  });

  test('7.2.4 edit answers until review starts', async ({ world }) => {
    const { community, O, M, M2 } = await yangonDevs(world);
    const opportunity = await post(O, community);
    const applicationId = await applied(M, opportunity);
    const editAnswers = (person: Person, text: string) =>
      person.api.patch(`/api/me/opportunity-applications/${applicationId}`, {
        data: {
          answers: why(opportunity, text),
          version: opportunity.updatedAt,
        },
      });

    const saved = await editAnswers(M, 'Updated answer');
    expect(saved.status(), await saved.text()).toBe(200);
    expect((await editAnswers(M2, 'Not mine')).status()).toBe(404);
    expect((await applicationOf(opportunity, M))?.answers).toEqual(
      why(opportunity, 'Updated answer')
    );

    expect(
      (await move(O, applicationId, { status: 'in_review' })).status()
    ).toBe(200);
    await expectError(
      await editAnswers(M, 'Too late'),
      409,
      'The organizer is already reviewing your application, so it can no longer change.'
    );
    expect((await applicationOf(opportunity, M))?.answers).toEqual(
      why(opportunity, 'Updated answer')
    );
  });

  test('7.2.5 changed while applying', async ({ world }) => {
    const { community, O, M } = await yangonDevs(world);
    const opportunity = await post(O, community);
    const loaded = await detail(M, opportunity.id);

    await edit(O, opportunity.id, {
      fields: [
        { ...WHY_YOU, id: opportunity.fields[0]!.id },
        {
          type: 'input',
          inputType: 'text',
          label: 'Portfolio',
          required: true,
        },
      ],
    });
    await expectError(
      await apply(M, opportunity, why(opportunity), loaded.updatedAt),
      409,
      'This opportunity was just updated. Please refresh.'
    );
    expect(await applicationCount(opportunity)).toBe(0);
  });

  test('7.2.6 my applications', async ({ world }) => {
    const { community, O, M, M2 } = await yangonDevs(world);
    const opportunity = await post(O, community);
    const applicationId = await applied(M, opportunity);
    const mine = async (person: Person) =>
      (await (await person.api.get('/api/me/opportunity-applications')).json())
        .items;

    expect(await mine(M)).toEqual([
      expect.objectContaining({
        id: applicationId,
        status: 'applied',
        organizationSlug: community.slug,
        opportunity: expect.objectContaining({ title: opportunity.title }),
      }),
    ]);
    expect(await mine(M2)).toEqual([]);
  });
});

test.describe('Part 7.3: Review', () => {
  test('7.3.1 pipeline and emails', async ({ world }) => {
    const { community, O, M } = await yangonDevs(world);
    const opportunity = await post(O, community);
    const applicationId = await applied(M, opportunity);
    const title = opportunity.title;
    const step = async (data: Record<string, unknown>, subject?: string) => {
      const response = await move(O, applicationId, data);
      expect(response.status(), await response.text()).toBe(200);
      if (subject) await waitForEmail(M.email, subject);
      return response.json();
    };
    const interview = (at: Date) => ({
      format: 'online',
      at: at.toISOString(),
      meetingUrl: 'https://meet.example.com/abc',
      address: null,
      mapUrl: null,
      contactUserId: O.userId,
    });
    const firstTime = new Date(Date.now() + 2 * 86_400_000);
    const newTime = new Date(Date.now() + 3 * 86_400_000);

    await step({ status: 'in_review' }, `Application in review: ${title}`);
    await step({ status: 'shortlisted' }, `Application shortlisted: ${title}`);
    expect((await step({ status: 'in_review' })).status).toBe('shortlisted');

    await expectError(
      await move(O, applicationId, {
        status: 'interview',
        interview: { ...interview(firstTime), meetingUrl: null },
      }),
      400
    );
    await expectError(
      await move(O, applicationId, {
        status: 'interview',
        interview: { ...interview(firstTime), contactUserId: M.userId },
      }),
      400,
      'Choose an organizer of this community.'
    );

    await step(
      { status: 'interview', interview: interview(firstTime) },
      `Interview invitation: ${title}`
    );
    await step({ status: 'interview', interview: interview(firstTime) });
    await step(
      { status: 'interview', interview: interview(newTime) },
      `Interview details updated: ${title}`
    );
    const mine = (await detail(M, opportunity.id)).myApplication;
    expect(mine.interview).toMatchObject({
      at: newTime.toISOString(),
      meetingUrl: 'https://meet.example.com/abc',
      contact: expect.objectContaining({ userId: O.userId }),
    });

    await step({ status: 'selected' }, `You've been selected for ${title}`);
    for (const subject of [
      `Application in review: ${title}`,
      `Application shortlisted: ${title}`,
      `Interview invitation: ${title}`,
      `Interview details updated: ${title}`,
      `You've been selected for ${title}`,
    ]) {
      expect(await emailsTo(M.email, subject), subject).toBe(1);
    }
  });

  test('7.3.2 no reviewing yourself', async ({ world }) => {
    const { community, O } = await createCommunity(world);
    const O2 = await addOrganizer(world, community);
    const opportunity = await post(O, community);
    const applicationId = await applied(O, opportunity);

    await expectError(
      await move(O, applicationId, { status: 'shortlisted' }),
      403,
      'You can’t review your own application.'
    );
    expect((await applicationOf(opportunity, O))?.status).toBe('applied');
    expect(
      (await move(O2, applicationId, { status: 'shortlisted' })).status()
    ).toBe(200);
  });

  test('7.3.3 decline the rest', async ({ world }) => {
    const { community, O, M, M2, VOL } = await yangonDevs(world);
    const opportunity = await post(O, community);
    const [mId, , volId] = [
      await applied(M, opportunity),
      await applied(M2, opportunity),
      await applied(VOL, opportunity),
    ];
    expect((await move(O, mId, { status: 'selected' })).status()).toBe(200);
    expect((await move(O, volId, { status: 'shortlisted' })).status()).toBe(
      200
    );
    const subject = `An update on your application for ${opportunity.title}`;
    const decline = () =>
      O.api.post(`/api/opportunities/${opportunity.id}/declines`, {
        data: { note: 'Thanks for applying' },
      });

    const first = await decline();
    expect(first.status()).toBe(202);
    expect(await first.json()).toEqual({ declined: 2 });
    for (const person of [M2, VOL]) {
      expect(await applicationOf(opportunity, person)).toMatchObject({
        status: 'not_selected',
        status_note: 'Thanks for applying',
      });
      await waitForEmail(person.email, subject);
    }
    expect((await applicationOf(opportunity, M))?.status).toBe('selected');

    const again = await decline();
    expect(await again.json()).toEqual({ declined: 0 });
    expect(await emailsTo(M.email, subject)).toBe(0);
    expect(await emailsTo(M2.email, subject)).toBe(1);
    expect(await emailsTo(VOL.email, subject)).toBe(1);
  });

  test('7.3.4 list and CSV', async ({ world }) => {
    const { community, O, M, M2 } = await yangonDevs(world);
    const opportunity = await post(O, community);
    await applied(M2, opportunity);
    expect(
      (await apply(M, opportunity, why(opportunity, '=cmd|calc'))).status()
    ).toBe(201);
    const m2Id = (await applicationOf(opportunity, M2))!.id;
    expect((await move(O, m2Id, { status: 'shortlisted' })).status()).toBe(200);
    const list = async (query = '') =>
      (
        await O.api.get(
          `/api/opportunities/${opportunity.id}/applications${query}`
        )
      ).json();

    const all = await list();
    expect(all.total).toBe(2);
    expect(all.statusCounts).toMatchObject({ applied: 1, shortlisted: 1 });
    const shortlisted = await list('?status=shortlisted');
    expect(
      shortlisted.items.map(
        (item: { applicant: { userId: string } }) => item.applicant.userId
      )
    ).toEqual([M2.userId]);

    const csv = await (
      await O.api.get(`/api/opportunities/${opportunity.id}/applications`, {
        headers: { accept: 'text/csv' },
      })
    ).text();
    const [header, ...rows] = csv.replace(/^﻿/, '').split('\r\n');
    expect(header).toBe(
      '"Applied at","Status","Name","Email","Phone","Position","Company","Card","Why you?"'
    );
    const mRow = rows.find((row) => row.includes(M.email));
    expect(mRow).toContain(`"'=cmd|calc"`);
    expect(
      await auditRows(community.id, 'applications.exported')
    ).toMatchObject([
      {
        actor_email: O.email,
        target_id: opportunity.id,
        metadata: { rows: 2 },
      },
    ]);
  });

  test('7.3.5 interview time in the community time zone', async ({ world }) => {
    const { community, O, M } = await yangonDevs(world);
    await setTimeZone(O, community, 'Asia/Bangkok');
    const opportunity = await post(O, community);
    const applicationId = await applied(M, opportunity);
    // 10:00 AM in Bangkok (UTC+7), three days out.
    const day = new Date(Date.now() + 3 * 86_400_000);
    const at = new Date(
      Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), 3)
    );
    const response = await move(O, applicationId, {
      status: 'interview',
      interview: {
        format: 'online',
        at: at.toISOString(),
        meetingUrl: 'https://meet.example.com/abc',
        address: null,
        mapUrl: null,
        contactUserId: O.userId,
      },
    });
    expect(response.status(), await response.text()).toBe(200);
    await waitForEmail(M.email, `Interview invitation: ${opportunity.title}`);
    const date = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Bangkok',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(at);
    expect(await latestEmailHtml(M.email)).toContain(
      `10:00 AM, ${date} (Indochina Time)`
    );
  });
});

test.describe('Part 7.4: Announcements', () => {
  test('7.4.1 email members', async ({ world }) => {
    const { community, O, M, M2, VOL } = await yangonDevs(world);
    const opportunity = await post(O, community);
    await applied(M, opportunity);
    const subject = `New opportunity: ${opportunity.title} at Acme`;

    const sent = await announce(O, opportunity);
    expect(sent.status(), await sent.text()).toBe(202);
    expect(await sent.json()).toEqual({ recipients: 3 });
    for (const person of [O, M2, VOL])
      await waitForEmail(person.email, subject);
    expect(await latestEmailHtml(M2.email)).toContain('/unsubscribe/');

    await expectError(
      await announce(O, opportunity),
      409,
      'Members were emailed recently.'
    );
    expect(await emailsTo(M.email, subject)).toBe(0);
    for (const person of [O, M2, VOL]) {
      expect(await emailsTo(person.email, subject)).toBe(1);
    }

    const closed = await post(O, community);
    await edit(O, closed.id, { isOpen: false, closeNote: 'Filled' });
    await expectError(
      await announce(O, closed),
      409,
      'Reopen this opportunity before emailing members about it.'
    );
    const [row] = await sql(
      `select announced_at from opportunity where id = $1`,
      [closed.id]
    );
    expect(row?.announced_at).toBeNull();
  });

  test('7.4.2 unsubscribe link', async ({ world }) => {
    const { community, O, M2, VOL } = await yangonDevs(world);
    const opportunity = await post(O, community);
    const reminder = `Reminder: ${opportunity.title} at Acme is still open`;
    expect((await announce(O, opportunity)).status()).toBe(202);
    await waitForEmail(M2.email, `New opportunity: ${opportunity.title}`);
    const token = (await latestEmailHtml(M2.email)).match(
      /\/unsubscribe\/([^"?&]+)/
    )![1]!;
    const link = `/api/public/opportunity-email-opt-outs/${token}`;
    const visitor = (await world.anonymous()).request;

    for (let i = 0; i < 2; i++) {
      expect(await (await visitor.get(link)).json()).toEqual({
        organizationName: community.name,
        email: M2.email,
        isOptedOut: false,
      });
    }
    const tampered = `${token[0] === 'a' ? 'b' : 'a'}${token.slice(1)}`;
    expect(
      (
        await visitor.post(`/api/public/opportunity-email-opt-outs/${tampered}`)
      ).status()
    ).toBe(404);
    expect((await visitor.post(link)).status()).toBe(204);
    expect((await (await visitor.get(link)).json()).isOptedOut).toBe(true);

    await endCooldown(opportunity);
    expect((await announce(O, opportunity)).status()).toBe(202);
    await waitForEmail(VOL.email, reminder);
    expect(await emailsTo(M2.email, reminder)).toBe(0);

    expect((await visitor.delete(link)).status()).toBe(204);
    await endCooldown(opportunity);
    expect((await announce(O, opportunity)).status()).toBe(202);
    await waitForEmail(M2.email, reminder);
  });

  test('7.4.3 email preferences', async ({ world }) => {
    const { community, O, M2, VOL } = await yangonDevs(world);
    const X = await world.person('outsider');
    const opportunity = await post(O, community);
    const subject = `New opportunity: ${opportunity.title}`;

    const off = await M2.api.patch(
      `/api/me/email-preferences/${community.slug}`,
      {
        data: { opportunityEmails: false },
      }
    );
    expect(off.status(), await off.text()).toBe(200);
    expect(
      (
        await X.api.patch(`/api/me/email-preferences/${community.slug}`, {
          data: { opportunityEmails: false },
        })
      ).status()
    ).toBe(404);

    expect((await announce(O, opportunity)).status()).toBe(202);
    await waitForEmail(VOL.email, subject);
    expect(await emailsTo(M2.email, subject)).toBe(0);
  });

  test('7.4.4 two organizers announce at once', async ({ world }) => {
    const { community, O, M, M2, VOL } = await yangonDevs(world);
    const O2 = await addOrganizer(world, community);
    const opportunity = await post(O, community);
    const subject = `New opportunity: ${opportunity.title}`;

    const results = await Promise.all([
      announce(O, opportunity),
      announce(O2, opportunity),
    ]);
    expect(statuses(results)).toEqual([202, 409]);
    for (const person of [O, O2, M, M2, VOL]) {
      await waitForEmail(person.email, subject);
    }
    for (const person of [O, O2, M, M2, VOL]) {
      expect(await emailsTo(person.email, subject)).toBe(1);
    }
  });
});

test.describe('Part 7.5: Access', () => {
  test('7.5 who can read, review and manage', async ({ world }) => {
    const { community, O, M, M2, VOL } = await yangonDevs(world);
    const X = await world.person('outsider');
    const { O: O3 } = await createCommunity(world, await world.person('beta'));
    const opportunity = await post(O, community);
    const applicationId = await applied(M2, opportunity);
    const base = `/api/opportunities/${opportunity.id}`;
    const manage = (person: Person) => [
      person.api.get(`${base}/applications`),
      person.api.get(`${base}/stats`),
      person.api.patch(base, {
        data: { title: 'Taken over', expectedUpdatedAt: opportunity.updatedAt },
      }),
      person.api.delete(base),
      announce(person, opportunity),
      person.api.post(`${base}/declines`, { data: {} }),
      move(person, applicationId, { status: 'not_selected' }),
    ];

    for (const person of [M, VOL]) {
      expect((await person.api.get(base)).status()).toBe(200);
      for (const response of await Promise.all(manage(person))) {
        expect(response.status(), response.url()).toBe(403);
      }
    }
    for (const person of [X, O3]) {
      expect((await person.api.get(base)).status()).toBe(404);
      expect((await apply(person, opportunity)).status()).toBe(404);
      for (const response of await Promise.all(manage(person))) {
        expect(response.status(), response.url()).toBe(404);
      }
    }

    const [row] = await sql(
      `select o.title, o.announced_at, a.status
       from opportunity o join opportunity_application a on a.opportunity_id = o.id
       where o.id = $1`,
      [opportunity.id]
    );
    expect(row).toEqual({
      title: opportunity.title,
      announced_at: null,
      status: 'applied',
    });
  });

  test('7.5 members see live questions only', async ({ world }) => {
    const { community, O, M, M2 } = await yangonDevs(world);
    const opportunity = await post(O, community, {
      fields: [
        WHY_YOU,
        {
          type: 'input',
          inputType: 'text',
          label: 'Portfolio',
          required: false,
        },
      ],
    });
    await applied(M, opportunity);
    await edit(O, opportunity.id, {
      fields: [{ ...WHY_YOU, id: opportunity.fields[0]!.id }],
    });

    const labels = async (person: Person) =>
      (await detail(person, opportunity.id)).fields.map(
        (field: { label: string }) => field.label
      );
    expect(await labels(M2)).toEqual(['Why you?']);
    expect(await labels(O)).toEqual(['Why you?', 'Portfolio']);
  });

  test('7.5 Thakhin overview', async ({ world }) => {
    const T = await world.thakhin();
    const { community, O } = await createCommunity(world);
    const opportunity = await post(O, community);

    const listed = await (
      await T.api.get('/api/admin/opportunities?limit=500')
    ).json();
    expect(listed.items.map((item: { id: string }) => item.id)).toContain(
      opportunity.id
    );
    expect((await O.api.get('/api/admin/opportunities')).status()).toBe(404);
  });
});

test.describe('Part 7.6: Reliability', () => {
  test('7.6.1 last slot', async ({ world }) => {
    const { community, O, M, M2 } = await yangonDevs(world);
    const opportunity = await post(O, community, { maxApplications: 1 });

    const results = await Promise.all([
      apply(M, opportunity),
      apply(M2, opportunity),
    ]);
    expect(statuses(results)).toEqual([201, 409]);
    expect(await applicationCount(opportunity)).toBe(1);
  });

  test('7.6.2 double submit', async ({ world }) => {
    const { community, O, M } = await yangonDevs(world);
    const opportunity = await post(O, community);
    const subject = `Application received: ${opportunity.title}`;

    const results = await Promise.all([
      apply(M, opportunity),
      apply(M, opportunity),
    ]);
    expect(statuses(results)).toEqual([201, 409]);
    expect(await applicationCount(opportunity)).toBe(1);
    await waitForEmail(M.email, subject);
    expect(await emailsTo(M.email, subject)).toBe(1);
  });

  test('7.6.3 email down', async ({ world }) => {
    const { community, O, M } = await yangonDevs(world);
    const opportunity = await post(O, community);
    await setEmailDown(true);

    const response = await apply(M, opportunity);
    expect(response.status(), await response.text()).toBe(201);
    expect((await applicationOf(opportunity, M))?.status).toBe('applied');
  });
});

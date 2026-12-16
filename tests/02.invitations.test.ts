// Steps mirror tests/guides/02.invitations.md; keep the numbers in sync.
import { gotoHydrated, uniqueEmail } from './support/auth';
import {
  accept,
  draft,
  emailsTo,
  expectError,
  setEmailDown,
  sql,
  waitForEmail,
  type Person,
  type World,
} from './support/companies';
import {
  addMember,
  addOrganizer,
  communityCard,
  createCommunity,
  expect,
  inviteToCommunity,
  membership,
  pendingInvitationId,
  personalSpace,
  test,
  type Community,
} from './support/communities';

const ORGANIZER_SUBJECT = 'invited to organize';
const MEMBER_SUBJECT = 'invited you to join';
const CARD_READY_SUBJECT = 'card is ready';

async function expireInvitation(invitationId: string) {
  await sql(
    `update invitation set expires_at = now() - interval '1 day' where id = $1`,
    [invitationId]
  );
}

async function invite(
  organizer: Person,
  community: Community,
  email: string,
  role: 'member' | 'volunteer' = 'member'
) {
  const response = await inviteToCommunity(organizer, community, email, role);
  expect(response.status(), await response.text()).toBe(201);
  return (await response.json()).id as string;
}

function cancel(organizer: Person, invitationId: string) {
  return organizer.api.patch(`/api/invitations/${invitationId}`, {
    data: { status: 'canceled' },
  });
}

async function joinToken(organizer: Person, community: Community) {
  const response = await organizer.api.get(
    `/api/organizations/${community.slug}/join-link`
  );
  expect(response.status()).toBe(200);
  return (await response.json()).url.split('/').pop() as string;
}

function joinByLink(person: Person, token: string) {
  return person.api.post(`/api/join-links/${token}/members`);
}

async function organizationCount(person: Person) {
  const response = await person.api.get('/api/me/organizations');
  return (await response.json()).items.length as number;
}

// ── Onboarding helpers ────────────────────────────────────────────────────

async function unclaimedCard(world: World) {
  const T = await world.thakhin();
  const response = await T.api.post('/api/admin/cards', { data: {} });
  expect(response.status(), await response.text()).toBe(201);
  return (await response.json()).id as string;
}

function createOnboarding(
  T: Person,
  email: string,
  cardId: string,
  overrides: Record<string, unknown> = {}
) {
  return T.api.post('/api/admin/onboarding-invitations', {
    data: {
      email,
      organizationName: 'Pat Space',
      cardId,
      subscriptionPlanCode: 'standard',
      amountMinor: 0,
      freeMonths: 3,
      expirationMinutes: 1440,
      sendNow: true,
      ...overrides,
    },
  });
}

async function onboarding(world: World, email: string) {
  const T = await world.thakhin();
  const cardId = await unclaimedCard(world);
  const response = await createOnboarding(T, email, cardId);
  expect(response.status(), await response.text()).toBe(201);
  const created = await response.json();
  return {
    T,
    cardId,
    id: created.id as string,
    organizationId: created.organizationId as string,
  };
}

function acceptOnboarding(person: Person, invitationId: string) {
  return person.api.patch(`/api/onboarding-invitations/${invitationId}`, {
    data: { status: 'accepted' },
  });
}

function cancelOnboarding(T: Person, invitationId: string) {
  return T.api.patch(`/api/admin/onboarding-invitations/${invitationId}`, {
    data: { status: 'canceled' },
  });
}

function editOnboarding(
  T: Person,
  invitationId: string,
  changes: Record<string, unknown>
) {
  return T.api.patch(`/api/admin/onboarding-invitations/${invitationId}`, {
    data: changes,
  });
}

async function invitationTerms(invitationId: string) {
  const [row] = await sql(
    `select status, subscription_plan_code, amount_minor, free_months,
       resend_count, expires_at from onboarding_invitation where id = $1`,
    [invitationId]
  );
  return row;
}

async function systemPaymentItem(invitationId: string) {
  const [item] = await sql(
    `select i.plan_code, i.amount_minor from subscription_payment_item i
     join subscription_payment p on p.id = i.payment_id
     where p.receipt_url = $1`,
    [`system:onboarding-invitation:${invitationId}`]
  );
  return item;
}

async function systemPayments(invitationId: string) {
  return sql(`select id from subscription_payment where receipt_url = $1`, [
    `system:onboarding-invitation:${invitationId}`,
  ]);
}

async function errorMessage(response: { json(): Promise<any> }) {
  const body = await response.json();
  return String(body.data?.message ?? body.message ?? body.statusMessage);
}

async function statuses(responses: { status(): number }[]) {
  return responses.map((response) => response.status()).sort();
}

test.describe('Part 2.1: Organizer invites (Thakhin)', () => {
  test('2.1.1 create a community with an organizer', async ({ world }) => {
    const T = await world.thakhin();
    const email = uniqueEmail('org');
    const response = await T.api.post('/api/admin/organizations', {
      data: {
        name: `Yangon Devs ${crypto.randomUUID().slice(0, 6)}`,
        type: 'community',
        ownerEmail: email,
      },
    });
    expect(response.status(), await response.text()).toBe(201);
    const created = await response.json();
    world.communityIds.push(created.id);
    expect(created.memberCount).toBe(0);
    await waitForEmail(email, ORGANIZER_SUBJECT);

    const [row] = await sql(
      `select role, status, expires_at from invitation where organization_id = $1`,
      [created.id]
    );
    expect(row).toMatchObject({ role: 'admin', status: 'pending' });
    const days = (row!.expires_at.getTime() - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(6.9);
    expect(days).toBeLessThan(7.1);
  });

  test('2.1.2 organizer accepts as a brand-new account', async ({ world }) => {
    const T = await world.thakhin();
    const email = uniqueEmail('org');
    const response = await T.api.post('/api/admin/organizations', {
      data: {
        name: `Yangon Devs ${crypto.randomUUID().slice(0, 6)}`,
        type: 'community',
        ownerEmail: email,
      },
    });
    const community = await response.json();
    world.communityIds.push(community.id);
    const invitationId = await pendingInvitationId(community, email);

    const O = await world.person('org', email);
    const accepted = await accept(O, invitationId);
    expect(accepted.status(), await accepted.text()).toBe(200);
    expect((await accepted.json()).redirectTo).toContain(community.slug);

    expect((await membership(community, O))?.role).toBe('admin');
    expect(await communityCard(community, O)).not.toBeNull();
    await personalSpace(O);
  });

  // 2.1.3: `addOrganizer` (support/communities.ts) runs this in every test with a second organizer.

  test('2.1.3a inviting the same organizer twice refreshes the invite', async ({
    world,
  }) => {
    const T = await world.thakhin();
    const { community } = await createCommunity(world);
    const email = uniqueEmail('org2');
    const path = `/api/admin/organizations/${community.id}/invitations`;

    const first = await (await T.api.post(path, { data: { email } })).json();
    await sql(
      `update invitation set expires_at = now() + interval '1 day' where id = $1`,
      [first.id]
    );
    const again = await T.api.post(path, { data: { email } });
    expect(again.status()).toBe(201);
    expect((await again.json()).id).toBe(first.id);

    const rows = await sql(
      `select expires_at from invitation where organization_id = $1 and email = $2 and status = 'pending'`,
      [community.id, email]
    );
    expect(rows).toHaveLength(1);
    expect(
      (rows[0]!.expires_at.getTime() - Date.now()) / 86_400_000
    ).toBeGreaterThan(6.9);
    await expect.poll(() => emailsTo(email, ORGANIZER_SUBJECT)).toBe(2);

    const O2 = await world.person('org2', email);
    expect((await accept(O2, first.id)).status()).toBe(200);
  });

  test('2.1.4 organizer invite to someone already in the community', async ({
    world,
  }) => {
    const T = await world.thakhin();
    const { community, O } = await createCommunity(world);
    const response = await T.api.post(
      `/api/admin/organizations/${community.id}/invitations`,
      {
        data: { email: O.email },
      }
    );
    await expectError(
      response,
      409,
      'This person is already a member of this community.'
    );
  });

  test('2.1.5 organizer invites only exist for communities', async ({
    world,
  }) => {
    const T = await world.thakhin();
    const company = await world.company();
    const response = await T.api.post(
      `/api/admin/organizations/${company.id}/invitations`,
      {
        data: { email: uniqueEmail('x') },
      }
    );
    await expectError(response, 409, 'Only communities have organizers.');
  });

  // 2.1.6 is covered by 2.2.12, which expires an organizer and a member invite.

  // 2.1.7 is covered by 2.2.6, which tries every kind of invite.
});

test.describe('Part 2.2: Member and volunteer invites (Organizer)', () => {
  test('2.2.1 invite a member', async ({ world }) => {
    const { community, O } = await createCommunity(world);
    const email = uniqueEmail('member');
    await invite(O, community, email);
    await waitForEmail(email, MEMBER_SUBJECT);
    const members = await (
      await O.api.get(`/api/organizations/${community.slug}/members`)
    ).json();
    expect(members.items).toContainEqual(
      expect.objectContaining({ email, status: 'pending', kind: 'invitation' })
    );
  });

  test('2.2.2 invite a volunteer', async ({ world }) => {
    const { community, O } = await createCommunity(world);
    const email = uniqueEmail('vol');
    await invite(O, community, email, 'volunteer');
    await waitForEmail(email, 'invited you to volunteer');
    const members = await (
      await O.api.get(`/api/organizations/${community.slug}/members`)
    ).json();
    expect(members.items).toContainEqual(
      expect.objectContaining({
        email,
        memberRole: 'volunteer',
        status: 'pending',
      })
    );
  });

  test('2.2.3 existing user accepts', async ({ world }) => {
    const { community, O } = await createCommunity(world);
    const M = await world.person('member');
    const space = await personalSpace(M);
    await sql(
      `insert into card (id, first_name, slug, position, phone, email, organization_id, user_id)
       values ($1, 'Mya', $1, 'Engineer', '091234567', $2, $3, $4)`,
      [`p${crypto.randomUUID().slice(0, 12)}`, M.email, space.id, M.userId]
    );
    const id = await invite(O, community, M.email);
    expect((await accept(M, id)).status()).toBe(200);

    expect((await membership(community, M))?.role).toBe('member');
    const [card] = await sql(
      `select first_name, position, phone from card where organization_id = $1 and user_id = $2`,
      [community.id, M.userId]
    );
    expect(card).toMatchObject({
      first_name: 'Mya',
      position: 'Engineer',
      phone: '091234567',
    });
    const personal = await sql(
      `select id from card where organization_id = $1`,
      [space.id]
    );
    expect(personal).toHaveLength(1);
  });

  test('2.2.4 new user accepts', async ({ world }) => {
    const { community, O } = await createCommunity(world);
    const email = uniqueEmail('new');
    const id = await invite(O, community, email);
    const N = await world.person('new', email);
    expect((await accept(N, id)).status()).toBe(200);
    expect((await membership(community, N))?.role).toBe('member');
    expect(await communityCard(community, N)).not.toBeNull();
    await personalSpace(N);
  });

  // 2.2.5: `addMember` accepts as a volunteer; 4.9.2 and 4.7.6 check what volunteers can open.

  test("2.2.6 wrong account sees a masked address and can't accept", async ({
    world,
  }) => {
    const T = await world.thakhin();
    const { community, O } = await createCommunity(world);
    const company = await world.company();
    const A = await world.person('admin');
    await world.hire(company, A, { role: 'admin' });
    const X = await world.person('outsider');

    const organizerEmail = uniqueEmail('org2');
    const organizerInvite = await T.api.post(
      `/api/admin/organizations/${community.id}/invitations`,
      { data: { email: organizerEmail } }
    );
    expect(organizerInvite.status()).toBe(201);
    const memberEmail = uniqueEmail('member');
    const companyEmail = uniqueEmail('m1');
    const companyInvite = await world.invite(company, draft(companyEmail));
    const invites: [string, string, Person][] = [
      [(await organizerInvite.json()).id, organizerEmail, O],
      [await invite(O, community, memberEmail), memberEmail, O],
      [companyInvite.invitationId, companyEmail, A],
    ];

    for (const [id, email, inviter] of invites) {
      const preview = await X.api.get(`/api/invitations/${id}`);
      expect(preview.status()).toBe(403);
      const message = await errorMessage(preview);
      expect(message).toContain('@test.local');
      expect(message).not.toContain(email);
      // Neither a stranger nor the person who sent it can accept for the invitee.
      for (const person of [X, inviter]) {
        await expectError(
          await accept(person, id),
          403,
          'Only the invitee can accept this invitation.'
        );
      }
    }
    const rows = await sql(`select status from invitation where id = any($1)`, [
      invites.map(([id]) => id),
    ]);
    expect(rows.map((row) => row.status)).toEqual([
      'pending',
      'pending',
      'pending',
    ]);
    expect(await membership(community, X)).toBeNull();
    expect((await world.card(company, companyInvite.id)).state).toBe('pending');
  });

  test("2.2.7 email case doesn't matter", async ({ world }) => {
    const { community, O } = await createCommunity(world);
    const email = uniqueEmail('case');
    const id = await invite(O, community, email.toUpperCase());
    const [row] = await sql(`select email from invitation where id = $1`, [id]);
    expect(row?.email).toBe(email);
    const person = await world.person('case', email);
    expect((await accept(person, id)).status()).toBe(200);
  });

  test('2.2.8 re-sending an invite replaces it', async ({ world }) => {
    const { community, O } = await createCommunity(world);
    const email = uniqueEmail('vol2');
    const first = await invite(O, community, email);
    const second = await invite(O, community, email);
    expect(second).toBe(first);
    const rows = await sql(
      `select id from invitation where organization_id = $1 and email = $2 and status = 'pending'`,
      [community.id, email]
    );
    expect(rows).toHaveLength(1);
    await expect.poll(() => emailsTo(email, MEMBER_SUBJECT)).toBe(2);
  });

  test('2.2.9 invite someone already in the community', async ({ world }) => {
    const { community, O } = await createCommunity(world);
    const M = await addMember(world, community, O, 'member');
    const before = await emailsTo(M.email, MEMBER_SUBJECT);
    const response = await inviteToCommunity(O, community, M.email);
    await expectError(response, 400, 'already in this community');
    expect(await emailsTo(M.email, MEMBER_SUBJECT)).toBe(before);
  });

  test("2.2.10 organizers can't grant Organizer", async ({ world }) => {
    const { community, O } = await createCommunity(world);
    const email = uniqueEmail('x');
    const response = await O.api.post(
      `/api/organizations/${community.slug}/invitations`,
      {
        data: { email, role: 'admin' },
      }
    );
    await expectError(response, 400);
    expect(JSON.stringify(await response.json())).toContain('role');
    expect(
      await sql(`select id from invitation where email = $1`, [email])
    ).toHaveLength(0);
  });

  test('2.2.11 cancel an invite', async ({ world }) => {
    const { community, O } = await createCommunity(world);
    const email = uniqueEmail('vol2');
    const id = await invite(O, community, email);
    const cancelled = await cancel(O, id);
    expect(cancelled.status()).toBe(200);
    const person = await world.person('vol2', email);
    expect(
      (await (await person.api.get(`/api/invitations/${id}`)).json()).status
    ).toBe('canceled');
    await expectError(await accept(person, id), 409);
  });

  test('2.2.12 expired invites', async ({ world }) => {
    const T = await world.thakhin();
    const { community, O } = await createCommunity(world);
    const memberEmail = uniqueEmail('late');
    const organizerEmail = uniqueEmail('lateorg');
    const memberInvite = await invite(O, community, memberEmail);
    const organizerInvite = (
      await (
        await T.api.post(
          `/api/admin/organizations/${community.id}/invitations`,
          { data: { email: organizerEmail } }
        )
      ).json()
    ).id;

    const people: Person[] = [];
    for (const [id, email] of [
      [memberInvite, memberEmail],
      [organizerInvite, organizerEmail],
    ] as const) {
      await expireInvitation(id);
      const person = await world.person('late', email);
      people.push(person);
      expect(
        (await (await person.api.get(`/api/invitations/${id}`)).json()).expired
      ).toBe(true);
      await expectError(
        await accept(person, id),
        409,
        'expired or was already processed'
      );
      expect(await membership(community, person)).toBeNull();
    }

    const fresh = await invite(O, community, memberEmail);
    expect((await accept(people[0]!, fresh)).status()).toBe(200);
  });

  test('2.2.13 accept twice', async ({ world }) => {
    const { community, O } = await createCommunity(world);
    const email = uniqueEmail('member');
    const id = await invite(O, community, email);
    const M = await world.person('member', email);
    expect((await accept(M, id)).status()).toBe(200);
    expect(
      (await (await M.api.get(`/api/invitations/${id}`)).json()).alreadyMember
    ).toBe(true);
    expect((await accept(M, id)).status()).toBe(200);
  });

  test('2.2.14 signed-out preview stays private', async ({ world }) => {
    const { community, O } = await createCommunity(world);
    const email = uniqueEmail('member');
    const id = await invite(O, community, email);
    const visitor = await world.anonymous();

    expect((await visitor.request.get(`/api/invitations/${id}`)).status()).toBe(
      401
    );
    const open = await visitor.request.get(`/api/public/invitations/${id}`);
    expect(await open.json()).toEqual({ email });

    expect((await cancel(O, id)).status()).toBe(200);
    expect(
      (await visitor.request.get(`/api/public/invitations/${id}`)).status()
    ).toBe(404);
  });
});

test.describe('Part 2.3: Only the invitee joins', () => {
  test('2.3.1 resend a pending invite', async ({ world }) => {
    test.slow();
    const { community, O } = await createCommunity(world);
    const email = uniqueEmail('later');
    await invite(O, community, email);
    const page = await O.context.newPage();
    await gotoHydrated(page, `/platform/${community.slug}/people`);
    await page
      .locator('tr', { hasText: email })
      .locator('button')
      .last()
      .click();
    await page.getByRole('menuitem', { name: 'Resend invite' }).click();
    await expect(page.getByText('Invite sent again').first()).toBeVisible();
    await expect.poll(() => emailsTo(email, MEMBER_SUBJECT)).toBe(2);
    const rows = await sql(
      `select id from invitation where organization_id = $1 and email = $2 and status = 'pending'`,
      [community.id, email]
    );
    expect(rows).toHaveLength(1);
  });

  // 2.3.2–2.3.4 are covered by 2.2.6 (inviters can't accept) and 2.2.12 (expired, sent again).

  test('2.3.5 organizer invites have no resend here', async ({ world }) => {
    test.slow();
    const T = await world.thakhin();
    const { community, O } = await createCommunity(world);
    const email = uniqueEmail('org2');
    await T.api.post(`/api/admin/organizations/${community.id}/invitations`, {
      data: { email },
    });
    const page = await O.context.newPage();
    await gotoHydrated(page, `/platform/${community.slug}/people`);
    await page
      .locator('tr', { hasText: email })
      .locator('button')
      .last()
      .click();
    await expect(page.getByRole('menuitem', { name: 'Cancel' })).toBeVisible();
    await expect(
      page.getByRole('menuitem', { name: 'Resend invite' })
    ).toHaveCount(0);
  });
});

test.describe('Part 2.4: Join links', () => {
  // 2.4.1 is covered by 4.11.8, which reads the link five times and gets one URL.

  test('2.4.2 preview signed out', async ({ world }) => {
    const { community, O } = await createCommunity(world);
    const token = await joinToken(O, community);
    const visitor = await world.anonymous();

    const html = await (
      await visitor.request.get(`/invite/community/join/${token}`)
    ).text();
    expect(html).toContain(community.name);

    const preview = await visitor.request.get(
      `/api/public/join-links/${token}`
    );
    const body = await preview.json();
    expect(body.alreadyMember).toBeNull();
    expect(body.organizationName).toBe(community.name);
    expect(JSON.stringify(body)).not.toContain(O.email);
  });

  test('2.4.3 join', async ({ world }) => {
    const { community, O } = await createCommunity(world);
    const X = await world.person('outsider');
    const joined = await joinByLink(X, await joinToken(O, community));
    expect(joined.status()).toBe(201);
    expect((await joined.json()).redirectTo).toBe(
      `/platform/${community.slug}`
    );
    expect((await membership(community, X))?.role).toBe('participant');
    expect(await communityCard(community, X)).not.toBeNull();
  });

  test('2.4.4 join again', async ({ world }) => {
    const { community, O } = await createCommunity(world);
    const X = await world.person('outsider');
    const token = await joinToken(O, community);
    expect((await joinByLink(X, token)).status()).toBe(201);
    const again = await joinByLink(X, token);
    expect(again.status()).toBe(200);
    expect((await again.json()).redirectTo).toBe(`/platform/${community.slug}`);
  });

  test('2.4.5 bad tokens', async ({ world }) => {
    const { O } = await createCommunity(world);
    const company = await world.company();
    const visitor = await world.anonymous();
    expect(
      (await visitor.request.get('/api/public/join-links/not-a-token')).status()
    ).toBe(404);
    expect(
      (await O.api.get(`/api/organizations/${company.slug}/join-link`)).status()
    ).toBe(404);
  });

  test('2.4.6 who can see the link', async ({ world }) => {
    const { community, O } = await createCommunity(world);
    const M = await addMember(world, community, O, 'member');
    const VOL = await addMember(world, community, O, 'vol', 'volunteer');
    const X = await world.person('outsider');
    const path = `/api/organizations/${community.slug}/join-link`;
    expect((await M.api.get(path)).status()).toBe(403);
    expect((await VOL.api.get(path)).status()).toBe(403);
    expect((await X.api.get(path)).status()).toBe(404);
  });

  test('2.4.7 a removed member rejoins', async ({ world }) => {
    const { community, O } = await createCommunity(world);
    const X = await world.person('outsider');
    const token = await joinToken(O, community);
    await joinByLink(X, token);
    const oldCard = (await communityCard(community, X))!;
    const removed = await O.api.delete(
      `/api/members/${(await membership(community, X))!.id}`
    );
    expect(removed.status()).toBe(204);

    expect((await joinByLink(X, token)).status()).toBe(201);
    const newCard = (await communityCard(community, X))!;
    expect(newCard.slug).not.toBe(oldCard.slug);
    const visitor = await world.anonymous();
    expect(
      (await visitor.request.get(`/api/public/cards/${oldCard.slug}`)).status()
    ).toBe(404);
  });

  test('2.4.8 join from the public community page', async ({ world }) => {
    const { community } = await createCommunity(world);
    const company = await world.company();
    const X = await world.person('outsider');
    const visitor = await world.anonymous();
    const joinPath = `/api/me/organizations/${community.slug}`;
    const isMember = async (person: { api: Person['api'] }) =>
      (
        await (
          await person.api.get(`/api/public/communities/${community.slug}`)
        ).json()
      ).viewer.isMember;

    const page = await visitor.newPage();
    await gotoHydrated(page, `/community/${community.slug}`);
    await page.getByRole('button', { name: 'Join Community' }).click();
    await expect(page).toHaveURL(
      `/sign-in?redirectTo=/community/${community.slug}`
    );
    expect((await visitor.request.put(joinPath)).status()).toBe(401);
    expect(await isMember(X)).toBe(false);

    // Only X's own click joins: opening the page (any URL) doesn't.
    const xPage = await X.context.newPage();
    await gotoHydrated(xPage, `/community/${community.slug}?join=1`);
    await expect(
      xPage.getByRole('button', { name: 'Join Community' })
    ).toBeVisible();
    expect(await membership(community, X)).toBeNull();

    const joined = await X.api.put(joinPath);
    expect(joined.status()).toBe(201);
    expect((await joined.json()).redirectTo).toBe(
      `/platform/${community.slug}`
    );
    expect((await membership(community, X))?.role).toBe('participant');
    expect(await communityCard(community, X)).not.toBeNull();
    expect(await isMember(X)).toBe(true);

    const again = await X.api.put(joinPath);
    expect(again.status()).toBe(200);
    const [counts] = await sql<{ members: number; cards: number }>(
      `select
         (select count(*)::int from member where organization_id = $1 and user_id = $2) as members,
         (select count(*)::int from card where organization_id = $1 and user_id = $2 and removed_at is null) as cards`,
      [community.id, X.userId]
    );
    expect(counts).toEqual({ members: 1, cards: 1 });

    const intoCompany = await X.api.put(
      `/api/me/organizations/${company.slug}`
    );
    expect(intoCompany.status()).toBe(404);
    const [companyMembership] = await sql(
      `select id from member where organization_id = $1 and user_id = $2`,
      [company.id, X.userId]
    );
    expect(companyMembership).toBeUndefined();
  });
});

test.describe('Part 2.5: Onboarding invites', () => {
  test('2.5.1 create and send', async ({ world }) => {
    const email = uniqueEmail('onboard');
    const { id, cardId, organizationId } = await onboarding(world, email);
    await waitForEmail(email, CARD_READY_SUBJECT);
    const [invitation] = await sql(
      `select status, resend_count from onboarding_invitation where id = $1`,
      [id]
    );
    expect(invitation).toMatchObject({ status: 'pending', resend_count: 1 });
    const [card] = await sql(`select organization_id from card where id = $1`, [
      cardId,
    ]);
    expect(card?.organization_id).toBe(organizationId);
    expect(
      await sql(`select id from member where organization_id = $1`, [
        organizationId,
      ])
    ).toHaveLength(0);
  });

  test('2.5.2 new user accepts', async ({ world }) => {
    const email = uniqueEmail('onboard');
    const { id, cardId, organizationId } = await onboarding(world, email);
    const P = await world.person('onboard', email);
    expect(await organizationCount(P)).toBe(0);

    const accepted = await acceptOnboarding(P, id);
    expect(accepted.status(), await accepted.text()).toBe(200);
    const [member] = await sql(
      `select role from member where organization_id = $1 and user_id = $2`,
      [organizationId, P.userId]
    );
    expect(member?.role).toBe('admin');
    const [card] = await sql(
      `select c.user_id, s.status, s.current_period_end_at from card c
       join card_subscription s on s.card_id = c.id where c.id = $1`,
      [cardId]
    );
    expect(card).toMatchObject({ user_id: P.userId, status: 'active' });
    const months =
      (card!.current_period_end_at.getTime() - Date.now()) / (30 * 86_400_000);
    expect(months).toBeGreaterThan(2.9);
    expect(months).toBeLessThan(3.2);
    expect(await systemPayments(id)).toHaveLength(1);
  });

  test('2.5.3 existing user accepts', async ({ world }) => {
    const M = await world.person('member');
    const space = await personalSpace(M);
    const { id, cardId, organizationId } = await onboarding(world, M.email);
    expect((await acceptOnboarding(M, id)).status()).toBe(200);
    const [card] = await sql(`select organization_id from card where id = $1`, [
      cardId,
    ]);
    expect(card?.organization_id).toBe(space.id);
    expect(
      await sql(`select id from organization where id = $1`, [organizationId])
    ).toHaveLength(0);
    const spaces = await sql(
      `select o.id from organization o join member m on m.organization_id = o.id
       where m.user_id = $1 and o.type = 'personal'`,
      [M.userId]
    );
    expect(spaces).toHaveLength(1);
  });

  test('2.5.4 wrong account', async ({ world }) => {
    const { id } = await onboarding(world, uniqueEmail('onboard'));
    const X = await world.person('outsider');
    await expectError(
      await X.api.get(`/api/onboarding-invitations/${id}`),
      403
    );
    await expectError(await acceptOnboarding(X, id), 403);
  });

  test('2.5.5 accept twice', async ({ world }) => {
    const email = uniqueEmail('onboard');
    const { id } = await onboarding(world, email);
    const P = await world.person('onboard', email);
    expect((await acceptOnboarding(P, id)).status()).toBe(200);
    await expectError(
      await acceptOnboarding(P, id),
      409,
      'Invitation has already been processed'
    );
    expect(await systemPayments(id)).toHaveLength(1);
  });

  test('2.5.6 expired, then resent', async ({ world }) => {
    const email = uniqueEmail('onboard');
    const { T, id } = await onboarding(world, email);
    await sql(
      `update onboarding_invitation set expires_at = now() - interval '1 minute' where id = $1`,
      [id]
    );
    const P = await world.person('onboard', email);
    await expectError(
      await acceptOnboarding(P, id),
      409,
      'Invitation has expired'
    );

    const resent = await T.api.post(
      `/api/admin/onboarding-invitations/${id}/deliveries`
    );
    expect(resent.status()).toBe(201);
    expect((await resent.json()).resendCount).toBe(2);
    expect((await acceptOnboarding(P, id)).status()).toBe(200);
  });

  test('2.5.7 cancel', async ({ world }) => {
    const { T, id, cardId, organizationId } = await onboarding(
      world,
      uniqueEmail('onboard')
    );
    expect((await cancelOnboarding(T, id)).status()).toBe(200);
    const [card] = await sql(
      `select organization_id, user_id from card where id = $1`,
      [cardId]
    );
    expect(card).toMatchObject({
      organization_id: process.env.PLACEHOLDER_ORGANIZATION_ID,
      user_id: null,
    });
    expect(
      await sql(`select id from organization where id = $1`, [organizationId])
    ).toHaveLength(0);

    const email = uniqueEmail('onboard');
    const accepted = await onboarding(world, email);
    const P = await world.person('onboard', email);
    await acceptOnboarding(P, accepted.id);
    await expectError(
      await cancelOnboarding(T, accepted.id),
      409,
      'Only pending invitations can be cancelled.'
    );
  });

  test('2.5.8 one open invite per card', async ({ world }) => {
    const { T, cardId } = await onboarding(world, uniqueEmail('onboard'));
    await expectError(
      await createOnboarding(T, uniqueEmail('other'), cardId),
      409,
      'Card already has an active onboarding invitation'
    );

    const email = uniqueEmail('onboard');
    const claimed = await onboarding(world, email);
    const P = await world.person('onboard', email);
    await acceptOnboarding(P, claimed.id);
    await expectError(
      await createOnboarding(T, uniqueEmail('other'), claimed.cardId),
      409,
      'Selected card is already linked to a user'
    );

    await expectError(
      await createOnboarding(
        T,
        uniqueEmail('other'),
        await unclaimedCard(world),
        {
          subscriptionPlanCode: 'no-such-plan',
        }
      ),
      409,
      'Selected subscription plan is invalid'
    );
  });

  test('2.5.9 validation', async ({ world }) => {
    const T = await world.thakhin();
    const cardId = await unclaimedCard(world);
    for (const overrides of [
      { freeMonths: 0 },
      { freeMonths: 121 },
      { freeMonths: -1 },
      { expirationMinutes: 0 },
      { expirationMinutes: 60 * 24 * 90 + 1 },
      { organizationName: 'P' },
      { amountMinor: -1 },
      { amountMinor: 1.5 },
    ]) {
      const response = await createOnboarding(
        T,
        uniqueEmail('v'),
        cardId,
        overrides
      );
      expect(response.status(), JSON.stringify(overrides)).toBe(400);
    }
  });

  // 2.5.10 is part of 2.5.9.

  test('2.5.12 cancelled or expired invite for a new user', async ({
    world,
  }) => {
    test.slow();
    const email = uniqueEmail('n2');
    const { T, id } = await onboarding(world, email);
    const N2 = await world.person('n2', email);
    expect((await cancelOnboarding(T, id)).status()).toBe(200);
    expect(await organizationCount(N2)).toBe(0);

    const page = await N2.context.newPage();
    await gotoHydrated(page, '/platform');
    await expect(page.getByText('Workspace unavailable')).toBeVisible();
    await expect(
      page.getByText('No organization is linked to your account yet.', {
        exact: false,
      })
    ).toBeVisible();

    const second = await onboarding(world, email);
    await sql(
      `update onboarding_invitation set expires_at = now() - interval '1 minute' where id = $1`,
      [second.id]
    );
    await gotoHydrated(page, `/invite/card/${second.id}`);
    await expect(page.getByText('This invitation has expired.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'View cards' })).toHaveCount(
      0
    );

    expect(
      (
        await second.T.api.post(
          `/api/admin/onboarding-invitations/${second.id}/deliveries`
        )
      ).status()
    ).toBe(201);
    expect((await acceptOnboarding(N2, second.id)).status()).toBe(200);
    expect(await organizationCount(N2)).toBe(1);
  });

  test('2.5.13 edit a pending invite', async ({ world }) => {
    const email = uniqueEmail('onboard');
    const { T, id, cardId } = await onboarding(world, email);
    await waitForEmail(email, CARD_READY_SUBJECT);
    const before = await invitationTerms(id);

    const edited = await editOnboarding(T, id, {
      subscriptionPlanCode: 'premium',
      amountMinor: 150000,
      freeMonths: 6,
    });
    expect(edited.status(), await edited.text()).toBe(200);
    expect(await edited.json()).toMatchObject({
      id,
      status: 'pending',
      planCode: 'premium',
      planName: 'Premium',
      amountMinor: 150000,
      freeMonths: 6,
    });

    // A partial edit changes only what it names.
    const partial = await editOnboarding(T, id, { freeMonths: 5 });
    expect(partial.status(), await partial.text()).toBe(200);
    const after = await invitationTerms(id);
    expect(after).toMatchObject({
      status: 'pending',
      subscription_plan_code: 'premium',
      amount_minor: 150000,
      free_months: 5,
      resend_count: before!.resend_count,
    });
    expect(after!.expires_at.getTime()).toBe(before!.expires_at.getTime());
    expect(await emailsTo(email, CARD_READY_SUBJECT)).toBe(1);

    const P = await world.person('onboard', email);
    const preview = await P.api.get(`/api/onboarding-invitations/${id}`);
    expect(preview.status()).toBe(200);
    expect(await preview.json()).toMatchObject({
      planName: 'Premium',
      freeMonths: 5,
    });

    expect((await acceptOnboarding(P, id)).status()).toBe(200);
    expect(await systemPaymentItem(id)).toMatchObject({
      plan_code: 'premium',
      amount_minor: 150000,
    });
    const [subscription] = await sql(
      `select plan_code, current_period_end_at from card_subscription where card_id = $1`,
      [cardId]
    );
    expect(subscription?.plan_code).toBe('premium');
    const months =
      (subscription!.current_period_end_at.getTime() - Date.now()) /
      (30 * 86_400_000);
    expect(months).toBeGreaterThan(4.9);
    expect(months).toBeLessThan(5.2);
  });

  test('2.5.14 only pending invites can be edited', async ({ world }) => {
    const email = uniqueEmail('onboard');
    const accepted = await onboarding(world, email);
    const P = await world.person('onboard', email);
    expect((await acceptOnboarding(P, accepted.id)).status()).toBe(200);
    await expectError(
      await editOnboarding(accepted.T, accepted.id, { freeMonths: 9 }),
      409,
      'Only pending invitations can be edited.'
    );
    expect(await invitationTerms(accepted.id)).toMatchObject({
      status: 'accepted',
      free_months: 3,
    });
    expect(await systemPaymentItem(accepted.id)).toMatchObject({
      plan_code: 'standard',
      amount_minor: 0,
    });

    const cancelled = await onboarding(world, uniqueEmail('onboard'));
    expect((await cancelOnboarding(cancelled.T, cancelled.id)).status()).toBe(
      200
    );
    await expectError(
      await editOnboarding(cancelled.T, cancelled.id, { freeMonths: 9 }),
      409,
      'Only pending invitations can be edited.'
    );
    expect(await invitationTerms(cancelled.id)).toMatchObject({
      status: 'cancelled',
      free_months: 3,
    });

    // Still pending, so Thakhin can fix it before resending (2.5.6).
    const expired = await onboarding(world, uniqueEmail('onboard'));
    await sql(
      `update onboarding_invitation set expires_at = now() - interval '1 minute' where id = $1`,
      [expired.id]
    );
    expect(
      (await editOnboarding(expired.T, expired.id, { freeMonths: 9 })).status()
    ).toBe(200);
    expect((await invitationTerms(expired.id))?.free_months).toBe(9);

    await expectError(
      await editOnboarding(expired.T, 'no-such-invitation', { freeMonths: 9 }),
      404
    );
  });

  test('2.5.15 edit validation', async ({ world }) => {
    const email = uniqueEmail('onboard');
    const { T, id, cardId } = await onboarding(world, email);
    for (const body of [
      { freeMonths: 0 },
      { freeMonths: 121 },
      { amountMinor: -1 },
      { amountMinor: 1.5 },
      { email: uniqueEmail('other') },
      { cardId: 'another-card' },
      { expirationMinutes: 10 },
      { status: 'accepted' },
      { status: 'canceled', freeMonths: 9 },
    ]) {
      const response = await editOnboarding(T, id, body);
      expect(response.status(), JSON.stringify(body)).toBe(400);
    }

    await expectError(
      await editOnboarding(T, id, { subscriptionPlanCode: 'no-such-plan' }),
      409,
      'Selected subscription plan is invalid'
    );
    const retired = `retired-${crypto.randomUUID().slice(0, 8)}`;
    await sql(
      `insert into subscription_plan (id, code, name, price_minor, is_active)
       values ($1, $1, 'Retired', 1000, false)`,
      [retired]
    );
    await expectError(
      await editOnboarding(T, id, {
        subscriptionPlanCode: retired,
        freeMonths: 9,
      }),
      409,
      'Selected subscription plan is invalid'
    );

    expect(await invitationTerms(id)).toMatchObject({
      status: 'pending',
      subscription_plan_code: 'standard',
      amount_minor: 0,
      free_months: 3,
    });
    const [invitation] = await sql(
      `select email, card_id from onboarding_invitation where id = $1`,
      [id]
    );
    expect(invitation).toMatchObject({
      email: email.toLowerCase(),
      card_id: cardId,
    });
  });

  test('2.5.16 edit from the Thakhin table', async ({ world }) => {
    test.slow();
    const email = uniqueEmail('onboard');
    const { T, id } = await onboarding(world, email);
    const page = await T.context.newPage();
    await gotoHydrated(page, '/thakhin/invitations');
    await page.getByPlaceholder('Search email, org, or card').fill(email);
    await page
      .locator('tr', { hasText: email })
      .getByRole('button', { name: 'Open menu' })
      .click();
    await page.getByRole('menuitem', { name: 'Edit', exact: true }).click();

    const panel = page.getByRole('dialog');
    const amount = panel.getByLabel('Amount', { exact: true });
    const freeMonths = panel.getByLabel('Free Months', { exact: true });
    // Opening the editor keeps the saved amount instead of the plan price.
    await expect(amount).toHaveValue('0');
    await expect(freeMonths).toHaveValue('3');

    await panel.getByRole('combobox').click();
    await page.getByRole('option', { name: 'Premium', exact: true }).click();
    await expect(amount).toHaveValue('150000');
    await freeMonths.fill('6');
    await panel.getByRole('button', { name: 'Save Changes' }).click();
    await expect(page.getByText('Invitation updated').first()).toBeVisible();

    expect(await invitationTerms(id)).toMatchObject({
      status: 'pending',
      subscription_plan_code: 'premium',
      amount_minor: 150000,
      free_months: 6,
    });
  });
});

test.describe('Part 2.6: Company card invites', () => {
  test('2.6.1 company invite and community invite for the same person', async ({
    world,
  }) => {
    const { community, O } = await createCommunity(world);
    const company = await world.company();
    const M = await world.person('member');
    const companyInvite = await world.invite(company, draft(M));
    const communityInvite = await invite(O, community, M.email);

    expect((await accept(M, communityInvite)).status()).toBe(200);
    expect((await accept(M, companyInvite.invitationId)).status()).toBe(200);
    expect(await membership(community, M)).not.toBeNull();
    expect((await world.card(company, companyInvite.id)).userId).toBe(M.userId);
  });

  // 2.6.2 is covered by 2.2.6.
});

test.describe('Part 2.7: Access checks (API)', () => {
  test('2.7.1 signed out', async ({ world }) => {
    const { community, O } = await createCommunity(world);
    const id = await invite(O, community, uniqueEmail('m'));
    const token = await joinToken(O, community);
    const visitor = (await world.anonymous()).request;
    expect((await visitor.get(`/api/invitations/${id}`)).status()).toBe(401);
    expect(
      (
        await visitor.patch(`/api/invitations/${id}`, {
          data: { status: 'accepted' },
        })
      ).status()
    ).toBe(401);
    expect(
      (await visitor.post(`/api/join-links/${token}/members`)).status()
    ).toBe(401);
    expect(
      (await visitor.get('/api/onboarding-invitations/any')).status()
    ).toBe(401);
    expect(
      (
        await visitor.post(`/api/organizations/${community.slug}/invitations`, {
          data: { email: 'a@b.co' },
        })
      ).status()
    ).toBe(401);
    expect(
      (
        await visitor.post(
          `/api/admin/organizations/${community.id}/invitations`,
          { data: { email: 'a@b.co' } }
        )
      ).status()
    ).toBe(404);
  });

  test('2.7.2 member and volunteer', async ({ world }) => {
    const { community, O } = await createCommunity(world);
    const pending = await invite(O, community, uniqueEmail('p'));
    for (const role of ['member', 'volunteer'] as const) {
      const person = await addMember(world, community, O, role, role);
      expect(
        (await inviteToCommunity(person, community, uniqueEmail('x'))).status()
      ).toBe(403);
      expect((await cancel(person, pending)).status()).toBe(403);
      const self = (await membership(community, person))!;
      expect(
        (
          await person.api.patch(`/api/members/${self.id}`, {
            data: { role: 'volunteer' },
          })
        ).status()
      ).toBe(403);
    }
  });

  test('2.7.3 organizer of another community', async ({ world }) => {
    const { O } = await createCommunity(world);
    const beta = await createCommunity(world);
    const betaInvite = await invite(beta.O, beta.community, uniqueEmail('b'));
    expect(
      (await inviteToCommunity(O, beta.community, uniqueEmail('x'))).status()
    ).toBe(404);
    expect((await cancel(O, betaInvite)).status()).toBe(404);
  });

  test("2.7.4 organizer can't escalate", async ({ world }) => {
    // Changing a role to or from Organizer is 4.2.2; this is the better-auth side door.
    const { community, O } = await createCommunity(world);
    const email = uniqueEmail('x');
    const bypass = await O.api.post('/api/auth/organization/invite-member', {
      data: { email, role: 'admin', organizationId: community.id },
    });
    expect(bypass.status()).toBe(404);
    expect(
      await sql(`select id from invitation where email = $1`, [email])
    ).toHaveLength(0);
  });

  test('2.7.5 personal and company workspaces have no email invites', async ({
    world,
  }) => {
    const A = await world.person('alice');
    const space = await personalSpace(A);
    await expectError(
      await A.api.post(`/api/organizations/${space.slug}/invitations`, {
        data: { email: uniqueEmail('x') },
      }),
      403,
      'This is only available for community organizations.'
    );
    const company = await world.company();
    const admin = await world.person('admin');
    await world.hire(company, admin, { role: 'admin' });
    await expectError(
      await admin.api.post(`/api/organizations/${company.slug}/invitations`, {
        data: { email: uniqueEmail('x') },
      }),
      403
    );
  });

  test('2.7.6 onboarding admin routes', async ({ world }) => {
    const { id } = await onboarding(world, uniqueEmail('onboard'));
    const M = await world.person('member');
    expect(
      (await M.api.get('/api/admin/onboarding-invitations')).status()
    ).toBe(404);
    expect(
      (
        await M.api.post(`/api/admin/onboarding-invitations/${id}/deliveries`)
      ).status()
    ).toBe(404);
    expect((await cancelOnboarding(M, id)).status()).toBe(404);
    expect((await editOnboarding(M, id, { freeMonths: 9 })).status()).toBe(404);
    expect((await invitationTerms(id))?.free_months).toBe(3);
  });
});

test.describe('Part 2.8: Reliability (API)', () => {
  test('2.8.1 accept a community invite in two tabs at once', async ({
    world,
  }) => {
    const { community, O } = await createCommunity(world);
    const email = uniqueEmail('member');
    const id = await invite(O, community, email);
    const M = await world.person('member', email);
    const results = await Promise.all([accept(M, id), accept(M, id)]);
    for (const status of await statuses(results))
      expect([200, 409]).toContain(status);
    expect(results.some((result) => result.status() === 200)).toBe(true);
    const [counts] = await sql(
      `select (select count(*)::int from member where organization_id = $1 and user_id = $2) as members,
              (select count(*)::int from card where organization_id = $1 and user_id = $2) as cards`,
      [community.id, M.userId]
    );
    expect(counts).toEqual({ members: 1, cards: 1 });
  });

  test('2.8.2 join link double-click', async ({ world }) => {
    const { community, O } = await createCommunity(world);
    const X = await world.person('outsider');
    const token = await joinToken(O, community);
    const results = await Promise.all([
      joinByLink(X, token),
      joinByLink(X, token),
    ]);
    for (const status of await statuses(results))
      expect([200, 201]).toContain(status);
  });

  test('2.8.3 join link and email invite at once', async ({ world }) => {
    const { community, O } = await createCommunity(world);
    const email = uniqueEmail('outsider');
    const id = await invite(O, community, email);
    const X = await world.person('outsider', email);
    const token = await joinToken(O, community);
    const results = await Promise.all([accept(X, id), joinByLink(X, token)]);
    for (const status of await statuses(results))
      expect([200, 201, 409]).toContain(status);
    expect((await membership(community, X))?.role).toBe('member');
  });

  test('2.8.4 cancel while the invitee accepts', async ({ world }) => {
    const { community, O } = await createCommunity(world);
    const email = uniqueEmail('vol2');
    const id = await invite(O, community, email);
    const person = await world.person('vol2', email);
    const [accepted, cancelled] = await Promise.all([
      accept(person, id),
      cancel(O, id),
    ]);
    const isMember = Boolean(await membership(community, person));
    if (isMember) {
      expect(accepted.status()).toBe(200);
      expect([200, 409]).toContain(cancelled.status());
    } else {
      expect(cancelled.status()).toBe(200);
      expect(accepted.status()).toBe(409);
    }
  });

  test('2.8.5 onboarding accept twice at once', async ({ world }) => {
    const email = uniqueEmail('onboard');
    const { id } = await onboarding(world, email);
    const P = await world.person('onboard', email);
    const results = await Promise.all([
      acceptOnboarding(P, id),
      acceptOnboarding(P, id),
    ]);
    expect(await statuses(results)).toEqual([200, 409]);
    expect(await systemPayments(id)).toHaveLength(1);
  });

  test('2.8.6 create two onboarding invites for one card at once', async ({
    world,
  }) => {
    const T = await world.thakhin();
    const cardId = await unclaimedCard(world);
    const results = await Promise.all([
      createOnboarding(T, uniqueEmail('a'), cardId, { sendNow: false }),
      createOnboarding(T, uniqueEmail('b'), cardId, { sendNow: false }),
    ]);
    expect(await statuses(results)).toEqual([201, 409]);
    const pending = await sql(
      `select id from onboarding_invitation where card_id = $1 and status = 'pending'`,
      [cardId]
    );
    expect(pending).toHaveLength(1);
  });

  test('2.8.6a cancel while the invitee accepts (onboarding)', async ({
    world,
  }) => {
    const email = uniqueEmail('onboard');
    const { T, id, cardId } = await onboarding(world, email);
    const P = await world.person('onboard', email);
    const [accepted, cancelled] = await Promise.all([
      acceptOnboarding(P, id),
      cancelOnboarding(T, id),
    ]);
    expect(await statuses([accepted, cancelled])).toContain(409);
    const [card] = await sql(
      `select c.user_id, o.id as organization_id from card c
       left join organization o on o.id = c.organization_id where c.id = $1`,
      [cardId]
    );
    expect(
      card?.organization_id,
      'card points at a deleted workspace'
    ).toBeTruthy();
    if (accepted.status() === 200) expect(card?.user_id).toBe(P.userId);
    else expect(card?.user_id).toBeNull();
  });

  test('2.8.6b edit while the invitee accepts (onboarding)', async ({
    world,
  }) => {
    const email = uniqueEmail('onboard');
    const { T, id } = await onboarding(world, email);
    const P = await world.person('onboard', email);
    const [accepted, edited] = await Promise.all([
      acceptOnboarding(P, id),
      editOnboarding(T, id, {
        subscriptionPlanCode: 'premium',
        amountMinor: 150000,
      }),
    ]);
    expect(accepted.status(), await accepted.text()).toBe(200);
    const item = await systemPaymentItem(id);
    if (edited.status() === 200) {
      expect(item).toMatchObject({
        plan_code: 'premium',
        amount_minor: 150000,
      });
    } else {
      await expectError(edited, 409, 'Only pending invitations can be edited.');
      expect(item).toMatchObject({ plan_code: 'standard', amount_minor: 0 });
    }
    expect((await invitationTerms(id))?.subscription_plan_code).toBe(
      item?.plan_code
    );
  });

  test('2.8.7 email is down', async ({ world }) => {
    const T = await world.thakhin();
    const { community, O } = await createCommunity(world);
    await setEmailDown(true);
    try {
      const organizerEmail = uniqueEmail('org2');
      const organizer = await T.api.post(
        `/api/admin/organizations/${community.id}/invitations`,
        {
          data: { email: organizerEmail },
        }
      );
      expect(organizer.status()).toBe(201);

      const memberEmail = uniqueEmail('member');
      expect(
        (await inviteToCommunity(O, community, memberEmail)).status()
      ).toBe(201);
      await pendingInvitationId(community, memberEmail);
      expect(await emailsTo(memberEmail)).toBe(0);

      const cardId = await unclaimedCard(world);
      const onboardEmail = uniqueEmail('onboard');
      await expectError(
        await createOnboarding(T, onboardEmail, cardId),
        502,
        'The invitation email could not be sent.'
      );
      const [pending] = await sql(
        `select id, resend_count from onboarding_invitation where card_id = $1 and status = 'pending'`,
        [cardId]
      );
      expect(pending?.resend_count).toBe(0);
      await expectError(
        await createOnboarding(T, onboardEmail, cardId),
        409,
        'Card already has an active onboarding invitation'
      );

      await setEmailDown(false);
      expect(
        (
          await T.api.post(
            `/api/admin/organizations/${community.id}/invitations`,
            { data: { email: organizerEmail } }
          )
        ).status()
      ).toBe(201);
      await waitForEmail(organizerEmail, ORGANIZER_SUBJECT);
      expect(
        (await inviteToCommunity(O, community, memberEmail)).status()
      ).toBe(201);
      await waitForEmail(memberEmail, MEMBER_SUBJECT);
      expect(
        (
          await T.api.post(
            `/api/admin/onboarding-invitations/${pending!.id}/deliveries`
          )
        ).status()
      ).toBe(201);
      await waitForEmail(onboardEmail, CARD_READY_SUBJECT);
    } finally {
      await setEmailDown(false);
    }
  });
});

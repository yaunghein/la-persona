// Steps mirror tests/guides/04.communities.md; keep the numbers in sync.
import { gotoHydrated, uniqueEmail } from './support/auth';
import {
  accept,
  auditRows,
  emailsTo,
  expectError,
  givePersonalCard,
  latestEmail,
  latestEmailHtml,
  robotsMeta,
  setEmailDown,
  sql,
  waitForEmail,
  type Person,
  type World,
} from './support/companies';
import {
  addMember,
  addOrganizer,
  checkIn,
  communityCard,
  createCommunity,
  createEvent,
  expect,
  inviteToCommunity,
  membership,
  register,
  scheduleEvent,
  test,
  type Community,
} from './support/communities';

/** Yangon Devs with an organizer, a member and a volunteer. */
async function yangonDevs(world: World) {
  const { community, O } = await createCommunity(world);
  const M = await addMember(world, community, O, 'member');
  const VOL = await addMember(world, community, O, 'vol', 'volunteer');
  return { community, O, M, VOL };
}

function removeMember(actor: Person, memberId: string) {
  return actor.api.delete(`/api/members/${memberId}`);
}

function quit(person: Person, community: Community) {
  return person.api.delete(`/api/me/organizations/${community.slug}`);
}

function exchangeByForm(world: World, slug: string, name = 'Walk In') {
  return world.anonymous().then((visitor) =>
    visitor.request.post(`/api/public/cards/${slug}/contact-exchanges`, {
      data: {
        mode: 'form',
        name,
        email: uniqueEmail('walkin'),
        phone: '91234567',
      },
    })
  );
}

async function contactsOf(person: Person, path = '/api/me/contacts') {
  const response = await person.api.get(`${path}?limit=100`);
  expect(response.status()).toBe(200);
  return (await response.json()).items as {
    id: string;
    name: string;
    card: { id: string } | null;
  }[];
}

function broadcast(
  person: Person,
  eventId: string,
  kind: 'reminder' | 'after_event'
) {
  return person.api.post(`/api/events/${eventId}/broadcasts`, {
    data: { kind },
  });
}

async function registrationOf(eventId: string, person: Person) {
  const [row] = await sql(
    `select id, status, checked_in_at, source from event_registration where event_id = $1 and user_id = $2`,
    [eventId, person.userId]
  );
  return row ?? null;
}

async function statuses(responses: { status(): number }[]) {
  return responses.map((response) => response.status()).sort();
}

test.describe('Part 4.1: Thakhin setup', () => {
  test('4.1.1 branding', async ({ world }) => {
    const T = await world.thakhin();
    const { community } = await createCommunity(world);
    const base = { name: community.name, slug: community.slug };
    const saved = await T.api.patch(
      `/api/admin/organizations/${community.id}`,
      {
        data: {
          ...base,
          description: '<p>Builders</p>',
          splineUrl: 'https://prod.spline.design/y/scene.splinecode',
        },
      }
    );
    expect(saved.status(), await saved.text()).toBe(200);
    const about = await (
      await T.api.get(`/api/admin/organizations/${community.id}`)
    ).json();
    expect(about.community.description).toBe('<p>Builders</p>');
    await expectError(
      await T.api.patch(`/api/admin/organizations/${community.id}`, {
        data: { ...base, splineUrl: 'http://foo' },
      }),
      400
    );
  });

  test('4.1.2 rich text is sanitized', async ({ world }) => {
    const T = await world.thakhin();
    const { community } = await createCommunity(world);
    const description =
      '<p>Hi</p><script>alert(1)</script><img src=x onerror=alert(1)><a href="javascript:alert(1)">x</a>';
    await T.api.patch(`/api/admin/organizations/${community.id}`, {
      data: { name: community.name, slug: community.slug, description },
    });
    const visitor = await world.anonymous();
    const shown = await (
      await visitor.request.get(`/api/public/communities/${community.slug}`)
    ).json();
    expect(shown.description).toContain('<p>Hi</p>');
    expect(shown.description).not.toMatch(/<script|onerror|javascript:/i);
  });

  // test.skip('4.1.3 brand assets (needs S3)', () => {});

  test('4.1.4 apply to member cards', async ({ world }) => {
    const T = await world.thakhin();
    const { community, M } = await yangonDevs(world);
    const spline = 'https://prod.spline.design/new/scene.splinecode';
    const saved = await T.api.patch(
      `/api/admin/organizations/${community.id}`,
      {
        data: {
          name: community.name,
          slug: community.slug,
          splineUrl: spline,
          applyToMemberCards: true,
        },
      }
    );
    expect((await saved.json()).cardsUpdated).toBeGreaterThan(0);
    const [card] = await sql(`select spline_url from card where id = $1`, [
      (await communityCard(community, M))!.id,
    ]);
    expect(card?.spline_url).toBe(spline);
  });

  test('4.1.5 delete rules', async ({ world }) => {
    const T = await world.thakhin();
    const { community, O } = await createCommunity(world);
    await expectError(
      await T.api.delete(`/api/admin/organizations/${community.id}`),
      409,
      "Remove this organization's cards before deleting it."
    );
    expect(
      (await O.api.delete(`/api/admin/organizations/${community.id}`)).status()
    ).toBe(404);
  });

  test('4.1.6 background theme', async ({ world }) => {
    const T = await world.thakhin();
    const { community, O, M } = await yangonDevs(world);
    const save = (data: Record<string, unknown>) =>
      T.api.patch(`/api/admin/organizations/${community.id}`, {
        data: { name: community.name, slug: community.slug, ...data },
      });
    const themeOf = async (person: Person) => {
      const [row] = await sql(
        `select background_theme from card where id = $1`,
        [(await communityCard(community, person))!.id]
      );
      return row?.background_theme;
    };

    const saved = await save({ backgroundTheme: 'light' });
    expect(saved.status(), await saved.text()).toBe(200);
    expect(await themeOf(M)).toBe('dark');
    const detail = await (
      await T.api.get(`/api/admin/organizations/${community.id}`)
    ).json();
    expect(detail.community.backgroundTheme).toBe('light');

    const newcomer = await addMember(world, community, O, 'newcomer');
    expect(await themeOf(newcomer)).toBe('light');

    await save({ backgroundTheme: 'light', applyToMemberCards: true });
    expect(await themeOf(M)).toBe('light');
  });
});

test.describe('Part 4.2: Roles and members', () => {
  test('4.2.1 members list', async ({ world }) => {
    const { community, O } = await yangonDevs(world);
    const list = await (
      await O.api.get(`/api/organizations/${community.slug}/members`)
    ).json();
    const roles = list.items
      .map((item: { memberRole: string }) => item.memberRole)
      .sort();
    expect(roles).toEqual(['admin', 'member', 'volunteer']);
    const csv = await (
      await O.api.get(`/api/organizations/${community.slug}/members`, {
        headers: { accept: 'text/csv' },
      })
    ).text();
    expect(csv.split('\n')[0]!.replaceAll('"', '')).toContain(
      'Name,Email,Phone,Job title,Company,Role,Status,Joined,LinkedIn'
    );
    expect(csv).toContain('Organizer');
  });

  test('4.2.2 change roles', async ({ world }) => {
    const { community, O, M } = await yangonDevs(world);
    const O2 = await addOrganizer(world, community);
    const m = (await membership(community, M))!;
    expect(
      (
        await O.api.patch(`/api/members/${m.id}`, {
          data: { role: 'volunteer' },
        })
      ).status()
    ).toBe(200);
    expect((await membership(community, M))?.role).toBe('volunteer');
    expect(
      (
        await O.api.patch(`/api/members/${m.id}`, { data: { role: 'member' } })
      ).status()
    ).toBe(200);
    await expectError(
      await O.api.patch(
        `/api/members/${(await membership(community, O2))!.id}`,
        { data: { role: 'member' } }
      ),
      403,
      'The organizer role cannot be changed here.'
    );
    await expectError(
      await O.api.patch(`/api/members/${m.id}`, { data: { role: 'admin' } }),
      400
    );
  });

  test('4.2.3 remove a member keeps their contacts', async ({ world }) => {
    const { community, O, M } = await yangonDevs(world);
    const card = (await communityCard(community, M))!;
    const event = await createEvent(O, community);
    expect((await register(M, event.id)).status()).toBe(201);
    expect(
      (await exchangeByForm(world, card.slug, 'Met At Meetup')).status()
    ).toBe(201);

    expect(
      (await removeMember(O, (await membership(community, M))!.id)).status()
    ).toBe(204);
    expect(await membership(community, M)).toBeNull();
    expect(await registrationOf(event.id, M)).toBeNull();
    const page = await M.context.newPage();
    await page.goto(`/platform/${community.slug}/events`);
    await expect(page).toHaveURL(`/community/${community.slug}`);
    await expect(
      page.getByRole('button', { name: 'Join Community' })
    ).toBeVisible();
    const [row] = await sql(
      `select removed_at, user_id from card where id = $1`,
      [card.id]
    );
    expect(row?.removed_at).not.toBeNull();
    expect(row?.user_id).toBe(M.userId);
    const visitor = await world.anonymous();
    expect(
      (await visitor.request.get(`/api/public/cards/${card.slug}`)).status()
    ).toBe(404);

    const organizerView = await contactsOf(
      O,
      `/api/organizations/${community.slug}/contacts`
    );
    expect(organizerView.map((item) => item.name)).toContain('Met At Meetup');
    const mine = (await contactsOf(M)).find(
      (item) => item.name === 'Met At Meetup'
    );
    expect(mine, 'the former member keeps the contact').toBeTruthy();
    expect(
      (
        await M.api.patch(`/api/contacts/${mine!.id}`, {
          data: { note: 'kept' },
        })
      ).status()
    ).toBe(200);
    await expectError(
      await M.api.patch(`/api/contacts/${mine!.id}`, {
        data: { eventId: event.id },
      }),
      400,
      'Choose an event you registered for.'
    );
    expect((await M.api.delete(`/api/contacts/${mine!.id}`)).status()).toBe(
      204
    );
  });

  test('4.2.4 organizer protections', async ({ world }) => {
    const { community, O, M } = await yangonDevs(world);
    const O2 = await addOrganizer(world, community);
    expect(
      (await removeMember(O, (await membership(community, O2))!.id)).status()
    ).toBe(204);
    await expectError(
      await removeMember(O, (await membership(community, O))!.id),
      409,
      'The last organizer cannot be removed from this community.'
    );
    expect(
      (await removeMember(M, (await membership(community, O))!.id)).status()
    ).toBe(403);
  });

  test('4.2.5 quit community', async ({ world }) => {
    test.slow();
    const { community, O, M, VOL } = await yangonDevs(world);
    const card = (await communityCard(community, M))!;
    await exchangeByForm(world, card.slug, 'Kept After Quitting');

    const page = await M.context.newPage();
    await gotoHydrated(page, `/platform/${community.slug}/about`);
    await page.getByRole('button', { name: 'Quit Community' }).click();
    await page.getByRole('button', { name: 'Leave', exact: true }).click();
    await expect(
      page.getByText(`You left ${community.name}`).first()
    ).toBeVisible();
    await expect(page).toHaveURL(/\/platform/);

    expect(await membership(community, M)).toBeNull();
    expect((await contactsOf(M)).map((item) => item.name)).toContain(
      'Kept After Quitting'
    );
    expect((await quit(VOL, community)).status()).toBe(204);
    await expectError(
      await quit(O, community),
      409,
      'The last organizer cannot be removed from this community.'
    );
    await addOrganizer(world, community);
    expect((await quit(O, community)).status()).toBe(204);

    const company = await world.company();
    const A = await world.person('alice');
    await world.hire(company, A);
    await expectError(
      await A.api.delete(`/api/me/organizations/${company.slug}`),
      403,
      'This is only available for community organizations.'
    );
    const X = await world.person('outsider');
    expect((await quit(X, community)).status()).toBe(404);
  });

  test("4.2.6 organizers can read, not edit, a member's card", async ({
    world,
  }) => {
    const { community, O, M } = await yangonDevs(world);
    const card = (await communityCard(community, M))!;
    await expectError(
      await O.api.patch(`/api/cards/${card.slug}`, {
        data: { firstName: 'Hacked', slug: 'hacked' },
      }),
      403,
      'Only the card holder can edit this card.'
    );
    const [row] = await sql(`select first_name, slug from card where id = $1`, [
      card.id,
    ]);
    expect(row?.slug).toBe(card.slug);
    expect((await O.api.get(`/api/cards/${card.slug}`)).status()).toBe(200);
    const own = (await communityCard(community, O))!;
    expect(
      (
        await O.api.patch(`/api/cards/${own.slug}`, {
          data: { position: 'Host' },
        })
      ).status()
    ).toBe(200);
  });
});

test.describe('Part 4.3: Community cards', () => {
  test('4.3.1 seeded from the personal card', async ({ world }) => {
    const { community, O } = await createCommunity(world);
    const X = await world.person('outsider');
    const personal = await givePersonalCard(X);
    await sql(
      `update card set first_name = 'Thiri', position = 'PM', phone = '0977' where id = $1`,
      [personal.id]
    );
    const invited = await O.api.post(
      `/api/organizations/${community.slug}/invitations`,
      {
        data: { email: X.email },
      }
    );
    await X.api.patch(`/api/invitations/${(await invited.json()).id}`, {
      data: { status: 'accepted' },
    });
    const [card] = await sql(
      `select first_name, position, phone from card where organization_id = $1 and user_id = $2`,
      [community.id, X.userId]
    );
    expect(card).toEqual({
      first_name: 'Thiri',
      position: 'PM',
      phone: '0977',
    });

    const positionOf = async (person: Person) => {
      const [row] = await sql<{ position: string }>(
        `select position from card where organization_id = $1 and user_id = $2`,
        [community.id, person.userId]
      );
      return row?.position;
    };
    const N = await addMember(world, community, O, 'nocard');
    expect(await positionOf(N)).toBe('Member');
    const V = await addMember(world, community, O, 'volunteer', 'volunteer');
    expect(await positionOf(V)).toBe('Volunteer');

    const event = await createEvent(O, community);
    const R = await world.person('registrant');
    expect((await register(R, event.id)).status()).toBe(201);
    expect(await positionOf(R)).toBe('Participant');

    const link = await O.api.get(
      `/api/organizations/${community.slug}/join-link`
    );
    const token = (await link.json()).url.split('/').pop();
    const J = await world.person('linkjoiner');
    const joined = await J.api.post(`/api/join-links/${token}/members`);
    expect(joined.status(), await joined.text()).toBe(201);
    expect(await positionOf(J)).toBe('Participant');
  });

  test('4.3.2 setup flow', async ({ world }) => {
    const { community, O } = await createCommunity(world);
    const N = await world.person('new');
    const invited = await O.api.post(
      `/api/organizations/${community.slug}/invitations`,
      { data: { email: N.email } }
    );
    const accepted = await N.api.patch(
      `/api/invitations/${(await invited.json()).id}`,
      {
        data: { status: 'accepted' },
      }
    );
    expect((await accepted.json()).redirectTo).toContain(
      `/platform/${community.slug}/cards/`
    );
    expect((await accepted.json()).redirectTo).toContain('community-setup');
  });

  test('4.3.3 never pauses', async ({ world }) => {
    const { community, M } = await yangonDevs(world);
    const card = (await communityCard(community, M))!;
    await sql(
      `insert into card_subscription (id, card_id, plan_code, status, is_trial, current_period_end_at)
       values ($1, $2, 'standard', 'active', false, now() - interval '1 day')`,
      [`s${crypto.randomUUID().slice(0, 12)}`, card.id]
    );
    expect((await exchangeByForm(world, card.slug)).status()).toBe(201);
    await expectError(
      await M.api.get(`/api/cards/${card.slug}/payment-quote?kind=renewal`),
      403
    );
  });

  // 4.3.4 is covered by 3.4.3.

  test('4.3.5 one card per member', async ({ world }) => {
    const T = await world.thakhin();
    const { community, M } = await yangonDevs(world);
    const X = await world.person('outsider');
    const path = `/api/admin/organizations/${community.id}/cards`;
    await expectError(
      await T.api.post(path, { data: { userId: M.userId } }),
      409,
      'This member already has a community card.'
    );
    expect(
      (await T.api.post(path, { data: { userId: X.userId } })).status()
    ).toBe(404);
  });
});

test.describe('Part 4.4: Settings and About', () => {
  const settings = (name: string, extra: object = {}) => ({
    name,
    description: '<p>About</p>',
    guidelines: '<p>Be kind</p>',
    whyJoin: '<p>Friends</p>',
    foundedYear: 2020,
    ...extra,
  });

  test('4.4.1 save settings', async ({ world }) => {
    const { community, O } = await createCommunity(world);
    const saved = await O.api.patch(`/api/organizations/${community.slug}`, {
      data: settings(community.name, {
        description: '<p>About</p><script>x</script>',
      }),
    });
    expect(saved.status(), await saved.text()).toBe(200);
    const body = await saved.json();
    expect(body.description).toBe('<p>About</p>');
    expect(body.foundedYear).toBe(2020);
  });

  test('4.4.2 organizer contact must be an organizer', async ({ world }) => {
    const { community, O, M } = await yangonDevs(world);
    const beta = await createCommunity(world);
    for (const memberId of [
      (await membership(community, M))!.id,
      (await membership(beta.community, beta.O))!.id,
    ]) {
      await expectError(
        await O.api.patch(`/api/organizations/${community.slug}`, {
          data: settings(community.name, { organizerMemberId: memberId }),
        }),
        400,
        'Choose an organizer of this community.'
      );
    }
  });

  test('4.4.3 members can read, not write', async ({ world }) => {
    const { community, M } = await yangonDevs(world);
    expect(
      (await M.api.get(`/api/organizations/${community.slug}`)).status()
    ).toBe(200);
    expect(
      (
        await M.api.patch(`/api/organizations/${community.slug}`, {
          data: settings('Mine'),
        })
      ).status()
    ).toBe(403);
  });

  test('4.4.4 public community page', async ({ world }) => {
    const { community, M } = await yangonDevs(world);
    const visitor = (await world.anonymous()).request;
    const response = await visitor.get(
      `/api/public/communities/${community.slug}`
    );
    expect(response.status()).toBe(200);
    const text = await response.text();
    expect(JSON.parse(text).memberCount).toBe(3);
    expect(text).not.toContain(M.email);
    const company = await world.company();
    expect(
      (await visitor.get(`/api/public/communities/${company.slug}`)).status()
    ).toBe(404);
  });

  test('4.4.5 time zone', async ({ world }) => {
    const { community, O } = await createCommunity(world);
    const zoneOf = async () =>
      (
        await sql<{ time_zone: string }>(
          `select time_zone from organization where id = $1`,
          [community.id]
        )
      )[0]!.time_zone;
    expect(await zoneOf()).toBe('Asia/Yangon');

    const saved = await O.api.patch(`/api/organizations/${community.slug}`, {
      data: settings(community.name, { timeZone: 'Asia/Bangkok' }),
    });
    expect(saved.status(), await saved.text()).toBe(200);
    expect((await saved.json()).timeZone).toBe('Asia/Bangkok');
    const mine = await (await O.api.get('/api/me/organizations')).json();
    expect(
      mine.items.find((org: { id: string }) => org.id === community.id).timeZone
    ).toBe('Asia/Bangkok');

    await expectError(
      await O.api.patch(`/api/organizations/${community.slug}`, {
        data: settings(community.name, { timeZone: 'Mars/Olympus' }),
      }),
      400
    );
    expect(await zoneOf()).toBe('Asia/Bangkok');
  });

  test('4.4.6 hide member cards from search engines', async ({ world }) => {
    const { community, O, M } = await yangonDevs(world);
    const card = (await communityCard(community, M))!;
    const isHidden = async () =>
      (
        await (
          await (
            await world.anonymous()
          ).request.get(`/api/public/cards/${card.slug}`)
        ).json()
      ).isHiddenFromSearch;
    const organizationFlag = async () =>
      (
        await sql<{ hide_cards_from_search: boolean }>(
          `select hide_cards_from_search from organization where id = $1`,
          [community.id]
        )
      )[0]!.hide_cards_from_search;
    expect(await isHidden()).toBe(false);

    expect(
      (
        await M.api.patch(`/api/organizations/${community.slug}`, {
          data: settings('Mine', { hideCardsFromSearch: true }),
        })
      ).status()
    ).toBe(403);
    expect(await organizationFlag()).toBe(false);

    const saved = await O.api.patch(`/api/organizations/${community.slug}`, {
      data: settings(community.name, { hideCardsFromSearch: true }),
    });
    expect(saved.status(), await saved.text()).toBe(200);
    expect((await saved.json()).hideCardsFromSearch).toBe(true);
    expect(await isHidden()).toBe(true);
    expect(await robotsMeta(world, card.slug)).toBe('noindex, nofollow');
    const [row] = await sql(`select hide_from_search from card where id = $1`, [
      card.id,
    ]);
    expect(row?.hide_from_search).toBe(false);
    const mine = await (await M.api.get('/api/me/cards')).json();
    expect(
      mine.items.find((item: { id: string }) => item.id === card.id)
        .organization.hideCardsFromSearch
    ).toBe(true);
  });
});

test.describe('Part 4.5: Events', () => {
  test('4.5.1 create', async ({ world }) => {
    const { community, O } = await createCommunity(world);
    const event = await createEvent(O, community, { capacity: 50 });
    const visitor = (await world.anonymous()).request;
    expect((await visitor.get(`/api/public/events/${event.id}`)).status()).toBe(
      200
    );
  });

  test('4.5.2 validation', async ({ world }) => {
    const { community, O } = await createCommunity(world);
    const start = new Date(Date.now() + 3 * 86_400_000);
    const valid = {
      title: 'Meetup',
      location: 'Yangon',
      startsAt: start.toISOString(),
      endsAt: new Date(start.getTime() + 3_600_000).toISOString(),
      timeZone: 'Asia/Yangon',
      capacity: null,
      coverUrl: 'events/cover.jpg',
      photoUrls: [],
    };
    const create = (overrides: object) =>
      O.api.post(`/api/organizations/${community.slug}/events`, {
        data: { ...valid, ...overrides },
      });
    for (const overrides of [
      { endsAt: new Date(start.getTime() - 3_600_000).toISOString() },
      { mapUrl: 'javascript:alert(1)' },
      { capacity: 0 },
      { capacity: -1 },
      { photoUrls: Array.from({ length: 5 }, () => 'events/p.jpg') },
    ]) {
      expect(
        (await create(overrides)).status(),
        JSON.stringify(overrides)
      ).toBe(400);
    }
  });

  test('4.5.3 edit and delete', async ({ world }) => {
    const { community, O, M } = await yangonDevs(world);
    const event = await createEvent(O, community);
    await register(M, event.id);
    const detail = await (await O.api.get(`/api/events/${event.id}`)).json();
    const edited = await O.api.patch(`/api/events/${event.id}`, {
      data: {
        title: 'Renamed',
        location: detail.location,
        startsAt: detail.startsAt,
        endsAt: detail.endsAt,
        capacity: null,
        coverUrl: 'events/cover.jpg',
        photoUrls: [],
      },
    });
    expect(edited.status(), await edited.text()).toBe(200);
    expect((await O.api.delete(`/api/events/${event.id}`)).status()).toBe(204);
    expect(await registrationOf(event.id, M)).toBeNull();
    const visitor = (await world.anonymous()).request;
    expect((await visitor.get(`/api/public/events/${event.id}`)).status()).toBe(
      404
    );
  });

  test('4.5.4 who can manage events', async ({ world }) => {
    const { community, O, M, VOL } = await yangonDevs(world);
    const X = await world.person('outsider');
    const beta = await createCommunity(world);
    const event = await createEvent(O, community);
    const cases: [Person, number][] = [
      [M, 403],
      [VOL, 403],
      [X, 404],
      [beta.O, 404],
    ];
    for (const [person, expected] of cases) {
      expect(
        (
          await person.api.post(`/api/organizations/${community.slug}/events`, {
            data: {},
          })
        ).status()
      ).toBe(expected === 403 ? 403 : 404);
      expect(
        (
          await person.api.patch(`/api/events/${event.id}`, { data: {} })
        ).status()
      ).toBe(expected);
      expect(
        (await person.api.delete(`/api/events/${event.id}`)).status()
      ).toBe(expected);
    }
  });

  test('4.5.5 time zone', async ({ world }) => {
    const { community, O, M } = await yangonDevs(world);
    const saved = await O.api.patch(`/api/organizations/${community.slug}`, {
      data: {
        name: community.name,
        description: '',
        guidelines: '',
        whyJoin: '',
        timeZone: 'Asia/Bangkok',
      },
    });
    expect(saved.status(), await saved.text()).toBe(200);
    const zoneOf = async (eventId: string) =>
      (
        await sql<{ time_zone: string }>(
          `select time_zone from event where id = $1`,
          [eventId]
        )
      )[0]!.time_zone;

    const inherits = await createEvent(O, community);
    expect(await zoneOf(inherits.id)).toBe('Asia/Bangkok');

    // 10 AM to 12 PM in Singapore (UTC+8), five days out.
    const day = new Date(Date.now() + 5 * 86_400_000);
    const startsAt = new Date(
      Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), 2)
    );
    const body = {
      title: `Meetup ${crypto.randomUUID().slice(0, 6)}`,
      location: 'Singapore',
      startsAt: startsAt.toISOString(),
      endsAt: new Date(startsAt.getTime() + 2 * 3_600_000).toISOString(),
      capacity: null,
      coverUrl: 'events/cover.jpg',
      photoUrls: [],
    };
    const created = await O.api.post(
      `/api/organizations/${community.slug}/events`,
      { data: { ...body, timeZone: 'Asia/Singapore' } }
    );
    expect(created.status(), await created.text()).toBe(201);
    const event = await created.json();
    expect(await zoneOf(event.id)).toBe('Asia/Singapore');

    expect((await register(M, event.id)).status()).toBe(201);
    await waitForEmail(M.email, `You're registered for ${event.title}`);
    // The email keeps AM/PM on the same line as the hour.
    expect(await latestEmailHtml(M.email)).toContain(
      '10\u00A0AM - 12\u00A0PM (Singapore Standard Time)'
    );

    await expectError(
      await O.api.patch(`/api/events/${event.id}`, {
        data: { ...body, timeZone: 'Mars/Olympus' },
      }),
      400
    );
    expect(await zoneOf(event.id)).toBe('Asia/Singapore');
    const kept = await O.api.patch(`/api/events/${event.id}`, {
      data: { ...body, title: 'Renamed' },
    });
    expect(kept.status(), await kept.text()).toBe(200);
    expect(await zoneOf(event.id)).toBe('Asia/Singapore');
    const moved = await O.api.patch(`/api/events/${event.id}`, {
      data: { ...body, timeZone: 'Asia/Tokyo' },
    });
    expect(moved.status(), await moved.text()).toBe(200);
    expect(await zoneOf(event.id)).toBe('Asia/Tokyo');
  });
});

test.describe('Part 4.6: Registration', () => {
  test('4.6.1 open event, member registers', async ({ world }) => {
    const { community, O, M } = await yangonDevs(world);
    const event = await createEvent(O, community);
    const first = await register(M, event.id);
    expect(first.status()).toBe(201);
    expect((await first.json()).status).toBe('registered');
    const again = await register(M, event.id);
    expect(again.status()).toBe(200);
    expect((await again.json()).id).toBe((await first.json()).id);
  });

  test('4.6.2 non-member registers from the public page', async ({ world }) => {
    const { community, O } = await createCommunity(world);
    const event = await createEvent(O, community);
    const X = await world.person('outsider');
    const first = await register(X, event.id);
    expect(first.status()).toBe(201);
    const again = await register(X, event.id);
    expect(again.status()).toBe(200);
    expect((await again.json()).id).toBe((await first.json()).id);
    expect((await membership(community, X))?.role).toBe('participant');
    expect(await communityCard(community, X)).not.toBeNull();
  });

  test('4.6.3 manual approval', async ({ world }) => {
    const { community, O, M, VOL } = await yangonDevs(world);
    const event = await createEvent(O, community, {
      approvalMode: 'manual',
      capacity: 1,
    });
    const pending = await (await register(M, event.id)).json();
    expect(pending.status).toBe('pending');
    // Pending registrations hold no seat, so both get in line before one is approved.
    const other = await (await register(VOL, event.id)).json();
    expect(other.status).toBe('pending');
    const approved = await O.api.patch(`/api/registrations/${pending.id}`, {
      data: { status: 'registered' },
    });
    expect((await approved.json()).status).toBe('registered');

    await expectError(
      await O.api.patch(`/api/registrations/${other.id}`, {
        data: { status: 'registered' },
      }),
      409,
      'This event is at capacity.'
    );
    await scheduleEvent(event.id, 'past');
    await expectError(
      await O.api.patch(`/api/registrations/${other.id}`, {
        data: { status: 'registered' },
      }),
      409,
      'This event has ended.'
    );
  });

  test('4.6.4 closed and invite-only', async ({ world }) => {
    const { community, O, M } = await yangonDevs(world);
    const X = await world.person('outsider');
    const closed = await createEvent(O, community, {
      registrationMode: 'closed',
    });
    await expectError(
      await register(M, closed.id),
      403,
      'Registration is closed for this event'
    );
    await expectError(
      await register(X, closed.id),
      403,
      'Registration is closed for this event'
    );
    expect(await membership(community, X)).toBeNull();
    const inviteOnly = await createEvent(O, community, {
      registrationMode: 'invite_only',
    });
    await expectError(
      await register(M, inviteOnly.id),
      403,
      'This event is invite only'
    );
  });

  test('4.6.5 capacity', async ({ world }) => {
    const { community, O, M, VOL } = await yangonDevs(world);
    const O2 = await addOrganizer(world, community);
    const event = await createEvent(O, community, { capacity: 2 });
    await register(M, event.id);
    await register(VOL, event.id);
    await expectError(
      await register(O2, event.id),
      409,
      'This event is at capacity'
    );
    expect(
      (await M.api.delete(`/api/events/${event.id}/registrations/me`)).status()
    ).toBe(204);
    expect((await register(O2, event.id)).status()).toBe(201);
  });

  test('4.6.6 cancel own registration', async ({ world }) => {
    const { community, O, M, VOL } = await yangonDevs(world);
    const event = await createEvent(O, community);
    await register(M, event.id);
    expect(
      (await M.api.delete(`/api/events/${event.id}/registrations/me`)).status()
    ).toBe(204);
    expect(
      (await M.api.delete(`/api/events/${event.id}/registrations/me`)).status()
    ).toBe(204);

    await register(M, event.id);
    await scheduleEvent(event.id, 'live');
    expect(
      (
        await checkIn(VOL, event.id, (await communityCard(community, M))!.slug)
      ).status()
    ).toBe(201);
    await expectError(
      await M.api.delete(`/api/events/${event.id}/registrations/me`),
      409,
      'Checked-in attendees cannot unregister.'
    );
  });

  test('4.6.7 past events', async ({ world }) => {
    const { community, O, M } = await yangonDevs(world);
    const X = await world.person('outsider');
    const event = await createEvent(O, community);
    await scheduleEvent(event.id, 'past');
    await expectError(await register(M, event.id), 403, 'This event has ended');
    await expectError(await register(X, event.id), 403, 'This event has ended');
    expect(await membership(community, X)).toBeNull();
  });

  test('4.6.8 attendee labels carry over', async ({ world }) => {
    const { community, O, M } = await yangonDevs(world);
    const label = async (name: string, carriesOver: boolean) =>
      (
        await (
          await O.api.post(
            `/api/organizations/${community.slug}/attendee-labels`,
            {
              data: { name, color: '#c8a97e', carriesOver },
            }
          )
        ).json()
      ).id as string;
    const vip = await label('VIP', true);
    const once = await label('Speaker', false);
    const first = await createEvent(O, community);
    const registration = await (await register(M, first.id)).json();
    const set = await O.api.put(
      `/api/registrations/${registration.id}/labels`,
      { data: { labelIds: [vip, once] } }
    );
    expect(set.status(), await set.text()).toBe(200);

    const second = await createEvent(O, community);
    const next = await (await register(M, second.id)).json();
    const carried = await sql(
      `select label_id from registration_label where registration_id = $1`,
      [next.id]
    );
    expect(carried).toEqual([{ label_id: vip }]);
  });
});

test.describe('Part 4.7: Check-in', () => {
  test('4.7.1 before and after the event day', async ({ world }) => {
    const { community, O, M, VOL } = await yangonDevs(world);
    const event = await createEvent(O, community);
    await register(M, event.id);
    const slug = (await communityCard(community, M))!.slug;
    await expectError(
      await checkIn(VOL, event.id, slug),
      409,
      'Check-in opens on the event day.'
    );
    await scheduleEvent(event.id, 'past');
    await expectError(
      await checkIn(VOL, event.id, slug),
      409,
      'This event has ended.'
    );
  });

  test('4.7.2 scan a registered member', async ({ world }) => {
    const { community, O, M, VOL } = await yangonDevs(world);
    const event = await createEvent(O, community);
    await register(M, event.id);
    await scheduleEvent(event.id, 'live');
    const slug = (await communityCard(community, M))!.slug;
    const ticket = await (
      await VOL.api.get(`/api/events/${event.id}/tickets/${slug}`)
    ).json();
    expect(ticket.status).toBe('ready');
    expect((await checkIn(VOL, event.id, slug)).status()).toBe(201);
    await expect.poll(() => emailsTo(M.email, 'checked in')).toBe(1);
    expect((await checkIn(VOL, event.id, slug)).status()).toBe(200);
    expect(
      (
        await (
          await VOL.api.get(`/api/events/${event.id}/tickets/${slug}`)
        ).json()
      ).status
    ).toBe('already');
  });

  test('4.7.3 scan someone not registered', async ({ world }) => {
    const { community, O, M, VOL } = await yangonDevs(world);
    const event = await createEvent(O, community, { approvalMode: 'manual' });
    await scheduleEvent(event.id, 'live');
    const slug = (await communityCard(community, M))!.slug;
    expect(
      await (
        await VOL.api.get(`/api/events/${event.id}/tickets/${slug}`)
      ).json()
    ).toEqual({
      status: 'not_found',
      slug,
    });

    const X = await world.person('outsider');
    const personal = await givePersonalCard(X);
    const beta = await createCommunity(world);
    const betaSlug = (await communityCard(beta.community, beta.O))!.slug;
    for (const other of [personal.slug, betaSlug]) {
      expect(
        (
          await (
            await VOL.api.get(`/api/events/${event.id}/tickets/${other}`)
          ).json()
        ).status
      ).toBe('not_found');
    }

    await register(M, event.id);
    expect(
      (
        await (
          await VOL.api.get(`/api/events/${event.id}/tickets/${slug}`)
        ).json()
      ).status
    ).toBe('not_found');
    expect((await checkIn(VOL, event.id, slug)).status()).toBe(404);
  });

  test('4.7.4 walk-in without email', async ({ world }) => {
    const { community, O, VOL } = await yangonDevs(world);
    const event = await createEvent(O, community, {
      capacity: 1,
      registrationMode: 'closed',
    });
    await scheduleEvent(event.id, 'live');
    const walkIn = (name: string) =>
      VOL.api.post(`/api/events/${event.id}/walk-ins`, {
        data: { name, phone: '0911', position: 'Guest' },
      });
    expect((await walkIn('Guest One')).status()).toBe(201);
    expect((await walkIn('Guest Two')).status()).toBe(201);
    const rows = await sql(
      `select status from event_registration where event_id = $1 and user_id is null`,
      [event.id]
    );
    expect(rows).toEqual([{ status: 'checked_in' }, { status: 'checked_in' }]);
  });

  test('4.7.5 self walk-in', async ({ world }) => {
    const { community, O, M } = await yangonDevs(world);
    const selfWalkIn = (person: Person, eventId: string) =>
      person.api.post(`/api/events/${eventId}/walk-in-registrations`, {
        data: {},
      });

    const open = await createEvent(O, community, { capacity: 3 });
    await scheduleEvent(open.id, 'live');
    const X = await world.person('outsider');
    expect((await selfWalkIn(X, open.id)).status()).toBe(201);
    expect((await registrationOf(open.id, X))?.source).toBe('walk_in');
    expect((await membership(community, X))?.role).toBe('participant');

    for (const mode of ['closed', 'invite_only'] as const) {
      const event = await createEvent(O, community, { registrationMode: mode });
      await sql(`update event set registration_mode = 'open' where id = $1`, [
        event.id,
      ]);
      await register(M, event.id);
      await sql(`update event set registration_mode = $2 where id = $1`, [
        event.id,
        mode,
      ]);
      await scheduleEvent(event.id, 'live');

      const Y = await world.person('stranger');
      const message =
        mode === 'closed'
          ? 'Registration is closed for this event'
          : 'This event is invite only';
      await expectError(await selfWalkIn(Y, event.id), 403, message);
      expect(await membership(community, Y)).toBeNull();

      expect((await selfWalkIn(M, event.id)).status()).toBe(200);
    }

    const ended = await createEvent(O, community);
    await scheduleEvent(ended.id, 'past');
    expect((await selfWalkIn(M, ended.id)).status()).toBe(404);
  });

  test('4.7.6 attendee list and export', async ({ world }) => {
    const { community, O, M, VOL } = await yangonDevs(world);
    const event = await createEvent(O, community);
    await register(M, event.id);
    const path = `/api/events/${event.id}/registrations`;
    expect((await VOL.api.get(path)).status()).toBe(200);
    expect(
      (
        await VOL.api.get(`${path}?roster=registered`, {
          headers: { accept: 'text/csv' },
        })
      ).status()
    ).toBe(403);
    const csv = await O.api.get(`${path}?roster=registered`, {
      headers: { accept: 'text/csv' },
    });
    expect(csv.status()).toBe(200);
    const checkedIn = await (
      await O.api.get(`${path}?roster=checked_in`, {
        headers: { accept: 'text/csv' },
      })
    ).text();
    expect(checkedIn.trim().split('\n')).toHaveLength(1);
  });

  test("4.7.7 members can't check in", async ({ world }) => {
    const { community, O, M } = await yangonDevs(world);
    const event = await createEvent(O, community);
    await scheduleEvent(event.id, 'live');
    const slug = (await communityCard(community, M))!.slug;
    expect((await checkIn(M, event.id, slug)).status()).toBe(403);
    expect(
      (await M.api.get(`/api/events/${event.id}/tickets/${slug}`)).status()
    ).toBe(403);
    expect(
      (await M.api.get(`/api/events/${event.id}/registrations`)).status()
    ).toBe(403);
  });
});

test.describe('Part 4.8: Broadcasts', () => {
  test('4.8 reminders and after-event emails go out once', async ({
    world,
  }) => {
    const { community, O, M, VOL } = await yangonDevs(world);
    const event = await createEvent(O, community);
    const empty = await createEvent(O, community);
    await expectError(
      await broadcast(O, empty.id, 'reminder'),
      400,
      'No registered attendees to email'
    );
    await register(M, empty.id);
    expect((await broadcast(O, empty.id, 'reminder')).status()).toBe(202);

    await register(M, event.id);
    await expectError(
      await broadcast(O, event.id, 'after_event'),
      409,
      'This event has not started yet.'
    );
    expect((await broadcast(VOL, event.id, 'reminder')).status()).toBe(403);
    expect((await broadcast(M, event.id, 'reminder')).status()).toBe(403);

    const O2 = await addOrganizer(world, community);
    const results = await Promise.all([
      broadcast(O, event.id, 'reminder'),
      broadcast(O2, event.id, 'reminder'),
    ]);
    expect(await statuses(results)).toEqual([202, 409]);
    await expectError(
      await broadcast(O, event.id, 'reminder'),
      409,
      'This email was already sent for this event.'
    );

    await scheduleEvent(event.id, 'live');
    await checkIn(VOL, event.id, (await communityCard(community, M))!.slug);
    expect((await broadcast(O, event.id, 'after_event')).status()).toBe(202);

    await scheduleEvent(event.id, 'past');
    await expectError(
      await broadcast(O, event.id, 'reminder'),
      409,
      'This event has ended.'
    );
  });
});

test.describe('Part 4.9: Contacts and insights', () => {
  test('4.9.1 contacts on community cards', async ({ world }) => {
    const { community, O, M, VOL } = await yangonDevs(world);
    const card = (await communityCard(community, M))!;
    await exchangeByForm(world, card.slug, 'Community Contact');
    expect((await contactsOf(M)).map((item) => item.name)).toContain(
      'Community Contact'
    );
    const organizerView = await contactsOf(
      O,
      `/api/organizations/${community.slug}/contacts`
    );
    const contact = organizerView.find(
      (item) => item.name === 'Community Contact'
    )!;
    expect(contact.card?.id).toBe(card.id);
    for (const person of [M, VOL]) {
      expect(
        (
          await person.api.get(`/api/organizations/${community.slug}/contacts`)
        ).status()
      ).toBe(403);
    }
    expect(
      (
        await O.api.patch(`/api/contacts/${contact.id}`, {
          data: { note: 'organizer note' },
        })
      ).status()
    ).toBe(200);
    expect(
      (
        await M.api.patch(`/api/contacts/${contact.id}`, {
          data: { note: 'mine' },
        })
      ).status()
    ).toBe(200);
  });

  test('4.9.2 insights', async ({ world }) => {
    const { community, O, M, VOL } = await yangonDevs(world);
    expect(
      (
        await O.api.get(`/api/organizations/${community.slug}/insights`)
      ).status()
    ).toBe(200);
    expect(
      (
        await M.api.get(`/api/organizations/${community.slug}/insights`)
      ).status()
    ).toBe(403);
    expect(
      (
        await VOL.api.get(`/api/organizations/${community.slug}/insights`)
      ).status()
    ).toBe(403);
  });
});

test.describe('Part 4.10: Isolation', () => {
  test('4.10 an organizer of another community gets not found', async ({
    world,
  }) => {
    const { community, O, M } = await yangonDevs(world);
    const beta = await createCommunity(world);
    const O3 = beta.O;
    const event = await createEvent(O, community);
    const registration = await (await register(M, event.id)).json();
    const label = await (
      await O.api.post(`/api/organizations/${community.slug}/attendee-labels`, {
        data: { name: 'VIP', color: '#c8a97e' },
      })
    ).json();
    const m = (await membership(community, M))!;
    const base = `/api/organizations/${community.slug}`;
    // One at a time: a burst of 404s can wedge the dev server's error page renderer.
    const calls = [
      () => O3.api.get(`${base}/members`),
      () => O3.api.get(`${base}/contacts`),
      () => O3.api.get(`${base}/insights`),
      () => O3.api.get(`${base}/join-link`),
      () => O3.api.get(`${base}/events`),
      () => O3.api.patch(base, { data: { name: 'Mine' } }),
      () => O3.api.delete(`/api/members/${m.id}`),
      () =>
        O3.api.patch(`/api/members/${m.id}`, { data: { role: 'volunteer' } }),
      () => O3.api.patch(`/api/events/${event.id}`, { data: {} }),
      () =>
        O3.api.post(`/api/events/${event.id}/check-ins`, {
          data: { cardSlug: 'x' },
        }),
      () =>
        O3.api.post(`/api/events/${event.id}/broadcasts`, {
          data: { kind: 'reminder' },
        }),
      () =>
        O3.api.patch(`/api/registrations/${registration.id}`, {
          data: { status: 'registered' },
        }),
      () =>
        O3.api.patch(`/api/attendee-labels/${label.id}`, {
          data: { name: 'Mine' },
        }),
      () => O3.api.delete(`/api/attendee-labels/${label.id}`),
      () =>
        O3.api.post(`${base}/uploads`, {
          data: { contentType: 'image/png', contentLength: 1000 },
        }),
    ];
    for (const call of calls) {
      const response = await call();
      expect(response.status(), response.url()).toBe(404);
    }
    expect(await membership(community, M)).not.toBeNull();

    const company = await world.company();
    const A = await world.person('alice');
    await world.hire(company, A, { role: 'admin' });
    await expectError(
      await A.api.get(`/api/organizations/${company.slug}/events`),
      403
    );
    expect(
      (await O.api.get(`/api/organizations/${company.slug}/events`)).status()
    ).toBe(404);
  });
});

test.describe('Part 4.11: Reliability', () => {
  test('4.11.1 last seat, two people at once', async ({ world }) => {
    const { community, O, M, VOL } = await yangonDevs(world);
    const event = await createEvent(O, community, { capacity: 1 });
    const results = await Promise.all([
      register(M, event.id),
      register(VOL, event.id),
    ]);
    expect(await statuses(results)).toEqual([201, 409]);
  });

  test('4.11.2 same person registers twice at once', async ({ world }) => {
    const { community, O, M } = await yangonDevs(world);
    const event = await createEvent(O, community);
    const before = await emailsTo(M.email);
    const results = await Promise.all([
      register(M, event.id),
      register(M, event.id),
    ]);
    expect(await statuses(results)).toEqual([200, 201]);
    await expect.poll(() => emailsTo(M.email)).toBe(before + 1);

    const live = await createEvent(O, community);
    await scheduleEvent(live.id, 'live');
    const walkIns = await Promise.all([
      M.api.post(`/api/events/${live.id}/walk-in-registrations`, { data: {} }),
      M.api.post(`/api/events/${live.id}/walk-in-registrations`, { data: {} }),
    ]);
    expect(await statuses(walkIns)).toEqual([200, 201]);
  });

  test('4.11.3 two scanners, one card', async ({ world }) => {
    const { community, O, M, VOL } = await yangonDevs(world);
    const event = await createEvent(O, community);
    await register(M, event.id);
    await scheduleEvent(event.id, 'live');
    const slug = (await communityCard(community, M))!.slug;
    const results = await Promise.all([
      checkIn(O, event.id, slug),
      checkIn(VOL, event.id, slug),
    ]);
    expect(await statuses(results)).toEqual([200, 201]);
    await expect.poll(() => emailsTo(M.email, 'checked in')).toBe(1);
  });

  test('4.11.5 two organizers remove each other at once', async ({ world }) => {
    const { community, O } = await createCommunity(world);
    const O2 = await addOrganizer(world, community);
    const o = (await membership(community, O))!;
    const o2 = (await membership(community, O2))!;
    const results = await Promise.all([
      removeMember(O, o2.id),
      removeMember(O2, o.id),
    ]);
    const codes = await statuses(results);
    expect(codes[0]).toBe(204);
    expect([404, 409]).toContain(codes[1]);
  });

  test('4.11.6 approve the last seat twice', async ({ world }) => {
    const { community, O, M, VOL } = await yangonDevs(world);
    const event = await createEvent(O, community, {
      capacity: 1,
      approvalMode: 'manual',
    });
    const first = await (await register(M, event.id)).json();
    const second = await (await register(VOL, event.id)).json();
    const approve = (id: string) =>
      O.api.patch(`/api/registrations/${id}`, {
        data: { status: 'registered' },
      });
    const results = await Promise.all([approve(first.id), approve(second.id)]);
    expect(await statuses(results)).toEqual([200, 409]);
  });

  test('4.11.7 email down during registration', async ({ world }) => {
    const { community, O, M } = await yangonDevs(world);
    const event = await createEvent(O, community);
    await setEmailDown(true);
    try {
      expect((await register(M, event.id)).status()).toBe(201);
      expect((await registrationOf(event.id, M))?.status).toBe('registered');
    } finally {
      await setEmailDown(false);
    }
  });

  test('4.11.8 first settings read, many at once', async ({ world }) => {
    const { community, O } = await createCommunity(world);
    await sql('delete from community_setting where organization_id = $1', [
      community.id,
    ]);
    const results = await Promise.all(
      Array.from({ length: 5 }, () =>
        O.api.get(`/api/organizations/${community.slug}/join-link`)
      )
    );
    expect(await statuses(results)).toEqual([200, 200, 200, 200, 200]);
    const links = await Promise.all(results.map((result) => result.json()));
    expect(new Set(links.map((link) => link.url)).size).toBe(1);
    const rows = await sql(
      'select id from community_setting where organization_id = $1',
      [community.id]
    );
    expect(rows).toHaveLength(1);
  });
});

test.describe('Part 4.12: Thakhin activity', () => {
  type Activity = {
    userId: string;
    email: string;
    connections: number;
    eventConnections: number;
    eventsRegistered: number;
    eventsAttended: number;
  };

  async function activity(T: Person, query: Record<string, string> = {}) {
    const response = await T.api.get('/api/admin/user-activity', {
      params: query,
    });
    expect(response.status(), await response.text()).toBe(200);
    return (await response.json()).items as Activity[];
  }

  function rowOf(rows: Activity[], person: Person) {
    return rows.find((row) => row.userId === person.userId);
  }

  /**
   * M checks in and collects three contacts: two tagged to the event, one not.
   * M2 registers and doesn't come.
   */
  async function meetupWithConnections(world: World) {
    const T = await world.thakhin();
    const { community, O, M } = await yangonDevs(world);
    const M2 = await addMember(world, community, O, 'member2');
    const event = await createEvent(O, community);
    await register(M, event.id);
    await register(M2, event.id);
    await scheduleEvent(event.id, 'live');
    const card = (await communityCard(community, M))!;
    expect((await checkIn(O, event.id, card.slug)).status()).toBe(201);
    for (const name of ['At Event 1', 'At Event 2', 'Elsewhere']) {
      expect((await exchangeByForm(world, card.slug, name)).status()).toBe(201);
    }
    // Tag directly so the counts don't depend on check-in timing rules.
    await sql(
      `update contact_exchange
       set event_id = case when name like 'At Event%' then $2 else null end
       where card_id = $1`,
      [card.id, event.id]
    );
    return { T, community, O, M, M2, event, card };
  }

  test('4.12.1 counts per person', async ({ world }) => {
    const { T, community, M, M2 } = await meetupWithConnections(world);
    const rows = await activity(T, { organizationId: community.id });
    expect(rowOf(rows, M)).toMatchObject({
      connections: 3,
      eventConnections: 2,
      eventsRegistered: 1,
      eventsAttended: 1,
    });
    expect(rowOf(rows, M2)).toMatchObject({
      connections: 0,
      eventConnections: 0,
      eventsRegistered: 1,
      eventsAttended: 0,
    });
  });

  test('4.12.2 filters', async ({ world }) => {
    const { T, community, M, event, card } = await meetupWithConnections(world);
    const other = await yangonDevs(world);
    await exchangeByForm(
      world,
      (await communityCard(other.community, other.M))!.slug
    );

    const byEvent = await activity(T, { eventId: event.id });
    expect(rowOf(byEvent, M)).toMatchObject({
      connections: 2,
      eventsRegistered: 1,
    });

    await sql(
      `update contact_exchange set source = 'manual' where card_id = $1 and name = 'Elsewhere'`,
      [card.id]
    );
    const manual = await activity(T, {
      organizationId: community.id,
      source: 'manual',
    });
    expect(rowOf(manual, M)).toMatchObject({
      connections: 1,
      eventsAttended: 1,
    });

    await sql(
      `update contact_exchange set created_at = now() - interval '30 days'
       where card_id = $1 and name = 'At Event 1'`,
      [card.id]
    );
    const lastWeek = await activity(T, {
      organizationId: community.id,
      range: '1w',
    });
    expect(rowOf(lastWeek, M)?.connections).toBe(2);

    expect(
      rowOf(await activity(T, { organizationId: community.id }), other.M)
    ).toBeUndefined();
    expect(rowOf(await activity(T), other.M)?.connections).toBe(1);
  });

  test('4.12.3 per-person events', async ({ world }) => {
    const { T, community, O, M, event, card } =
      await meetupWithConnections(world);
    const later = await createEvent(O, community);
    await exchangeByForm(world, card.slug, 'Later');
    await sql(
      `update contact_exchange set event_id = $2 where card_id = $1 and name = 'Later'`,
      [card.id, later.id]
    );

    const response = await T.api.get(
      `/api/admin/users/${M.userId}/event-activity`
    );
    expect(response.status(), await response.text()).toBe(200);
    const items = (await response.json()).items as {
      eventId: string;
      status: string | null;
      connections: number;
    }[];
    expect(items.map((item) => item.eventId)).toEqual([later.id, event.id]);
    expect(items[0]).toMatchObject({ status: null, connections: 1 });
    expect(items[1]).toMatchObject({ status: 'checked_in', connections: 2 });

    const events = await (await T.api.get('/api/admin/events')).json();
    expect(
      events.items.find((item: { id: string }) => item.id === event.id)
    ).toMatchObject({ organizationId: community.id });
  });

  test('4.12.4 CSV export', async ({ world }) => {
    const { T, community, M } = await meetupWithConnections(world);
    const rows = await activity(T, { organizationId: community.id });
    const response = await T.api.get('/api/admin/user-activity', {
      params: { organizationId: community.id },
      headers: { accept: 'text/csv' },
    });
    expect(response.status()).toBe(200);
    const lines = (await response.text()).trim().split('\r\n');
    expect(lines[0]).toContain('Connections at events');
    expect(lines).toHaveLength(rows.length + 1);
    expect(lines.some((line) => line.includes(M.email))).toBe(true);
  });

  test('4.12.5 Thakhin only', async ({ world }) => {
    const { O, M } = await yangonDevs(world);
    const anonymous = (await world.anonymous()).request;
    for (const path of [
      '/api/admin/user-activity',
      `/api/admin/users/${M.userId}/event-activity`,
      '/api/admin/events',
    ]) {
      expect((await O.api.get(path)).status()).toBe(404);
      expect((await M.api.get(path)).status()).toBe(404);
      expect((await anonymous.get(path)).status()).toBe(404);
    }
  });
});

const MEETING_URL = 'https://meet.example.com/yangon-devs';
const RECORDING_URL = 'https://video.example.com/yangon-devs';

function onlineEvent(
  organizer: Person,
  community: Community,
  options: Parameters<typeof createEvent>[2] = {}
) {
  return createEvent(organizer, community, {
    format: 'online',
    meetingUrl: MEETING_URL,
    ...options,
  });
}

/** Every field an event edit sends; `changes` win. */
async function editEvent(
  organizer: Person,
  eventId: string,
  changes: Record<string, unknown>
) {
  const detail = await (
    await organizer.api.get(`/api/events/${eventId}`)
  ).json();
  return organizer.api.patch(`/api/events/${eventId}`, {
    data: {
      title: detail.title,
      format: detail.format,
      location: detail.location ?? undefined,
      meetingUrl: detail.meetingUrl ?? '',
      recordingUrl: detail.recordingUrl ?? '',
      recordingVisibility: detail.recordingVisibility,
      startsAt: detail.startsAt,
      endsAt: detail.endsAt,
      capacity: detail.capacity,
      coverUrl: 'events/cover.jpg',
      photoUrls: [],
      registrationMode: detail.registrationMode,
      approvalMode: detail.approvalMode,
      waitlistEnabled: detail.waitlistEnabled,
      ...changes,
    },
  });
}

async function joinTokenOf(eventId: string, person: Person) {
  const [row] = await sql<{ join_token: string }>(
    `select join_token from event_registration where event_id = $1 and user_id = $2`,
    [eventId, person.userId]
  );
  return row!.join_token;
}

function openJoinLink(person: Person, joinToken: string) {
  return person.api.get(`/api/public/event-join-links/${joinToken}`);
}

function joinEvent(person: Person, joinToken: string) {
  return person.api.post(`/api/public/event-join-links/${joinToken}/joins`);
}

test.describe('Part 4.13: Online events', () => {
  test('4.13.1 create and validation', async ({ world }) => {
    const { community, O } = await createCommunity(world);
    const create = (data: Record<string, unknown>) =>
      O.api.post(`/api/organizations/${community.slug}/events`, {
        data: {
          title: 'Webinar',
          startsAt: new Date(Date.now() + 86_400_000).toISOString(),
          endsAt: new Date(Date.now() + 90_000_000).toISOString(),
          capacity: null,
          coverUrl: 'events/cover.jpg',
          photoUrls: [],
          ...data,
        },
      });
    const missing = await create({ format: 'online' });
    await expectError(missing, 400);
    expect(await missing.text()).toContain('meetingUrl');
    await expectError(
      await create({
        format: 'online',
        meetingUrl: 'http://meet.example.com/x',
      }),
      400
    );

    const event = await onlineEvent(O, community);
    const [row] = await sql(
      `select format, location, meeting_url from event where id = $1`,
      [event.id]
    );
    expect(row).toEqual({
      format: 'online',
      location: null,
      meeting_url: MEETING_URL,
    });
    const detail = await (await O.api.get(`/api/events/${event.id}`)).json();
    expect(detail.meetingUrl).toBe(MEETING_URL);

    const inPerson = await createEvent(O, community);
    const [inPersonRow] = await sql(
      `select format, location from event where id = $1`,
      [inPerson.id]
    );
    expect(inPersonRow).toEqual({ format: 'in_person', location: 'Yangon' });
  });

  test('4.13.2 the meeting link stays private', async ({ world }) => {
    const { community, O, M } = await yangonDevs(world);
    const event = await onlineEvent(O, community);
    expect((await register(M, event.id)).status()).toBe(201);

    await waitForEmail(M.email, "You're registered");
    const email = await latestEmail(M.email, "You're registered");
    const joinToken = await joinTokenOf(event.id, M);
    expect(email.html).toContain(`/events/${event.id}/join/${joinToken}`);
    expect(email.html).not.toContain(MEETING_URL);
    expect(email.attachments).toBe(0);

    const visitor = (await world.anonymous()).request;
    for (const response of [
      await M.api.get(`/api/events/${event.id}`),
      await M.api.get(`/api/organizations/${community.slug}/events`),
      await visitor.get(`/api/public/events/${event.id}`),
    ]) {
      expect(response.status()).toBe(200);
      expect(await response.text()).not.toContain(MEETING_URL);
    }
  });

  test('4.13.3 personal join link', async ({ world }) => {
    const { community, O, M } = await yangonDevs(world);
    const X = await world.person('outsider');
    const event = await onlineEvent(O, community);
    await register(M, event.id);
    const joinToken = await joinTokenOf(event.id, M);

    const before = await openJoinLink(X, joinToken);
    const link = await before.json();
    expect(link.phase).toBe('not_started');
    // The join page runs its countdown on this time, not the device clock.
    expect(Math.abs(Date.parse(link.serverTime) - Date.now())).toBeLessThan(
      60_000
    );
    expect(await before.text()).not.toContain(MEETING_URL);
    await expectError(
      await joinEvent(X, joinToken),
      409,
      'This event has not started yet.'
    );

    await scheduleEvent(event.id, 'live');
    expect((await (await openJoinLink(X, joinToken)).json()).phase).toBe(
      'live'
    );
    expect((await registrationOf(event.id, M))?.status).toBe('registered');

    const joined = await joinEvent(X, joinToken);
    expect(joined.status(), await joined.text()).toBe(201);
    expect((await joined.json()).meetingUrl).toBe(MEETING_URL);
    const first = await registrationOf(event.id, M);
    expect(first?.status).toBe('checked_in');
    expect(first?.checked_in_at).toBeTruthy();

    expect((await joinEvent(X, joinToken)).status()).toBe(201);
    expect((await registrationOf(event.id, M))?.checked_in_at).toEqual(
      first?.checked_in_at
    );

    const csv = await O.api.get(
      `/api/events/${event.id}/registrations?roster=registered`,
      { headers: { accept: 'text/csv' } }
    );
    expect(csv.status()).toBe(200);
    const [header, ...rows] = (await csv.text()).trim().split(/\r?\n/);
    expect(header).toContain('"Joined at"');
    expect(header).not.toContain('Walk-in');
    expect(rows.find((row) => row.includes(M.email))).toContain('"Joined"');

    await scheduleEvent(event.id, 'past');
    expect((await (await openJoinLink(X, joinToken)).json()).phase).toBe(
      'ended'
    );
    await expectError(
      await joinEvent(X, joinToken),
      409,
      'This event has ended.'
    );
    await expectError(await joinEvent(X, 'not-a-real-join-token'), 404);
  });

  test("4.13.4 pending registrations can't join", async ({ world }) => {
    const { community, O, M } = await yangonDevs(world);
    const event = await onlineEvent(O, community, { approvalMode: 'manual' });
    await register(M, event.id);
    await scheduleEvent(event.id, 'live');
    await expectError(
      await joinEvent(M, await joinTokenOf(event.id, M)),
      409,
      'Your registration is not confirmed yet.'
    );
    expect((await registrationOf(event.id, M))?.status).toBe('pending');
  });

  test('4.13.5 format lock', async ({ world }) => {
    const { community, O, M } = await yangonDevs(world);
    const event = await onlineEvent(O, community, { approvalMode: 'manual' });
    await register(M, event.id);
    await expectError(
      await editEvent(O, event.id, {
        format: 'in_person',
        location: 'Hledan',
      }),
      409,
      "People have registered, so the event's format can't change."
    );
    const [locked] = await sql(
      `select format, meeting_url from event where id = $1`,
      [event.id]
    );
    expect(locked).toEqual({ format: 'online', meeting_url: MEETING_URL });

    const empty = await onlineEvent(O, community);
    const switched = await editEvent(O, empty.id, {
      format: 'in_person',
      location: 'Hledan',
    });
    expect(switched.status(), await switched.text()).toBe(200);
    const [row] = await sql(
      `select format, location, meeting_url from event where id = $1`,
      [empty.id]
    );
    expect(row).toEqual({
      format: 'in_person',
      location: 'Hledan',
      meeting_url: null,
    });
  });

  test('4.13.6 door tools are off', async ({ world }) => {
    const { community, O, M, VOL } = await yangonDevs(world);
    const X = await world.person('outsider');
    const event = await onlineEvent(O, community);
    await register(M, event.id);
    await scheduleEvent(event.id, 'live');
    const slug = (await communityCard(community, M))!.slug;

    for (const response of [
      await checkIn(VOL, event.id, slug),
      await VOL.api.get(`/api/events/${event.id}/tickets/${slug}`),
      await VOL.api.post(`/api/events/${event.id}/walk-ins`, {
        data: { name: 'Guest One' },
      }),
      await X.api.post(`/api/events/${event.id}/walk-in-registrations`, {
        data: {},
      }),
      await broadcast(O, event.id, 'reminder'),
    ]) {
      await expectError(response, 409, 'This is an online event.');
    }
    expect((await registrationOf(event.id, M))?.status).toBe('registered');
    expect(await registrationOf(event.id, X)).toBeNull();
    const [walkIns] = await sql(
      `select count(*)::int as count from event_registration where event_id = $1 and user_id is null`,
      [event.id]
    );
    expect(walkIns!.count).toBe(0);
    const [sent] = await sql(
      `select reminder_email_sent_at from event where id = $1`,
      [event.id]
    );
    expect(sent!.reminder_email_sent_at).toBeNull();
  });

  test('4.13.7 recording', async ({ world }) => {
    const { community, O, M } = await yangonDevs(world);
    const X = await world.person('outsider');
    const event = await onlineEvent(O, community);
    await register(M, event.id);
    const saved = await editEvent(O, event.id, {
      recordingUrl: RECORDING_URL,
      recordingVisibility: 'registered',
    });
    expect(saved.status(), await saved.text()).toBe(200);
    const recordingFor = async (person: Person) =>
      (await (await person.api.get(`/api/public/events/${event.id}`)).json())
        .recordingUrl;

    expect(await recordingFor(M)).toBeNull();
    await scheduleEvent(event.id, 'past');
    expect(await recordingFor(M)).toBe(RECORDING_URL);
    expect(await recordingFor(X)).toBeNull();

    await sql(
      `update event set recording_visibility = 'public' where id = $1`,
      [event.id]
    );
    expect(await recordingFor(X)).toBe(RECORDING_URL);
  });

  test('4.13.8 after-event email', async ({ world }) => {
    const { community, O, M, VOL } = await yangonDevs(world);
    const event = await onlineEvent(O, community);
    await register(M, event.id);
    await register(VOL, event.id);
    await scheduleEvent(event.id, 'live');
    expect((await joinEvent(M, await joinTokenOf(event.id, M))).status()).toBe(
      201
    );
    await editEvent(O, event.id, { recordingUrl: RECORDING_URL });
    await scheduleEvent(event.id, 'past');

    const sent = await broadcast(O, event.id, 'after_event');
    expect(sent.status(), await sent.text()).toBe(202);
    expect((await sent.json()).recipientCount).toBe(2);

    await waitForEmail(VOL.email, 'Thanks for being part of');
    const email = await latestEmail(VOL.email, 'Thanks for being part of');
    expect(email.html).toContain(RECORDING_URL);
    expect(email.html).not.toContain('Stay Connected');
  });

  test('4.13.9 automatic reminders', async ({ world }) => {
    const { community, O, M } = await yangonDevs(world);
    const tomorrow = await onlineEvent(O, community);
    const soon = await onlineEvent(O, community);
    const inPerson = await createEvent(O, community);
    for (const event of [tomorrow, soon, inPerson]) {
      await register(M, event.id);
    }
    const startIn = (eventId: string, minutes: number) =>
      sql(
        `update event set starts_at = now() + make_interval(mins => $2), ends_at = now() + make_interval(mins => $2 + 120) where id = $1`,
        [eventId, minutes]
      );
    await startIn(tomorrow.id, 20 * 60);
    await startIn(inPerson.id, 20 * 60);
    await startIn(soon.id, 10);

    const run = await O.api.get('/_nitro/tasks/events:send-online-reminders');
    test.skip(run.status() === 404, 'Nitro tasks are only exposed in dev');
    const daySubject = `Reminder: ${tomorrow.title} is tomorrow`;
    const startSubject = `${soon.title} starts in 15 minutes`;
    await waitForEmail(M.email, daySubject);
    await waitForEmail(M.email, startSubject);
    expect(await emailsTo(M.email, `${inPerson.title} is tomorrow`)).toBe(0);
    expect((await latestEmail(M.email, startSubject)).html).toContain(
      `/events/${soon.id}/join/${await joinTokenOf(soon.id, M)}`
    );

    expect(
      (await O.api.get('/_nitro/tasks/events:send-online-reminders')).status()
    ).toBe(200);
    expect(await emailsTo(M.email, daySubject)).toBe(1);
    expect(await emailsTo(M.email, startSubject)).toBe(1);
  });
});

/** Capacity 1 with the waitlist on; M holds the seat, VOL waits. */
async function fullWaitlistEvent(
  world: World,
  options: Parameters<typeof createEvent>[2] = {}
) {
  const crew = await yangonDevs(world);
  const event = await createEvent(crew.O, crew.community, {
    capacity: 1,
    waitlistEnabled: true,
    ...options,
  });
  expect((await (await register(crew.M, event.id)).json()).status).toBe(
    'registered'
  );
  const waiting = await register(crew.VOL, event.id);
  expect(waiting.status()).toBe(201);
  expect((await waiting.json()).status).toBe('waitlisted');
  return { ...crew, event };
}

function review(
  organizer: Person,
  registrationId: string,
  data: { status: 'registered' } | { status: 'declined'; reason: string }
) {
  return organizer.api.patch(`/api/registrations/${registrationId}`, { data });
}

function cancelOwn(person: Person, eventId: string) {
  return person.api.delete(`/api/events/${eventId}/registrations/me`);
}

test.describe('Part 4.14: Waitlist', () => {
  test('4.14.1 join the waitlist', async ({ world }) => {
    const { O, VOL, event } = await fullWaitlistEvent(world);
    expect((await registrationOf(event.id, VOL))?.status).toBe('waitlisted');
    const visitor = await world.anonymous();
    const shown = await (
      await visitor.request.get(`/api/public/events/${event.id}`)
    ).json();
    expect(shown.registeredCount).toBe(1);
    expect(shown.hasWaitlist).toBe(true);
    await waitForEmail(VOL.email, `on the waitlist for ${event.title}`);
    await waitForEmail(O.email, `joined the waitlist for ${event.title}`);
  });

  test('4.14.2 a freed seat goes to the waitlist', async ({ world }) => {
    const { O, M, VOL, event } = await fullWaitlistEvent(world);
    const X = await world.person('outsider');
    expect((await cancelOwn(M, event.id)).status()).toBe(204);
    const late = await (await register(X, event.id)).json();
    expect(late.status).toBe('waitlisted');

    const volId = (await registrationOf(event.id, VOL))!.id;
    const approved = await review(O, volId, { status: 'registered' });
    expect((await approved.json()).status).toBe('registered');
    await waitForEmail(VOL.email, `You're registered for ${event.title}`);

    await expectError(
      await review(O, late.id, { status: 'registered' }),
      409,
      'This event is at capacity.'
    );
    expect((await registrationOf(event.id, X))?.status).toBe('waitlisted');

    const declined = await review(O, late.id, {
      status: 'declined',
      reason: 'We filled up with speakers.',
    });
    expect((await declined.json()).status).toBe('declined');
    await waitForEmail(X.email, `Your request to join ${event.title}`);
    expect((await (await register(X, event.id)).json()).status).toBe(
      'waitlisted'
    );
  });

  test('4.14.3 manual approval', async ({ world }) => {
    const { community, O, M, VOL } = await yangonDevs(world);
    const event = await createEvent(O, community, {
      approvalMode: 'manual',
      capacity: 1,
      waitlistEnabled: true,
    });
    const pending = await (await register(M, event.id)).json();
    expect(pending.status).toBe('pending');
    expect(
      (await review(O, pending.id, { status: 'registered' })).status()
    ).toBe(200);
    expect((await (await register(VOL, event.id)).json()).status).toBe(
      'waitlisted'
    );
  });

  test('4.14.4 leave the waitlist and cancel', async ({ world }) => {
    const { O, M, VOL, event } = await fullWaitlistEvent(world);
    const X = await world.person('outsider');
    expect((await (await register(X, event.id)).json()).status).toBe(
      'waitlisted'
    );

    expect((await cancelOwn(VOL, event.id)).status()).toBe(204);
    expect(await registrationOf(event.id, VOL)).toBeNull();

    // Y joins after VOL left, so M's email says "2 people" and a wrong one for VOL "1 person".
    const Y = await world.person('stranger');
    expect((await (await register(Y, event.id)).json()).status).toBe(
      'waitlisted'
    );
    expect((await cancelOwn(M, event.id)).status()).toBe(204);
    const spotOpened = `A spot opened at ${event.title}`;
    await waitForEmail(O.email, spotOpened);
    await expect
      .poll(async () => (await latestEmail(O.email, spotOpened)).html)
      .toContain('2 people are waiting');
    expect(await emailsTo(O.email, spotOpened)).toBe(1);

    const xId = (await registrationOf(event.id, X))!.id;
    expect((await review(O, xId, { status: 'registered' })).status()).toBe(200);
    await scheduleEvent(event.id, 'live');
    await expectError(
      await cancelOwn(X, event.id),
      409,
      'This event has started. Registrations can no longer be cancelled.'
    );
    expect((await registrationOf(event.id, X))?.status).toBe('registered');

    expect((await (await register(VOL, event.id)).json()).status).toBe(
      'waitlisted'
    );
    expect((await cancelOwn(VOL, event.id)).status()).toBe(204);
    expect(await registrationOf(event.id, VOL)).toBeNull();
  });

  test('4.14.5 waitlisted people get no access', async ({ world }) => {
    const { community, VOL, event } = await fullWaitlistEvent(world);
    await scheduleEvent(event.id, 'live');
    const slug = (await communityCard(community, VOL))!.slug;
    expect(
      (
        await (
          await VOL.api.get(`/api/events/${event.id}/tickets/${slug}`)
        ).json()
      ).status
    ).toBe('not_found');
    expect((await checkIn(VOL, event.id, slug)).status()).toBe(404);
    expect((await registrationOf(event.id, VOL))?.status).toBe('waitlisted');

    const X = await world.person('outsider');
    await expectError(
      await X.api.post(`/api/events/${event.id}/walk-in-registrations`, {
        data: {},
      }),
      409,
      'This event is at capacity'
    );
    expect(await registrationOf(event.id, X)).toBeNull();

    const online = await fullWaitlistEvent(world, {
      format: 'online',
      meetingUrl: MEETING_URL,
    });
    await scheduleEvent(online.event.id, 'live');
    await expectError(
      await joinEvent(
        online.VOL,
        await joinTokenOf(online.event.id, online.VOL)
      ),
      409,
      'Your registration is not confirmed yet.'
    );
  });

  test('4.14.6 unlimited capacity turns the waitlist off', async ({
    world,
  }) => {
    const { O, VOL, event } = await fullWaitlistEvent(world);
    const saved = await editEvent(O, event.id, {
      capacity: null,
      waitlistEnabled: true,
    });
    expect(saved.status(), await saved.text()).toBe(200);
    expect((await saved.json()).waitlistEnabled).toBe(false);
    expect((await registrationOf(event.id, VOL))?.status).toBe('waitlisted');
  });

  test('4.14.7 last seat, twenty people at once', async ({ world }) => {
    const { community, O, M, VOL } = await yangonDevs(world);
    const event = await createEvent(O, community, {
      capacity: 1,
      waitlistEnabled: true,
    });
    const others = await Promise.all(
      // Fewer racers rarely overlap inside the locked check, so a missing lock slips by.
      Array.from({ length: 18 }, (_, n) => world.person(`racer${n}`))
    );
    const results = await Promise.all(
      [M, VOL, ...others].map((person) => register(person, event.id))
    );
    expect(await statuses(results)).toEqual(Array(20).fill(201));
    const rows = await sql<{ status: string }>(
      `select status from event_registration where event_id = $1 order by status`,
      [event.id]
    );
    expect(rows.map((row) => row.status)).toEqual([
      'registered',
      ...Array(19).fill('waitlisted'),
    ]);
  });

  test('4.14.8 public page', async ({ world }) => {
    const { community, O, M, VOL } = await yangonDevs(world);
    const event = await createEvent(O, community, {
      capacity: 1,
      waitlistEnabled: true,
    });
    await register(M, event.id);
    const page = await VOL.context.newPage();
    await gotoHydrated(page, `/events/${event.id}`);

    const join = page.getByRole('button', { name: /Join Waitlist/ });
    await expect(join).toContainText('Event full · waitlist open');
    await join.click();
    await expect(
      page.getByText("You're on the waitlist", { exact: true })
    ).toBeVisible();
    expect((await registrationOf(event.id, VOL))?.status).toBe('waitlisted');

    await page.getByRole('button', { name: 'Leave Waitlist' }).click();
    await page
      .getByRole('dialog')
      .getByRole('button', { name: 'Leave Waitlist' })
      .click();
    await expect(
      page.getByText('You left the waitlist', { exact: true })
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: /Join Waitlist/ })
    ).toBeVisible();
    expect(await registrationOf(event.id, VOL)).toBeNull();
  });

  test('4.14.9 online event: the join link comes with the seat', async ({
    world,
  }) => {
    const { O, M, VOL, event } = await fullWaitlistEvent(world, {
      format: 'online',
      meetingUrl: MEETING_URL,
    });
    const joinPath = `/events/${event.id}/join/${await joinTokenOf(event.id, VOL)}`;
    await waitForEmail(VOL.email, `on the waitlist for ${event.title}`);
    expect(
      (await latestEmail(VOL.email, `on the waitlist for ${event.title}`)).html
    ).not.toContain(joinPath);

    await sql(
      `update event set starts_at = now() + interval '10 minutes', ends_at = now() + interval '130 minutes' where id = $1`,
      [event.id]
    );
    const run = await O.api.get('/_nitro/tasks/events:send-online-reminders');
    test.skip(run.status() === 404, 'Nitro tasks are only exposed in dev');
    const startSubject = `${event.title} starts in 15 minutes`;
    await waitForEmail(M.email, startSubject);
    expect(await emailsTo(VOL.email, startSubject)).toBe(0);

    expect((await cancelOwn(M, event.id)).status()).toBe(204);
    const volId = (await registrationOf(event.id, VOL))!.id;
    expect((await review(O, volId, { status: 'registered' })).status()).toBe(
      200
    );
    const registered = `You're registered for ${event.title}`;
    await waitForEmail(VOL.email, registered);
    expect((await latestEmail(VOL.email, registered)).html).toContain(joinPath);

    await scheduleEvent(event.id, 'live');
    const joined = await joinEvent(VOL, await joinTokenOf(event.id, VOL));
    expect(joined.status(), await joined.text()).toBe(201);
    expect((await joined.json()).meetingUrl).toBe(MEETING_URL);
    expect((await registrationOf(event.id, VOL))?.status).toBe('checked_in');
  });
});

test.describe('Part 4.15: Deleting', () => {
  function deleteCommunity(
    person: Person,
    community: Community,
    confirmName = community.name
  ) {
    return person.api.delete(`/api/organizations/${community.slug}`, {
      data: { confirmName },
    });
  }

  async function communityExists(community: Community) {
    return (
      (await sql(`select 1 from organization where id = $1`, [community.id]))
        .length > 0
    );
  }

  test("4.15.1 the last organizer can't delete their account", async ({
    world,
  }) => {
    const { community, O } = await createCommunity(world);
    const preview = await (await O.api.get('/api/me')).json();
    expect(preview.deletion.blocker.code).toBe('last_organization_admin');
    await expectError(
      await O.api.delete('/api/me', { data: { confirmEmail: O.email } }),
      409,
      `You are the only organizer of ${community.name}.`
    );
    expect((await membership(community, O))?.role).toBe('admin');
  });

  test('4.15.2 the organizer deletes the community', async ({ world }) => {
    const { community, O, M, VOL } = await yangonDevs(world);
    const event = await createEvent(O, community);
    expect((await register(M, event.id)).status()).toBe(201);
    const memberCard = (await communityCard(community, M))!;
    const beta = await createCommunity(world);
    const invited = await inviteToCommunity(beta.O, beta.community, M.email);
    expect((await accept(M, (await invited.json()).id)).status()).toBe(200);

    await expectError(
      await deleteCommunity(O, community, 'Wrong name'),
      400,
      'Type the name to confirm.'
    );
    for (const person of [M, VOL]) {
      expect((await deleteCommunity(person, community)).status()).toBe(403);
    }
    expect((await deleteCommunity(beta.O, community)).status()).toBe(404);
    expect(await communityExists(community)).toBe(true);

    const response = await deleteCommunity(O, community);
    expect(response.status(), await response.text()).toBe(204);

    expect(await communityExists(community)).toBe(false);
    expect(
      await sql(`select 1 from member where organization_id = $1`, [
        community.id,
      ])
    ).toEqual([]);
    expect(
      await sql(`select 1 from card where id = $1`, [memberCard.id])
    ).toEqual([]);
    expect(
      await sql(`select 1 from event_registration where event_id = $1`, [
        event.id,
      ])
    ).toEqual([]);
    expect((await membership(beta.community, M))?.role).toBe('member');
    expect(
      await sql(`select 1 from "user" where id = any($1)`, [
        [O.userId, M.userId, VOL.userId],
      ])
    ).toHaveLength(3);

    const preview = await (await O.api.get('/api/me')).json();
    expect(preview.deletion.blocker).toBeNull();
  });
});

test.describe('Part 4.16: Audit log', () => {
  function auditLog(person: Person, community: Community, query = '') {
    return person.api.get(
      `/api/organizations/${community.slug}/audit-events${query}`
    );
  }

  test('4.16.1 actions are recorded once, refusals never', async ({
    world,
  }) => {
    const { community, O, M, VOL } = await yangonDevs(world);
    const members = `/api/organizations/${community.slug}/members`;
    const csv = { headers: { accept: 'text/csv' } };

    expect((await M.api.get(members, csv)).status()).toBe(403);
    expect(await auditRows(community.id, 'members.exported')).toEqual([]);
    expect((await O.api.get(members, csv)).status()).toBe(200);
    expect(await auditRows(community.id, 'members.exported')).toMatchObject([
      { actor_email: O.email, is_platform_staff: false, metadata: { rows: 3 } },
    ]);

    const vol = (await membership(community, VOL))!;
    expect((await M.api.delete(`/api/members/${vol.id}`)).status()).toBe(403);
    expect((await O.api.delete(`/api/members/${vol.id}`)).status()).toBe(204);
    expect(await auditRows(community.id, 'member.removed')).toMatchObject([
      {
        actor_email: O.email,
        target_id: vol.id,
        target_label: VOL.email,
        metadata: { role: 'volunteer' },
      },
    ]);

    const T = await world.thakhin();
    const staffEdit = await T.api.patch(
      `/api/admin/organizations/${community.id}`,
      { data: { name: community.name, slug: community.slug } }
    );
    expect(staffEdit.status(), await staffEdit.text()).toBe(200);
    expect(await auditRows(community.id, 'settings.updated')).toMatchObject([
      { actor_email: T.email, is_platform_staff: true },
    ]);
  });

  test('4.16.2 organizers read the log, newest first', async ({ world }) => {
    const { community, O, M, VOL } = await yangonDevs(world);
    const O2 = await addOrganizer(world, community);
    const beta = await createCommunity(world);
    const csv = { headers: { accept: 'text/csv' } };
    await O.api.get(`/api/organizations/${community.slug}/members`, csv);
    await O2.api.get(`/api/organizations/${community.slug}/contacts`, csv);
    await beta.O.api.get(
      `/api/organizations/${beta.community.slug}/members`,
      csv
    );

    for (const person of [M, VOL]) {
      expect((await auditLog(person, community)).status()).toBe(403);
    }
    expect((await auditLog(beta.O, community)).status()).toBe(404);

    const page = await (await auditLog(O, community)).json();
    expect(
      page.items.slice(0, 2).map((item: { action: string }) => item.action)
    ).toEqual(['contacts.exported', 'members.exported']);
    expect(page.items[0].actorEmail).toBe(O2.email);
    expect(
      page.items.some(
        (item: { actorEmail: string }) => item.actorEmail === beta.O.email
      )
    ).toBe(false);

    const filtered = await (
      await auditLog(O, community, '?action=members.exported')
    ).json();
    expect(filtered.total).toBe(1);
    const firstPage = await (await auditLog(O, community, '?limit=1')).json();
    expect(firstPage).toMatchObject({ limit: 1, offset: 0, total: page.total });
    expect(firstPage.items).toHaveLength(1);

    // An organizer who deletes their account stays named in the log.
    const deleted = await O2.api.delete('/api/me', {
      data: { confirmEmail: O2.email },
    });
    expect(deleted.status(), await deleted.text()).toBe(204);
    expect(await auditRows(community.id, 'contacts.exported')).toMatchObject([
      { actor_email: O2.email, actor_user_id: null },
    ]);
  });
});

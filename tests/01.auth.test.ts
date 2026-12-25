// Steps mirror tests/guides/01.auth.md; keep the numbers in sync.
import { test, expect } from '@playwright/test';
import {
  gotoHydrated,
  makePlatformAdmin,
  requestMagicLink,
  signIn,
  uniqueEmail,
} from './support/auth';
import {
  createCommunity,
  personalSpace,
  test as worldTest,
} from './support/communities';
import {
  expectError,
  givePersonalCard,
  sql,
  type Person,
} from './support/companies';
import { countEmails, readMagicLink } from './support/mailpit';

test.describe('Part 1.1: Signing in', () => {
  test('1.1.1 new user signs in', async ({ page }) => {
    const email = uniqueEmail('new');
    await gotoHydrated(page, '/sign-in');
    const link = await requestMagicLink(page, email);

    expect(await countEmails(email)).toBe(1);
    expect(await readMagicLink(email, 'Your sign-in link')).toBe(link);

    await page.goto(link);
    await expect(page).toHaveURL(/\/platform/);
    const organizations = await page.request.get('/api/me/organizations');
    expect(organizations.status()).toBe(200);
    expect(JSON.stringify(await organizations.json())).toContain('personal');
    expect(
      await sql(`select image from "user" where email = $1`, [email])
    ).toEqual([{ image: null }]);
  });

  test('1.1.2 existing user signs in again', async ({ page }) => {
    const email = uniqueEmail('user');
    await signIn(page, email);
    const before = await (
      await page.request.get('/api/me/organizations')
    ).json();

    await page.context().clearCookies();
    await signIn(page, email);
    const after = await (
      await page.request.get('/api/me/organizations')
    ).json();

    expect(after).toEqual(before);
  });

  test('1.1.3 email validation on the form', async ({ page }) => {
    await gotoHydrated(page, '/sign-in');
    const send = page.getByRole('button', { name: 'Send Magic Link' });

    await send.click();
    await expect(page.getByText('Email required').first()).toBeVisible();

    await page.getByLabel('Email').fill('not-an-email');
    await send.click();
    await expect(page.getByText('Invalid email').first()).toBeVisible();
    expect(await countEmails('not-an-email')).toBe(0);
  });

  test('1.1.4 a magic link works only once', async ({ page }) => {
    const email = uniqueEmail('user');
    await gotoHydrated(page, '/sign-in');
    const link = await requestMagicLink(page, email);
    await page.goto(link);
    await expect(page).toHaveURL(/\/platform/);

    await page.context().clearCookies();
    await page.goto(link);

    await expect(page).toHaveURL(/\/sign-in/);
    expect((await page.request.get('/api/me/organizations')).status()).toBe(
      401
    );
  });

  test('1.1.5 a tampered link fails', async ({ page }) => {
    await gotoHydrated(page, '/sign-in');
    const link = await requestMagicLink(page, uniqueEmail('user'));

    await page.goto(link.replace(/token=([^&]{4})/, 'token=XXXX'));

    await expect(page).toHaveURL(/\/sign-in/);
    expect((await page.request.get('/api/me/organizations')).status()).toBe(
      401
    );
  });

  test('1.1.6 return to the page you came from', async ({ page }) => {
    await page.goto('/platform/contacts');
    await expect(page).toHaveURL('/sign-in?redirectTo=/platform/contacts');

    await page.waitForFunction(
      () => (document.querySelector('#__nuxt') as any)?.__vue_app__
    );
    await page.goto(await requestMagicLink(page, uniqueEmail('user')));

    await expect(page).toHaveURL('/platform/contacts');
  });

  test('1.1.7 external redirects are ignored', async ({ page }) => {
    await gotoHydrated(page, '/sign-in?redirectTo=https://example.com');
    await page.goto(await requestMagicLink(page, uniqueEmail('user')));

    await expect(page).toHaveURL(/localhost:3100\/platform/);
  });

  test('1.1.8 signed-in users skip the sign-in page', async ({ page }) => {
    await signIn(page, uniqueEmail('user'));

    await page.goto('/sign-in');

    await expect(page).toHaveURL(/\/platform/);
  });
});

test.describe('Part 1.2: Signing out', () => {
  test('1.2.1 log out', async ({ page }) => {
    const email = uniqueEmail('user');
    await signIn(page, email);

    await page.getByRole('button', { name: email.split('@')[0] }).click();
    await page.getByRole('menuitem', { name: 'Log out' }).click();

    await expect(page).toHaveURL(/\/sign-in/);
    await page.goto('/platform');
    await expect(page).toHaveURL(/\/sign-in/);
  });
});

test.describe('Part 1.3: Access boundaries', () => {
  test('1.3.1 signed-out visitors', async ({ page }) => {
    await page.goto('/platform');
    await expect(page).toHaveURL('/sign-in?redirectTo=/platform');

    await page.goto('/thakhin');
    await expect(page).toHaveURL('/sign-in?redirectTo=/thakhin');

    expect((await page.request.get('/api/me/organizations')).status()).toBe(
      401
    );
    expect((await page.request.get('/api/admin/overview')).status()).toBe(404);
  });

  test('1.3.2 non-admin user', async ({ page }) => {
    await signIn(page, uniqueEmail('user'));

    await page.goto('/thakhin');

    await expect(page).toHaveURL(/\/platform/);
    expect((await page.request.get('/api/admin/overview')).status()).toBe(404);
  });

  test('1.3.3 platform admin', async ({ page }) => {
    const email = uniqueEmail('admin');
    await signIn(page, email);
    await makePlatformAdmin(email);

    await page.goto('/thakhin');

    await expect(page).toHaveURL('/thakhin');
    expect((await page.request.get('/api/admin/overview')).status()).toBe(200);
  });
});

worldTest.describe('Part 1.3: Access boundaries (staff)', () => {
  worldTest('1.3.4 staff cannot sign in as a user', async ({ world }) => {
    const T = await world.thakhin();
    const U = await world.person('target');

    const response = await T.api.post('/api/auth/admin/impersonate-user', {
      data: { userId: U.userId },
    });

    // The access boundary hides /api/auth/admin/**; the platform role also lacks `impersonate`.
    expect(response.status()).toBe(404);
    const [row] = await sql<{ count: string }>(
      `select count(*) from session where impersonated_by is not null and user_id = $1`,
      [U.userId]
    );
    expect(Number(row!.count)).toBe(0);
    const me = await (await T.api.get('/api/auth/get-session')).json();
    expect(me.user.id).toBe(T.userId);
  });
});

worldTest.describe('Part 1.4: Partner sign-in', () => {
  worldTest(
    '1.4.1 a community page signs in on the partner screen',
    async ({ world }) => {
      const { community } = await createCommunity(world);
      const email = uniqueEmail('partner');
      const page = await (await world.anonymous()).newPage();

      await gotoHydrated(
        page,
        `/sign-in?redirectTo=/community/${community.slug}`
      );
      await expect(
        page.getByRole('heading', { level: 1, name: 'Welcome' })
      ).toBeVisible();
      await expect(
        page.getByText(`${community.name} partners with La Persona`)
      ).toBeVisible();
      // Social sign-in returns to the same page as the magic link. The OAuth
      // round trip itself can't run here, so stop at the request.
      for (const [name, provider] of [
        ['Continue with Google', 'google'],
        ['Continue with LinkedIn', 'linkedin'],
      ]) {
        await page.route('**/api/auth/sign-in/social', (route) =>
          route.abort()
        );
        const request = page.waitForRequest('**/api/auth/sign-in/social');
        await page.getByRole('button', { name }).click();
        expect((await request).postDataJSON(), name).toMatchObject({
          provider,
          callbackURL: `/community/${community.slug}`,
          newUserCallbackURL: `/community/${community.slug}`,
        });
        await page.unroute('**/api/auth/sign-in/social');
      }

      await page.getByLabel('Sign in to continue').fill(email);
      await page
        .getByRole('button', { name: 'Send Verification Email' })
        .click();
      await expect(
        page.getByRole('heading', { level: 1, name: 'Check your inbox' })
      ).toBeVisible();
      await expect(
        page.getByRole('button', { name: 'Resend Verification Email' })
      ).toBeDisabled();
      const link = await readMagicLink(
        email,
        `Join ${community.name} on LA PERSONA`
      );
      expect(await countEmails(email)).toBe(1);

      await page.goto(link);
      await expect(page).toHaveURL(`/community/${community.slug}`);
      expect((await page.request.get('/api/me/organizations')).status()).toBe(
        200
      );
    }
  );

  worldTest('1.4.2 which pages get the partner screen', async ({ world }) => {
    const { community, O } = await createCommunity(world);
    const company = await world.company();
    const personal = await personalSpace(O);
    const visitor = await world.anonymous();
    const page = await visitor.newPage();

    await page.goto(`/platform/${company.slug}/cards`);
    await expect(page).toHaveURL(
      `/sign-in?redirectTo=/platform/${company.slug}/cards`
    );
    await expect(
      page.getByRole('heading', { level: 1, name: 'Sign In' })
    ).toBeVisible();
    await expect(page.getByText(company.name)).toHaveCount(0);
    const email = uniqueEmail('company');
    await page.getByLabel('Email').fill(email);
    await page.getByRole('button', { name: 'Send Magic Link' }).click();
    await readMagicLink(email, 'Your sign-in link');
    expect(await countEmails(email)).toBe(1);

    const partnerFor = (path: string) =>
      visitor.request.get('/api/public/sign-in-partner', {
        params: { path },
      });
    const forCommunity = await partnerFor(
      `/platform/${community.slug}/forms?tab=insights`
    );
    expect(forCommunity.status()).toBe(200);
    expect((await forCommunity.json()).name).toBe(community.name);
    expect(
      (await (await partnerFor(`/community/${community.slug}`)).json()).name
    ).toBe(community.name);
    for (const path of [
      `/platform/${company.slug}`,
      `/platform/${personal.slug}`,
      `/platform/no-such-${crypto.randomUUID().slice(0, 6)}`,
      `https://example.com/platform/${community.slug}`,
    ]) {
      expect((await partnerFor(path)).status(), path).toBe(404);
    }

    for (const path of [
      '/sign-in',
      '/sign-in?redirectTo=/platform/contacts',
      `/sign-in?redirectTo=https://example.com/community/${community.slug}`,
    ]) {
      await gotoHydrated(page, path);
      await expect(
        page.getByRole('heading', { level: 1, name: 'Sign In' }),
        path
      ).toBeVisible();
    }
  });
});

function deleteOwnAccount(person: Person, confirmEmail = person.email) {
  return person.api.delete('/api/me', { data: { confirmEmail } });
}

async function userExists(userId: string) {
  return (await sql(`select 1 from "user" where id = $1`, [userId])).length > 0;
}

worldTest.describe('Part 1.5: Deleting your account', () => {
  worldTest('1.5.1 delete your own account', async ({ world }) => {
    const A = await world.person('leaver');
    const card = await givePersonalCard(A);
    const space = await personalSpace(A);
    const approvedId = `pay-${crypto.randomUUID().slice(0, 8)}`;
    const submittedId = `pay-${crypto.randomUUID().slice(0, 8)}`;
    await sql(
      `insert into subscription_payment (id, organization_id, paid_by_user_id, receipt_url, status)
       values ($1, $3, $4, $5, 'approved'), ($2, $3, $4, $6, 'submitted')`,
      [
        approvedId,
        submittedId,
        space.id,
        A.userId,
        `organizations/${space.id}/receipts/a.png`,
        `organizations/${space.id}/receipts/b.png`,
      ]
    );

    const preview = await (await A.api.get('/api/me')).json();
    expect(preview.email).toBe(A.email);
    expect(preview.deletion.personalCardCount).toBe(1);
    expect(preview.deletion.blocker).toBeNull();

    const response = await deleteOwnAccount(A, A.email.toUpperCase());
    expect(response.status(), await response.text()).toBe(204);

    expect(await userExists(A.userId)).toBe(false);
    expect(
      await sql(`select 1 from session where user_id = $1`, [A.userId])
    ).toEqual([]);
    expect(
      await sql(`select 1 from organization where id = $1`, [space.id])
    ).toEqual([]);
    expect(await sql(`select 1 from card where id = $1`, [card.id])).toEqual(
      []
    );
    const payments = await sql(
      `select id, organization_id, paid_by_user_id, receipt_url, status
       from subscription_payment where id = any($1) order by id`,
      [[approvedId, submittedId]]
    );
    expect(payments).toEqual(
      [
        { id: approvedId, status: 'approved' },
        { id: submittedId, status: 'rejected' },
      ]
        .sort((a, b) => a.id.localeCompare(b.id))
        .map((payment) => ({
          ...payment,
          organization_id: null,
          paid_by_user_id: null,
          receipt_url: null,
        }))
    );
    expect((await A.api.get('/api/me')).status()).toBe(401);

    const again = await world.person('again', A.email);
    expect(again.userId).not.toBe(A.userId);
  });

  worldTest('1.5.2 refused deletes change nothing', async ({ world }) => {
    const A = await world.person('keeper');
    await expectError(
      await deleteOwnAccount(A, 'someone-else@test.local'),
      400,
      'Type your email to confirm.'
    );
    expect(await userExists(A.userId)).toBe(true);

    await sql(
      `update session set created_at = now() - interval '25 hours' where user_id = $1`,
      [A.userId]
    );
    await expectError(
      await deleteOwnAccount(A),
      403,
      'Sign in again to continue.'
    );
    expect(await userExists(A.userId)).toBe(true);

    const T = await world.thakhin();
    const preview = await (await T.api.get('/api/me')).json();
    expect(preview.deletion.blocker.code).toBe('platform_admin');
    await expectError(await deleteOwnAccount(T), 409);
    expect(await userExists(T.userId)).toBe(true);
  });
});

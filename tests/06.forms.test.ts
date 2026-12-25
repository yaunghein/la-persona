// Steps mirror tests/guides/06.forms.md; keep the numbers in sync.
import type { APIRequestContext } from '@playwright/test';
import { gotoHydrated, uniqueEmail } from './support/auth';
import { readMagicLink } from './support/mailpit';
import {
  addMember,
  addOrganizer,
  createCommunity,
  expect,
  membership,
  personalSpace,
  test,
} from './support/communities';
import {
  auditRows,
  emailsTo,
  expectError,
  setEmailDown,
  sql,
  waitForEmail,
  type Person,
  type World,
} from './support/companies';

// The e2e Turnstile secret is Cloudflare's always-pass test key.
const TURNSTILE_TOKEN = 'XXXX.DUMMY.TOKEN.XXXX';

const BOOTH_FIELDS = [
  { type: 'input', inputType: 'text', label: 'Name', required: true },
  { type: 'input', inputType: 'email', label: 'Email', required: true },
  {
    type: 'radio',
    label: 'Interest',
    required: false,
    options: [{ label: 'Design' }, { label: 'Code' }],
  },
  { type: 'input', inputType: 'phone', label: 'Phone', required: false },
];

type Field = {
  id: string;
  type: string;
  label: string;
  required: boolean;
  inputType?: string;
  options?: { id: string; label: string }[];
  rows?: { id: string; label: string }[];
  hiddenAt?: string | null;
};

type BoothForm = {
  id: string;
  title: string;
  updatedAt: string;
  fields: Field[];
  sourceId: string;
  field: Record<string, Field>;
};

/** Yangon Devs with an organizer, a member and a volunteer. */
async function yangonDevs(world: World) {
  const { community, O } = await createCommunity(world);
  const M = await addMember(world, community, O, 'member');
  const VOL = await addMember(world, community, O, 'vol', 'volunteer');
  return { community, O, M, VOL };
}

/** Booth Leads with the guide's four questions, open, plus its Default QR. */
async function boothLeads(
  organizer: Person,
  orgSlug: string,
  settings: Record<string, unknown> = {}
): Promise<BoothForm> {
  const created = await organizer.api.post(
    `/api/organizations/${orgSlug}/forms`,
    { data: { title: `Booth Leads ${crypto.randomUUID().slice(0, 6)}` } }
  );
  expect(created.status(), await created.text()).toBe(201);
  const form = await created.json();
  const saved = await organizer.api.patch(`/api/forms/${form.id}`, {
    data: {
      fields: BOOTH_FIELDS,
      isOpen: true,
      expectedUpdatedAt: form.updatedAt,
      ...settings,
    },
  });
  expect(saved.status(), await saved.text()).toBe(200);
  const detail = await saved.json();
  const sources = await (
    await organizer.api.get(`/api/forms/${form.id}/sources`)
  ).json();
  return {
    ...detail,
    sourceId: sources.items[0].id,
    field: Object.fromEntries(
      detail.fields.map((field: Field) => [field.label, field])
    ),
  };
}

/** Saves from the form's current version; for setup, not for conflict tests. */
async function update(
  organizer: Person,
  formId: string,
  data: Record<string, unknown>
) {
  const current = await (
    await organizer.api.get(`/api/forms/${formId}`)
  ).json();
  const response = await organizer.api.patch(`/api/forms/${formId}`, {
    data: { ...data, expectedUpdatedAt: current.updatedAt },
  });
  expect(response.status(), await response.text()).toBe(200);
  return response.json();
}

/** The live questions as the builder sends them back, ids kept. */
function asInput(fields: Field[]) {
  return fields
    .filter((field) => !field.hiddenAt)
    .map(({ hiddenAt: _hiddenAt, ...field }) => ({
      ...field,
      options: field.options?.map(({ id, label }) => ({ id, label })),
    }));
}

/** Adds the guide's grids: Rate (required) and Days (optional checkboxes). */
async function withGrids(organizer: Person, form: BoothForm) {
  const detail = await update(organizer, form.id, {
    fields: [
      ...asInput(form.fields),
      {
        type: 'radio_grid',
        label: 'Rate',
        required: true,
        rows: [{ label: 'Food' }, { label: 'Venue' }],
        options: [{ label: 'Good' }, { label: 'Bad' }],
      },
      {
        type: 'checkbox_grid',
        label: 'Days',
        required: false,
        rows: [{ label: 'AM' }, { label: 'PM' }],
        options: [{ label: 'Mon' }, { label: 'Tue' }, { label: 'Wed' }],
      },
    ],
  });
  const grid = (label: string) => {
    const field = detail.fields.find((item: Field) => item.label === label);
    const idOf = (list: { id: string; label: string }[]) =>
      Object.fromEntries(list.map((item) => [item.label, item.id]));
    return {
      field: field as Field,
      row: idOf(field.rows),
      column: idOf(field.options),
    };
  };
  return { rate: grid('Rate'), days: grid('Days') };
}

function answers(form: BoothForm, overrides: Record<string, unknown> = {}) {
  return {
    [form.field.Name!.id]: 'Aye Aye',
    [form.field.Email!.id]: uniqueEmail('lead'),
    ...overrides,
  };
}

async function visitor(world: World) {
  return (await world.anonymous()).request;
}

async function publicForm(request: APIRequestContext, sourceId: string) {
  const response = await request.get(`/api/public/form-sources/${sourceId}`);
  expect(response.status()).toBe(200);
  return response.json();
}

/** Submits as a visitor who just loaded the form, unless `version` says otherwise. */
async function submit(
  request: APIRequestContext,
  sourceId: string,
  data: Record<string, unknown>,
  version?: string
) {
  return request.post(`/api/public/form-sources/${sourceId}/submissions`, {
    data: {
      answers: data,
      formVersion: version ?? (await publicForm(request, sourceId)).version,
      turnstileToken: TURNSTILE_TOKEN,
    },
  });
}

async function responseCount(formId: string) {
  const [row] = await sql<{ n: number }>(
    `select count(*)::int as n from form_submission where form_id = $1`,
    [formId]
  );
  return row!.n;
}

function exportCsv(person: Person, formId: string) {
  return person.api
    .get(`/api/forms/${formId}/submissions`, {
      headers: { accept: 'text/csv' },
    })
    .then((response) => response.text());
}

function statuses(responses: { status(): number }[]) {
  return responses.map((response) => response.status()).sort();
}

test.describe('Part 6.1: Build', () => {
  test('6.1.1 create and open', async ({ world }) => {
    const { community, O } = await createCommunity(world);
    const created = await O.api.post(
      `/api/organizations/${community.slug}/forms`,
      { data: { title: 'Booth Leads' } }
    );
    expect(created.status(), await created.text()).toBe(201);
    const form = await created.json();
    expect(form.isOpen).toBe(false);
    const sources = await (
      await O.api.get(`/api/forms/${form.id}/sources`)
    ).json();
    expect(
      sources.items.map((source: { name: string }) => source.name)
    ).toEqual(['Default']);

    await expectError(
      await O.api.patch(`/api/forms/${form.id}`, {
        data: { isOpen: true, expectedUpdatedAt: form.updatedAt },
      }),
      409,
      'Add at least one question before opening the form.'
    );

    const opened = await update(O, form.id, {
      fields: BOOTH_FIELDS,
      isOpen: true,
    });
    expect(opened.isOpen).toBe(true);
    const shown = await publicForm(await visitor(world), sources.items[0].id);
    expect(shown.closedReason).toBeNull();
    expect(shown.fields.map((field: Field) => field.label)).toEqual([
      'Name',
      'Email',
      'Interest',
      'Phone',
    ]);
  });

  test('6.1.2 two editors, one form', async ({ world }) => {
    const { community, O } = await createCommunity(world);
    const O2 = await addOrganizer(world, community);
    const form = await boothLeads(O, community.slug);

    const first = await O.api.patch(`/api/forms/${form.id}`, {
      data: { title: 'Saved by O', expectedUpdatedAt: form.updatedAt },
    });
    expect(first.status(), await first.text()).toBe(200);
    await expectError(
      await O2.api.patch(`/api/forms/${form.id}`, {
        data: { title: 'Saved by O2', expectedUpdatedAt: form.updatedAt },
      }),
      409,
      'Someone else edited this form. Reload to see their changes.'
    );
    const current = await (await O.api.get(`/api/forms/${form.id}`)).json();
    expect(current.title).toBe('Saved by O');
  });

  test('6.1.3 answered questions keep their data', async ({ world }) => {
    const { community, O } = await createCommunity(world);
    const form = await boothLeads(O, community.slug);
    const created = await submit(
      await visitor(world),
      form.sourceId,
      answers(form, {
        [form.field.Interest!.id]: form.field.Interest!.options![1]!.id,
        [form.field.Phone!.id]: { number: '09 7712 3456', countryCode: 'MM' },
      })
    );
    expect(created.status(), await created.text()).toBe(201);

    const changedType = asInput(form.fields).map((field) =>
      field.label === 'Interest' ? { ...field, type: 'checkboxes' } : field
    );
    await expectError(
      await O.api.patch(`/api/forms/${form.id}`, {
        data: { fields: changedType, expectedUpdatedAt: form.updatedAt },
      }),
      409,
      `"Interest" already has answers, so its type can't change.`
    );

    await update(O, form.id, {
      fields: asInput(form.fields).filter((field) => field.label !== 'Phone'),
    });
    const shown = await publicForm(await visitor(world), form.sourceId);
    expect(shown.fields.map((field: Field) => field.label)).not.toContain(
      'Phone'
    );
    const csv = await exportCsv(O, form.id);
    expect(csv).toContain('"Phone (deleted)"');
    // A leading + is a formula trigger, so the CSV quotes it like = and @.
    expect(csv).toContain(`"'+95977123456"`);
    expect(csv).toContain('"Code"');
  });

  test('6.1.4 duplicate', async ({ world }) => {
    const { community, O } = await createCommunity(world);
    const form = await boothLeads(O, community.slug);
    expect(
      (
        await submit(await visitor(world), form.sourceId, answers(form))
      ).status()
    ).toBe(201);
    await update(O, form.id, {
      fields: asInput(form.fields).filter((field) => field.label !== 'Phone'),
    });

    const response = await O.api.post(`/api/forms/${form.id}/duplicates`);
    expect(response.status(), await response.text()).toBe(201);
    const copy = await response.json();
    expect(copy.title).toBe(`${form.title} (copy)`);
    expect(copy.isOpen).toBe(false);
    expect(copy.submissionCount).toBe(0);
    expect(copy.fields.map((field: Field) => field.label)).toEqual([
      'Name',
      'Email',
      'Interest',
    ]);
    const originalIds = form.fields.flatMap((field) => [
      field.id,
      ...(field.options ?? []).map((option) => option.id),
    ]);
    for (const field of copy.fields as Field[]) {
      expect(originalIds).not.toContain(field.id);
      for (const option of field.options ?? []) {
        expect(originalIds).not.toContain(option.id);
      }
    }
    const sources = await (
      await O.api.get(`/api/forms/${copy.id}/sources`)
    ).json();
    expect(
      sources.items.map((source: { name: string }) => source.name)
    ).toEqual(['Default']);
    expect(await responseCount(copy.id)).toBe(0);
  });

  test('6.1.5 templates', async ({ world }) => {
    const { community, O, M } = await yangonDevs(world);
    const { O: O3 } = await createCommunity(world, await world.person('beta'));
    const created = await O.api.post(
      `/api/organizations/${community.slug}/form-templates`,
      { data: { name: 'Meetup intake', fields: BOOTH_FIELDS } }
    );
    expect(created.status(), await created.text()).toBe(201);
    const template = await created.json();

    const listed = await (
      await O.api.get(`/api/organizations/${community.slug}/form-templates`)
    ).json();
    expect(listed.items[0]).toMatchObject({
      id: template.id,
      isBuiltIn: false,
    });
    expect(listed.items.slice(1).length).toBeGreaterThan(0);
    expect(
      listed.items
        .slice(1)
        .every((item: { isBuiltIn: boolean }) => item.isBuiltIn)
    ).toBe(true);

    expect(
      (
        await O3.api.patch(`/api/form-templates/${template.id}`, {
          data: { name: 'Taken over' },
        })
      ).status()
    ).toBe(404);
    expect(
      (await O3.api.delete(`/api/form-templates/${template.id}`)).status()
    ).toBe(404);
    expect(
      (
        await M.api.get(`/api/organizations/${community.slug}/form-templates`)
      ).status()
    ).toBe(403);
    const [row] = await sql(`select name from form_template where id = $1`, [
      template.id,
    ]);
    expect(row?.name).toBe('Meetup intake');
  });
});

test.describe('Part 6.2: Visitor submits', () => {
  test('6.2.1 submit from the QR', async ({ world }) => {
    const { community, O } = await createCommunity(world);
    const form = await boothLeads(O, community.slug, {
      notifyUserIds: [O.userId],
    });
    const email = uniqueEmail('booth');

    const page = await (await world.anonymous()).newPage();
    await gotoHydrated(page, `/f/${form.sourceId}`);
    await page.getByLabel('Name').fill('Aye Aye');
    await page.getByLabel('Email').fill(email);
    // The radio is visually hidden under its chip, so click the chip as a visitor does.
    await page
      .getByRole('radiogroup', { name: 'Interest' })
      .getByText('Design', { exact: true })
      .click();
    await expect(page.getByLabel('Design')).toBeChecked();
    // The test site key passes on its own; submitting before that only scrolls to it.
    await expect(
      page.locator('input[name="cf-turnstile-response"]')
    ).not.toHaveValue('', { timeout: 15_000 });
    await page.getByRole('button', { name: 'Submit' }).click();
    await expect(page.getByText('Thank you!')).toBeVisible();
    await expect(
      page.getByText(`Your response to ${form.title} was sent to`)
    ).toBeVisible();

    const listed = await (
      await O.api.get(`/api/forms/${form.id}/submissions`)
    ).json();
    expect(listed.total).toBe(1);
    expect(listed.items[0].sourceName).toBe('Default');
    expect(listed.items[0].answers).toMatchObject({
      [form.field.Name!.id]: 'Aye Aye',
      [form.field.Email!.id]: email,
      [form.field.Interest!.id]: form.field.Interest!.options![0]!.id,
    });
    await waitForEmail(O.email, `New response: ${form.title}`);
  });

  test('6.2.2 answers are checked on the server', async ({ world }) => {
    const { community, O } = await createCommunity(world);
    const form = await boothLeads(O, community.slug, {
      notifyUserIds: [O.userId],
    });
    const request = await visitor(world);
    const { Name, Email, Interest, Phone } = form.field as Record<
      string,
      Field
    >;

    const missingName = await submit(request, form.sourceId, {
      [Email!.id]: uniqueEmail('lead'),
    });
    await expectError(missingName, 400);
    expect((await missingName.json()).data.details).toEqual([
      expect.objectContaining({ field: Name!.id }),
    ]);

    const badEmail = await submit(
      request,
      form.sourceId,
      answers(form, { [Email!.id]: 'not-an-email' })
    );
    await expectError(badEmail, 400);
    expect(await badEmail.text()).not.toContain('not-an-email');

    for (const extra of [
      { [Interest!.id]: 'not-an-option' },
      { unknownQuestion: 'hello' },
    ]) {
      await expectError(
        await submit(request, form.sourceId, answers(form, extra)),
        400
      );
    }
    expect(await responseCount(form.id)).toBe(0);

    const phone = await submit(
      request,
      form.sourceId,
      answers(form, {
        [Phone!.id]: { number: '09 7712 3456', countryCode: 'MM' },
      })
    );
    expect(phone.status(), await phone.text()).toBe(201);
    const [row] = await sql(
      `select answers from form_submission where form_id = $1`,
      [form.id]
    );
    expect(row?.answers[Phone!.id]).toBe('+95977123456');

    await waitForEmail(O.email, `New response: ${form.title}`);
    expect(await emailsTo(O.email, `New response: ${form.title}`)).toBe(1);
  });

  test('6.2.2 a file answer outside this form’s folder is refused', async ({
    world,
  }) => {
    const { community, O } = await createCommunity(world);
    const form = await boothLeads(O, community.slug);
    const withFile = await update(O, form.id, {
      fields: [
        ...asInput(form.fields),
        { type: 'file', label: 'CV', required: true },
      ],
    });
    const cv = withFile.fields.find((field: Field) => field.label === 'CV');
    const response = await submit(
      await visitor(world),
      form.sourceId,
      answers(form, {
        [cv.id]: {
          key: `organizations/${community.id}/forms/someone-else/${crypto.randomUUID()}.pdf`,
          name: 'cv.pdf',
        },
      })
    );
    await expectError(response, 400);
    expect((await response.json()).data.details).toEqual([
      expect.objectContaining({
        field: `${cv.id}.key`,
        message: 'Upload the file again.',
      }),
    ]);
    expect(await responseCount(form.id)).toBe(0);
  });

  test('6.2.3 form changed mid-visit', async ({ world }) => {
    const { community, O } = await createCommunity(world);
    const form = await boothLeads(O, community.slug);
    const request = await visitor(world);
    const { version } = await publicForm(request, form.sourceId);

    await update(O, form.id, {
      fields: [
        ...asInput(form.fields),
        { type: 'input', inputType: 'text', label: 'Company', required: true },
      ],
    });
    await expectError(
      await submit(request, form.sourceId, answers(form), version),
      409,
      'This form was just updated. Please refresh.'
    );
    expect(await responseCount(form.id)).toBe(0);
  });

  test('6.2.4 closed forms', async ({ world }) => {
    const { community, O } = await createCommunity(world);
    const form = await boothLeads(O, community.slug);
    const request = await visitor(world);
    const expectClosed = async (reason: string) => {
      expect((await publicForm(request, form.sourceId)).closedReason).toBe(
        reason
      );
      const before = await responseCount(form.id);
      await expectError(
        await submit(request, form.sourceId, answers(form)),
        409,
        'This form is no longer accepting responses.'
      );
      expect(await responseCount(form.id)).toBe(before);
    };

    await update(O, form.id, { isOpen: false });
    await expectClosed('closed');
    await update(O, form.id, { isOpen: true });

    await update(O, form.id, {
      closesAt: new Date(Date.now() - 60_000).toISOString(),
    });
    await expectClosed('expired');
    await update(O, form.id, { closesAt: null });

    expect((await submit(request, form.sourceId, answers(form))).status()).toBe(
      201
    );
    await update(O, form.id, { maxSubmissions: 1 });
    await expectClosed('full');
    await update(O, form.id, { maxSubmissions: null });

    const listIds = async (archived: boolean) =>
      (
        await (
          await O.api.get(
            `/api/organizations/${community.slug}/forms?archived=${archived}`
          )
        ).json()
      ).items.map((item: { id: string }) => item.id);
    await update(O, form.id, { archived: true });
    await expectClosed('archived');
    expect(await listIds(false)).not.toContain(form.id);
    expect(await listIds(true)).toContain(form.id);

    await update(O, form.id, { archived: false });
    expect(await listIds(false)).toContain(form.id);
    expect((await submit(request, form.sourceId, answers(form))).status()).toBe(
      201
    );
  });

  test('6.2.5 grid answers', async ({ world }) => {
    const { community, O } = await createCommunity(world);
    const form = await boothLeads(O, community.slug);
    const { rate, days } = await withGrids(O, form);
    const request = await visitor(world);
    const send = (grids: Record<string, unknown>) =>
      submit(request, form.sourceId, answers(form, grids));

    // Step 1: answers that don't fit the grid are refused.
    for (const grids of [
      { [rate.field.id]: { [rate.row.Food!]: rate.column.Good } },
      {
        [rate.field.id]: {
          [rate.row.Food!]: rate.column.Good,
          [rate.row.Venue!]: 'not-a-column',
        },
      },
      {
        [rate.field.id]: {
          [rate.row.Food!]: rate.column.Good,
          [rate.row.Venue!]: rate.column.Good,
          notARow: rate.column.Good,
        },
      },
      {
        [rate.field.id]: {
          [rate.row.Food!]: rate.column.Good,
          [rate.row.Venue!]: rate.column.Good,
        },
        [days.field.id]: { [days.row.AM!]: [days.column.Mon, days.column.Mon] },
      },
    ]) {
      await expectError(await send(grids), 400);
    }
    expect(await responseCount(form.id)).toBe(0);

    // Step 2: two visitors answer.
    const first = await send({
      [rate.field.id]: {
        [rate.row.Food!]: rate.column.Good,
        [rate.row.Venue!]: rate.column.Bad,
      },
      [days.field.id]: { [days.row.AM!]: [days.column.Mon, days.column.Wed] },
    });
    expect(first.status(), await first.text()).toBe(201);
    const second = await send({
      [rate.field.id]: {
        [rate.row.Food!]: rate.column.Good,
        [rate.row.Venue!]: rate.column.Good,
      },
    });
    expect(second.status(), await second.text()).toBe(201);

    // Step 3: Insights count each cell, and each row's answers.
    const stats = await (await O.api.get(`/api/forms/${form.id}/stats`)).json();
    const cells = (label: string) => {
      const grid = stats.grids.find(
        (item: { label: string }) => item.label === label
      );
      return [
        grid.answered,
        grid.rows.map(
          (row: { label: string; answered: number; counts: number[] }) => [
            row.label,
            row.answered,
            row.counts,
          ]
        ),
      ];
    };
    expect(cells('Rate')).toEqual([
      2,
      [
        ['Food', 2, [2, 0]],
        ['Venue', 2, [1, 1]],
      ],
    ]);
    expect(cells('Days')).toEqual([
      1,
      [
        ['AM', 1, [1, 0, 1]],
        ['PM', 0, [0, 0, 0]],
      ],
    ]);

    // Step 4: the CSV has a column per row.
    const firstRow = (csv: string) =>
      csv.split('\r\n').find((line) => line.includes('"Mon, Wed"'));
    const csv = await exportCsv(O, form.id);
    expect(csv).toContain(
      '"Rate [Food]","Rate [Venue]","Days [AM]","Days [PM]"'
    );
    expect(firstRow(csv)).toContain('"Good","Bad","Mon, Wed",""');

    // Step 5: a removed row and column keep their answers, and take no new ones.
    await update(O, form.id, {
      fields: [
        ...asInput(form.fields),
        {
          ...rate.field,
          rows: [{ id: rate.row.Food, label: 'Food' }],
          options: [{ id: rate.column.Good, label: 'Good' }],
        },
        {
          ...days.field,
          rows: days.field.rows,
          options: days.field.options,
        },
      ],
    });
    await expectError(
      await submit(
        await visitor(world),
        form.sourceId,
        answers(form, {
          [rate.field.id]: { [rate.row.Food!]: rate.column.Bad },
        })
      ),
      400
    );
    expect(await responseCount(form.id)).toBe(2);
    const after = await exportCsv(O, form.id);
    expect(after).toContain(
      '"Rate [Food]","Rate [Venue] (deleted)","Days [AM]","Days [PM]"'
    );
    expect(firstRow(after)).toContain('"Good","Bad","Mon, Wed",""');
  });

  test('6.2.6 visitor fills a grid', async ({ world }) => {
    const { community, O } = await createCommunity(world);
    const form = await boothLeads(O, community.slug);
    const { rate, days } = await withGrids(O, form);

    // Steps 1–2: a required row left empty blocks the submit.
    const page = await (await world.anonymous()).newPage();
    const submissions: string[] = [];
    page.on('request', (request) => {
      if (request.method() === 'POST' && request.url().includes('/submissions'))
        submissions.push(request.url());
    });
    await gotoHydrated(page, `/f/${form.sourceId}`);
    await page.getByLabel('Name').fill('Aye Aye');
    await page.getByLabel('Email').fill(uniqueEmail('grid'));
    const cell = (row: string, column: string) =>
      page
        .getByRole(row === 'AM' || row === 'PM' ? 'group' : 'radiogroup', {
          name: row,
          exact: true,
        })
        .getByLabel(column, { exact: true });
    await cell('Food', 'Good').check();
    await page.getByLabel('Name').click();
    await expect(
      page.getByText('Please choose an answer for each row.')
    ).toBeVisible();
    // With the bot check passed, only the answer check can stop this submit.
    await expect(
      page.locator('input[name="cf-turnstile-response"]')
    ).not.toHaveValue('', { timeout: 15_000 });
    await page.getByRole('button', { name: 'Submit' }).click();
    await expect(
      page.getByText('Please choose an answer for each row.')
    ).toBeVisible();
    await expect(page.getByText('Thank you!')).toBeHidden();

    // Step 3: unticking a row's last box leaves the row unanswered.
    await cell('Venue', 'Bad').check();
    await cell('AM', 'Mon').check();
    await cell('AM', 'Wed').check();
    await cell('AM', 'Mon').uncheck();
    await cell('PM', 'Tue').check();
    await cell('PM', 'Tue').uncheck();
    await expect(
      page.getByText('Please choose an answer for each row.')
    ).toBeHidden();
    await expect(
      page.locator('input[name="cf-turnstile-response"]')
    ).not.toHaveValue('', { timeout: 15_000 });
    await page.getByRole('button', { name: 'Submit' }).click();
    await expect(page.getByText('Thank you!')).toBeVisible();
    // The blocked submit in step 2 sent nothing.
    expect(submissions).toHaveLength(1);

    const [row] = await sql(
      `select answers from form_submission where form_id = $1`,
      [form.id]
    );
    expect(row?.answers[rate.field.id]).toEqual({
      [rate.row.Food!]: rate.column.Good,
      [rate.row.Venue!]: rate.column.Bad,
    });
    expect(row?.answers[days.field.id]).toEqual({
      [days.row.AM!]: [days.column.Wed],
    });

    // Step 4: the organizer opens the response, laid out row by row.
    const organizer = await O.context.newPage();
    await gotoHydrated(
      organizer,
      `/platform/${community.slug}/forms/${form.id}?tab=responses`
    );
    await organizer.getByRole('cell', { name: 'Good (1), Bad (1)' }).click();
    const answer = organizer
      .getByRole('dialog')
      .getByRole('listitem')
      .filter({ hasText: 'Venue' });
    await expect(answer).toHaveText(/Venue\s*Bad/);
  });

  test('6.2.7 join the community after submitting', async ({ world }) => {
    const { community, O } = await createCommunity(world);
    const form = await boothLeads(O, community.slug);
    const email = uniqueEmail('booth');

    const page = await (await world.anonymous()).newPage();
    await gotoHydrated(page, `/f/${form.sourceId}`);
    await page.getByLabel('Name').fill('Aye Aye');
    await page.getByLabel('Email').fill(email);
    await expect(
      page.locator('input[name="cf-turnstile-response"]')
    ).not.toHaveValue('', { timeout: 15_000 });
    await page.getByRole('button', { name: 'Submit' }).click();
    await expect(page.getByText('Thank you!')).toBeVisible();

    const joinFromThanks = page.getByRole('link', { name: 'Join Community' });
    await expect(joinFromThanks).toHaveAttribute(
      'href',
      `/community/${community.slug}`
    );
    await joinFromThanks.click();
    await expect(page).toHaveURL(`/community/${community.slug}`);
    await page.getByRole('button', { name: 'Join Community' }).click();
    await expect(page).toHaveURL(
      `/sign-in?redirectTo=/community/${community.slug}`
    );
    await expect(page.getByLabel('Sign in to continue')).toHaveValue(email);

    await page.getByRole('button', { name: 'Send Verification Email' }).click();
    await page.goto(await readMagicLink(email));
    await expect(page).toHaveURL(`/platform/${community.slug}/events`);
    await expect(page.getByText(`You joined ${community.name}.`)).toBeVisible();
    await page.getByRole('button', { name: 'Dismiss' }).click();
    await expect(page.getByText(`You joined ${community.name}.`)).toBeHidden();
    const [joined] = await sql(
      `select m.role from member m join "user" u on u.id = m.user_id
       where m.organization_id = $1 and u.email = $2`,
      [community.id, email]
    );
    expect(joined?.role).toBe('participant');
  });

  test('6.2.8 the organizer’s button after submitting', async ({ world }) => {
    const { community, O } = await createCommunity(world);
    const form = await boothLeads(O, community.slug);
    const current = await (await O.api.get(`/api/forms/${form.id}`)).json();
    const patch = (data: Record<string, unknown>) =>
      O.api.patch(`/api/forms/${form.id}`, {
        data: { ...data, expectedUpdatedAt: current.updatedAt },
      });

    const labelOnly = await patch({ successButtonLabel: 'Join Our Group' });
    await expectError(labelOnly, 400);
    expect((await labelOnly.json()).data.details).toEqual([
      expect.objectContaining({ field: 'successButtonUrl' }),
    ]);
    const notHttps = await patch({
      successButtonLabel: 'Join Our Group',
      successButtonUrl: 'http://t.me/booth-leads',
    });
    await expectError(notHttps, 400);
    expect(
      await (await O.api.get(`/api/forms/${form.id}`)).json()
    ).toMatchObject({
      successButtonLabel: null,
      successButtonUrl: null,
      updatedAt: current.updatedAt,
    });

    const url = 'https://t.me/booth-leads';
    expect(
      await update(O, form.id, {
        successButtonLabel: 'Join Our Telegram Group',
        successButtonUrl: url,
      })
    ).toMatchObject({
      successButtonLabel: 'Join Our Telegram Group',
      successButtonUrl: url,
    });

    const page = await (await world.anonymous()).newPage();
    await gotoHydrated(page, `/f/${form.sourceId}`);
    await page.getByLabel('Name').fill('Aye Aye');
    await page.getByLabel('Email').fill(uniqueEmail('booth'));
    await expect(
      page.locator('input[name="cf-turnstile-response"]')
    ).not.toHaveValue('', { timeout: 15_000 });
    await page.getByRole('button', { name: 'Submit' }).click();
    await expect(page.getByText('Thank you!')).toBeVisible();
    const button = page.getByRole('link', { name: 'Join Our Telegram Group' });
    await expect(button).toHaveAttribute('href', url);
    await expect(button).toHaveAttribute('target', '_blank');
    await expect(
      page.getByRole('link', { name: 'Join Community' })
    ).toHaveCount(0);

    await update(O, form.id, {
      successButtonLabel: null,
      successButtonUrl: null,
    });
    const publicForm = await (
      await page.request.get(`/api/public/form-sources/${form.sourceId}`)
    ).json();
    expect(publicForm.successButton).toBeNull();
  });
});

test.describe('Part 6.3: Responses and insights', () => {
  test('6.3.1 QR codes split responses', async ({ world }) => {
    const { community, O } = await createCommunity(world);
    const form = await boothLeads(O, community.slug);
    const created = await O.api.post(`/api/forms/${form.id}/sources`, {
      data: { name: 'Flyer' },
    });
    expect(created.status(), await created.text()).toBe(201);
    const flyer = await created.json();
    const request = await visitor(world);
    expect((await submit(request, form.sourceId, answers(form))).status()).toBe(
      201
    );
    const fromFlyer = await submit(request, flyer.id, answers(form));
    expect(fromFlyer.status()).toBe(201);

    const filtered = await (
      await O.api.get(`/api/forms/${form.id}/submissions?sourceId=${flyer.id}`)
    ).json();
    expect(filtered.total).toBe(1);
    expect(filtered.items[0]).toMatchObject({
      id: (await fromFlyer.json()).id,
      sourceName: 'Flyer',
    });

    const archived = await O.api.patch(`/api/form-sources/${flyer.id}`, {
      data: { archived: true },
    });
    expect(archived.status()).toBe(200);
    await expectError(await submit(request, flyer.id, answers(form)), 409);
    expect((await submit(request, form.sourceId, answers(form))).status()).toBe(
      201
    );

    expect((await O.api.delete(`/api/form-sources/${flyer.id}`)).status()).toBe(
      204
    );
    const [counts] = await sql(
      `select count(*) filter (where source_id = $2)::int as flyer,
              count(*)::int as total
       from form_submission where form_id = $1`,
      [form.id, flyer.id]
    );
    expect(counts).toEqual({ flyer: 0, total: 2 });
  });

  test('6.3.2 CSV export', async ({ world }) => {
    const { community, O } = await createCommunity(world);
    const form = await boothLeads(O, community.slug);
    expect(
      (
        await submit(
          await visitor(world),
          form.sourceId,
          answers(form, { [form.field.Name!.id]: '=HYPERLINK("x")' })
        )
      ).status()
    ).toBe(201);

    const [header, row] = (await exportCsv(O, form.id))
      .replace(/^﻿/, '')
      .split('\r\n');
    expect(header).toBe(
      '"Submitted at","QR","Name","Email","Interest","Phone"'
    );
    expect(row).toContain('"Default"');
    expect(row).toContain(`"'=HYPERLINK(""x"")"`);
    expect(
      await auditRows(community.id, 'form_responses.exported')
    ).toMatchObject([
      { actor_email: O.email, target_id: form.id, metadata: { rows: 1 } },
    ]);
  });

  test('6.3.3 delete one response', async ({ world }) => {
    const { community, O } = await createCommunity(world);
    const { O: O3 } = await createCommunity(world, await world.person('beta'));
    const form = await boothLeads(O, community.slug);
    const request = await visitor(world);
    const first = await (
      await submit(request, form.sourceId, answers(form))
    ).json();
    const second = await (
      await submit(request, form.sourceId, answers(form))
    ).json();

    expect(
      (
        await O3.api.delete(`/api/forms/${form.id}/submissions/${second.id}`)
      ).status()
    ).toBe(404);
    expect(
      (
        await O.api.delete(`/api/forms/${form.id}/submissions/${first.id}`)
      ).status()
    ).toBe(204);

    const listed = await (
      await O.api.get(`/api/forms/${form.id}/submissions`)
    ).json();
    expect(listed.items.map((item: { id: string }) => item.id)).toEqual([
      second.id,
    ]);
    const detail = await (await O.api.get(`/api/forms/${form.id}`)).json();
    expect(detail.submissionCount).toBe(1);
    expect(
      await auditRows(community.id, 'form_response.deleted')
    ).toMatchObject([{ actor_email: O.email, target_id: first.id }]);
  });

  test('6.3.4 insights', async ({ world }) => {
    const { community, O } = await createCommunity(world);
    const form = await boothLeads(O, community.slug);
    const first = await visitor(world);
    const second = await visitor(world);
    for (const request of [first, first, second, O.api]) {
      const viewed = await request.post(
        `/api/public/form-sources/${form.sourceId}/views`
      );
      expect(viewed.status()).toBe(204);
    }
    expect(
      (
        await submit(
          first,
          form.sourceId,
          answers(form, {
            [form.field.Interest!.id]: form.field.Interest!.options![0]!.id,
          })
        )
      ).status()
    ).toBe(201);

    const stats = await (await O.api.get(`/api/forms/${form.id}/stats`)).json();
    expect(stats).toMatchObject({
      views: 2,
      submissions: 1,
      conversionRate: 50,
    });
    expect(stats.sources).toEqual([
      expect.objectContaining({ name: 'Default', views: 2, submissions: 1 }),
    ]);
    const interest = stats.choices.find(
      (choice: { label: string }) => choice.label === 'Interest'
    );
    expect(interest.answered).toBe(1);
    expect(
      interest.options.map((option: { label: string; count: number }) => [
        option.label,
        option.count,
      ])
    ).toEqual([
      ['Design', 1],
      ['Code', 0],
    ]);
  });
});

test.describe('Part 6.4: Response emails', () => {
  test('6.4 steps 1–4: response emails go to current organizers only', async ({
    world,
  }) => {
    const { community, O, M, VOL } = await yangonDevs(world);
    const O2 = await addOrganizer(world, community);
    const form = await boothLeads(O, community.slug);
    const subject = `New response: ${form.title}`;

    await update(O, form.id, { notifyUserIds: [O.userId, O2.userId] });
    const request = await visitor(world);
    expect((await submit(request, form.sourceId, answers(form))).status()).toBe(
      201
    );
    await waitForEmail(O.email, subject);
    await waitForEmail(O2.email, subject);

    const current = await (await O.api.get(`/api/forms/${form.id}`)).json();
    await expectError(
      await O.api.patch(`/api/forms/${form.id}`, {
        data: {
          notifyUserIds: [M.userId],
          expectedUpdatedAt: current.updatedAt,
        },
      }),
      400,
      'Choose organizers of this workspace.'
    );
    const tooMany = await O.api.patch(`/api/forms/${form.id}`, {
      data: {
        notifyUserIds: [O.userId, O2.userId, M.userId, VOL.userId],
        expectedUpdatedAt: current.updatedAt,
      },
    });
    await expectError(tooMany, 400);
    expect((await tooMany.json()).data.details).toEqual([
      { field: 'notifyUserIds', message: 'Choose up to 3 organizers.' },
    ]);
    expect(
      (await (await O.api.get(`/api/forms/${form.id}`)).json()).notifyUserIds
    ).toEqual([O.userId, O2.userId]);

    const removed = await O.api.delete(
      `/api/members/${(await membership(community, O2))!.id}`
    );
    expect(removed.status(), await removed.text()).toBe(204);
    expect((await submit(request, form.sourceId, answers(form))).status()).toBe(
      201
    );
    await expect
      .poll(() => emailsTo(O.email, subject), { timeout: 15_000 })
      .toBe(2);
    expect(await emailsTo(O2.email, subject)).toBe(1);
  });

  test('6.4 step 5: email down still saves the response', async ({ world }) => {
    const { community, O } = await createCommunity(world);
    const form = await boothLeads(O, community.slug, {
      notifyUserIds: [O.userId],
    });
    await setEmailDown(true);
    const response = await submit(
      await visitor(world),
      form.sourceId,
      answers(form)
    );
    expect(response.status(), await response.text()).toBe(201);
    expect(await responseCount(form.id)).toBe(1);
  });
});

test.describe('Part 6.5: Access', () => {
  test('6.5 who can read and change forms', async ({ world }) => {
    const { community, O, M, VOL } = await yangonDevs(world);
    const { O: O3 } = await createCommunity(world, await world.person('beta'));
    const anonymous = await world.anonymous();
    const form = await boothLeads(O, community.slug);
    const calls = (api: APIRequestContext) => [
      api.get(`/api/organizations/${community.slug}/forms`),
      api.get(`/api/forms/${form.id}`),
      api.get(`/api/forms/${form.id}/submissions`),
      api.get(`/api/forms/${form.id}/sources`),
      api.patch(`/api/forms/${form.id}`, {
        data: { title: 'Taken over', expectedUpdatedAt: form.updatedAt },
      }),
      api.post(`/api/forms/${form.id}/sources`, { data: { name: 'Mine' } }),
      api.delete(`/api/forms/${form.id}`),
    ];
    for (const [caller, status] of [
      [M.api, 403],
      [VOL.api, 403],
      [O3.api, 404],
      [anonymous.request, 401],
    ] as const) {
      for (const response of await Promise.all(calls(caller))) {
        expect(response.status(), response.url()).toBe(status);
      }
    }
    const [row] = await sql(
      `select title, (select count(*)::int from form_source where form_id = form.id) as sources
       from form where id = $1`,
      [form.id]
    );
    expect(row).toEqual({ title: form.title, sources: 1 });
  });

  test('6.5 companies have forms, personal workspaces do not', async ({
    world,
  }) => {
    const company = await world.company();
    const A = await world.person('admin');
    await world.hire(company, A, { role: 'admin' });
    const P = await world.person('staff');
    await world.hire(company, P);

    const created = await A.api.post(
      `/api/organizations/${company.slug}/forms`,
      { data: { title: 'Expo Leads' } }
    );
    expect(created.status(), await created.text()).toBe(201);
    expect(
      (
        await P.api.post(`/api/organizations/${company.slug}/forms`, {
          data: { title: 'Mine' },
        })
      ).status()
    ).toBe(403);

    const personal = await personalSpace(A);
    expect(
      (await A.api.get(`/api/organizations/${personal.slug}/forms`)).status()
    ).toBe(404);
  });
});

test.describe('Part 6.6: Reliability', () => {
  test('6.6.1 last response slot', async ({ world }) => {
    const { community, O } = await createCommunity(world);
    const form = await boothLeads(O, community.slug, { maxSubmissions: 1 });
    // Each submit waits on Cloudflare first; a crowd makes the inserts overlap.
    const visitors = await Promise.all(
      Array.from({ length: 6 }, () => visitor(world))
    );
    const { version } = await publicForm(visitors[0]!, form.sourceId);

    const results = await Promise.all(
      visitors.map((request) =>
        submit(request, form.sourceId, answers(form), version)
      )
    );
    expect(statuses(results)).toEqual([201, 409, 409, 409, 409, 409]);
    expect(await responseCount(form.id)).toBe(1);
  });

  test('6.6.2 two saves at once', async ({ world }) => {
    const { community, O } = await createCommunity(world);
    const O2 = await addOrganizer(world, community);
    const form = await boothLeads(O, community.slug);
    const save = (person: Person, title: string) =>
      person.api.patch(`/api/forms/${form.id}`, {
        data: { title, expectedUpdatedAt: form.updatedAt },
      });

    const results = await Promise.all([save(O, 'From O'), save(O2, 'From O2')]);
    expect(statuses(results)).toEqual([200, 409]);
    const winner = results[0]!.status() === 200 ? 'From O' : 'From O2';
    const current = await (await O.api.get(`/api/forms/${form.id}`)).json();
    expect(current.title).toBe(winner);
  });
});

import {
  and,
  asc,
  count,
  desc,
  eq,
  inArray,
  isNull,
  lte,
  ne,
  or,
} from 'drizzle-orm';
import { db } from '~~/server/db';
import {
  card,
  cardRequest,
  cardSubscription,
  subscriptionPayment,
  subscriptionPaymentItem,
  subscriptionPlan,
  user,
} from '~~/server/db/schema';

export type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

export function listSubscriptionPlans() {
  return db
    .select({
      code: subscriptionPlan.code,
      name: subscriptionPlan.name,
      billingCycle: subscriptionPlan.billingCycle,
      priceMinor: subscriptionPlan.priceMinor,
      currency: subscriptionPlan.currency,
      isActive: subscriptionPlan.isActive,
    })
    .from(subscriptionPlan)
    .orderBy(asc(subscriptionPlan.priceMinor));
}

export function listActivePlansByCode(codes: string[]) {
  return db
    .select({
      code: subscriptionPlan.code,
      priceMinor: subscriptionPlan.priceMinor,
      currency: subscriptionPlan.currency,
    })
    .from(subscriptionPlan)
    .where(
      and(
        inArray(subscriptionPlan.code, codes),
        eq(subscriptionPlan.isActive, true)
      )
    );
}

export function runInTransaction<T>(work: (tx: Transaction) => Promise<T>) {
  return db.transaction(work);
}

export async function findCardSubscription(cardId: string) {
  const [row] = await db
    .select()
    .from(cardSubscription)
    .where(eq(cardSubscription.cardId, cardId))
    .limit(1);
  return row ?? null;
}

/**
 * Card payment: one submitted payment, one line, the card marked pending
 * approval. `null` when the card already has a payment waiting for review.
 */
export async function insertCardPayment(input: {
  organizationId: string;
  paidByUserId: string;
  receiptUrl: string;
  note: string;
  line: {
    cardId: string;
    planCode: string;
    startAt: Date;
    endAt: Date;
    amountMinor: number;
    currency: string;
  };
  /** Premium upgrades also open a design request for the card. */
  designRequest: typeof cardRequest.$inferInsert | null;
}) {
  const now = new Date();
  return db.transaction(async (tx) => {
    // The lock makes overlapping submissions for one card queue up, so the
    // second one sees the first and is refused.
    await tx
      .select({ id: card.id })
      .from(card)
      .where(eq(card.id, input.line.cardId))
      .for('update');
    const [waiting] = await tx
      .select({ id: subscriptionPayment.id })
      .from(subscriptionPaymentItem)
      .innerJoin(
        subscriptionPayment,
        eq(subscriptionPayment.id, subscriptionPaymentItem.paymentId)
      )
      .where(
        and(
          eq(subscriptionPaymentItem.cardId, input.line.cardId),
          eq(subscriptionPayment.status, 'submitted')
        )
      )
      .limit(1);
    if (waiting) return null;

    const [payment] = await tx
      .insert(subscriptionPayment)
      .values({
        organizationId: input.organizationId,
        paidByUserId: input.paidByUserId,
        receiptUrl: input.receiptUrl,
        note: input.note,
        status: 'submitted',
      })
      .returning({ id: subscriptionPayment.id });
    if (!payment) throw new Error('Payment insert returned no row.');

    await tx.insert(subscriptionPaymentItem).values({
      paymentId: payment.id,
      ...input.line,
    });

    let cardRequestId: string | null = null;
    if (input.designRequest) {
      const [request] = await tx
        .insert(cardRequest)
        .values(input.designRequest)
        .returning({ id: cardRequest.id });
      cardRequestId = request?.id ?? null;
      await tx
        .update(subscriptionPayment)
        .set({
          requestId: cardRequestId,
          note: `Existing design request (${cardRequestId})`,
          updatedAt: now,
        })
        .where(eq(subscriptionPayment.id, payment.id));
    }

    // Plan and period are applied on approval so a rejection leaves the card untouched.
    await tx
      .insert(cardSubscription)
      .values({
        cardId: input.line.cardId,
        status: 'pending_approval',
        isTrial: false,
      })
      .onConflictDoUpdate({
        target: cardSubscription.cardId,
        set: { status: 'pending_approval', updatedAt: now },
      });

    return { paymentId: payment.id, cardRequestId };
  });
}

/** Line items of an organization's payments, most recently added first. */
export function listOrganizationBillingHistory(organizationId: string) {
  return db
    .select({
      paymentId: subscriptionPayment.id,
      paymentStatus: subscriptionPayment.status,
      paymentCreatedAt: subscriptionPayment.createdAt,
      paymentUpdatedAt: subscriptionPayment.updatedAt,
      itemId: subscriptionPaymentItem.id,
      planCode: subscriptionPaymentItem.planCode,
      amountMinor: subscriptionPaymentItem.amountMinor,
      currency: subscriptionPaymentItem.currency,
      startAt: subscriptionPaymentItem.startAt,
      endAt: subscriptionPaymentItem.endAt,
      planName: subscriptionPlan.name,
      cardFirstName: card.firstName,
      cardLastName: card.lastName,
    })
    .from(subscriptionPaymentItem)
    .innerJoin(
      subscriptionPayment,
      eq(subscriptionPayment.id, subscriptionPaymentItem.paymentId)
    )
    .leftJoin(card, eq(card.id, subscriptionPaymentItem.cardId))
    .leftJoin(
      subscriptionPlan,
      eq(subscriptionPlan.code, subscriptionPaymentItem.planCode)
    )
    .where(eq(subscriptionPayment.organizationId, organizationId))
    .orderBy(
      desc(subscriptionPayment.createdAt),
      desc(subscriptionPaymentItem.id)
    );
}

/** Whether a payment or card request already uses this receipt file. */
export async function existsReceiptKey(key: string) {
  const [payment] = await db
    .select({ id: subscriptionPayment.id })
    .from(subscriptionPayment)
    .where(eq(subscriptionPayment.receiptUrl, key))
    .limit(1);
  if (payment) return true;
  const [request] = await db
    .select({ id: cardRequest.id })
    .from(cardRequest)
    .where(eq(cardRequest.paymentReceiptUrl, key))
    .limit(1);
  return !!request;
}

export async function findPaymentReceiptKey(paymentId: string) {
  const [row] = await db
    .select({ receiptUrl: subscriptionPayment.receiptUrl })
    .from(subscriptionPayment)
    .where(eq(subscriptionPayment.id, paymentId))
    .limit(1);
  return row?.receiptUrl ?? null;
}

export async function findPayer(userId: string | null) {
  if (!userId) return null;
  const [row] = await db
    .select({ email: user.email, name: user.name })
    .from(user)
    .where(eq(user.id, userId))
    .limit(1);
  return row ?? null;
}

export async function findPaymentForReview(tx: Transaction, paymentId: string) {
  const [payment] = await tx
    .select()
    .from(subscriptionPayment)
    .where(eq(subscriptionPayment.id, paymentId))
    .limit(1);
  return payment ?? null;
}

export function listPaymentItems(tx: Transaction, paymentId: string) {
  return tx
    .select()
    .from(subscriptionPaymentItem)
    .where(eq(subscriptionPaymentItem.paymentId, paymentId));
}

/** Moves a submitted payment to its decision; null if someone decided it first. */
export async function decideSubmittedPayment(
  tx: Transaction,
  paymentId: string,
  decision: { status: 'approved' | 'rejected'; note: string | null }
) {
  const now = new Date();
  const [updated] = await tx
    .update(subscriptionPayment)
    .set({
      ...decision,
      approvedAt: decision.status === 'approved' ? now : null,
      updatedAt: now,
    })
    .where(
      and(
        eq(subscriptionPayment.id, paymentId),
        eq(subscriptionPayment.status, 'submitted')
      )
    )
    .returning();
  return updated ?? null;
}

export async function activatePaidSubscription(
  tx: Transaction,
  item: typeof subscriptionPaymentItem.$inferSelect,
  now = new Date()
) {
  const values = {
    planCode: item.planCode,
    status: 'active',
    isTrial: false,
    currentPeriodStartAt: item.startAt,
    currentPeriodEndAt: item.endAt,
    lastPaymentItemId: item.id,
    activatedAt: now,
    expiredAt: null,
  };
  if (!item.cardId) return;
  await tx
    .insert(cardSubscription)
    .values({ cardId: item.cardId, ...values })
    .onConflictDoUpdate({
      target: cardSubscription.cardId,
      set: { ...values, updatedAt: now },
    });
}

/** Persists expiry for trials and paid periods that have ended. */
export async function expireLapsedSubscriptions(now = new Date()) {
  const expired = await db
    .update(cardSubscription)
    .set({ status: 'expired', expiredAt: now, updatedAt: now })
    .where(
      or(
        and(
          eq(cardSubscription.status, 'trial'),
          lte(cardSubscription.trialEndAt, now)
        ),
        and(
          inArray(cardSubscription.status, ['active', 'grace']),
          lte(cardSubscription.currentPeriodEndAt, now)
        )
      )
    )
    .returning({ id: cardSubscription.id });
  return expired.length;
}

const LINKED_REQUEST_ID = /^(?:New|Existing) design request \(([^)]+)\)$/;

/** Card request linked to a payment (by column, or the legacy note format). */
export function linkedCardRequestId(payment: {
  requestId: string | null;
  note: string | null;
}) {
  return (
    payment.requestId || payment.note?.match(LINKED_REQUEST_ID)?.[1] || null
  );
}

export async function listPaymentsForReview(filter: {
  status?: string;
  limit: number;
  offset: number;
}) {
  const where = and(
    ne(subscriptionPayment.status, 'trial'),
    filter.status ? eq(subscriptionPayment.status, filter.status) : undefined
  );
  const [payments, [totals]] = await Promise.all([
    db
      .select({
        payment: subscriptionPayment,
        payerName: user.name,
        payerEmail: user.email,
      })
      .from(subscriptionPayment)
      .leftJoin(user, eq(user.id, subscriptionPayment.paidByUserId))
      .where(where)
      .orderBy(desc(subscriptionPayment.createdAt))
      .limit(filter.limit)
      .offset(filter.offset),
    db.select({ total: count() }).from(subscriptionPayment).where(where),
  ]);

  const paymentIds = payments.map((row) => row.payment.id);
  const requestIds = payments
    .map((row) => linkedCardRequestId(row.payment))
    .filter((id): id is string => !!id);

  const [items, requests] = await Promise.all([
    paymentIds.length
      ? db
          .select()
          .from(subscriptionPaymentItem)
          .where(inArray(subscriptionPaymentItem.paymentId, paymentIds))
      : Promise.resolve([]),
    requestIds.length
      ? db
          .select({ id: cardRequest.id, status: cardRequest.status })
          .from(cardRequest)
          .where(inArray(cardRequest.id, requestIds))
      : Promise.resolve([]),
  ]);

  return { payments, items, requests, total: totals?.total ?? 0 };
}

function periodRows() {
  return db
    .select({
      id: subscriptionPaymentItem.id,
      paymentId: subscriptionPaymentItem.paymentId,
      cardId: subscriptionPaymentItem.cardId,
      cardFirstName: card.firstName,
      cardLastName: card.lastName,
      planCode: subscriptionPaymentItem.planCode,
      planName: subscriptionPlan.name,
      amountMinor: subscriptionPaymentItem.amountMinor,
      currency: subscriptionPaymentItem.currency,
      status: subscriptionPayment.status,
      startAt: subscriptionPaymentItem.startAt,
      endAt: subscriptionPaymentItem.endAt,
    })
    .from(subscriptionPaymentItem)
    .innerJoin(
      subscriptionPayment,
      eq(subscriptionPayment.id, subscriptionPaymentItem.paymentId)
    )
    .leftJoin(card, eq(card.id, subscriptionPaymentItem.cardId))
    .leftJoin(
      subscriptionPlan,
      eq(subscriptionPlan.code, subscriptionPaymentItem.planCode)
    );
}

export function listCardPeriodRows(cardId: string) {
  return periodRows()
    .where(eq(subscriptionPaymentItem.cardId, cardId))
    .orderBy(desc(subscriptionPaymentItem.startAt));
}

export function listUserPeriodRows(userId: string) {
  return periodRows()
    .where(eq(card.userId, userId))
    .orderBy(desc(subscriptionPaymentItem.startAt));
}

export async function findCardForPeriod(tx: Transaction, cardId: string) {
  const [row] = await tx
    .select({
      id: card.id,
      organizationId: card.organizationId,
      userId: card.userId,
    })
    .from(card)
    .where(and(eq(card.id, cardId), isNull(card.removedAt)))
    .limit(1);
  return row ?? null;
}

export async function findSubscriptionForPeriod(
  tx: Transaction,
  cardId: string
) {
  const [row] = await tx
    .select()
    .from(cardSubscription)
    .where(eq(cardSubscription.cardId, cardId))
    .limit(1);
  return row ?? null;
}

export async function cardHasSubmittedPayment(tx: Transaction, cardId: string) {
  const [row] = await tx
    .select({ id: subscriptionPayment.id })
    .from(subscriptionPaymentItem)
    .innerJoin(
      subscriptionPayment,
      eq(subscriptionPayment.id, subscriptionPaymentItem.paymentId)
    )
    .where(
      and(
        eq(subscriptionPaymentItem.cardId, cardId),
        eq(subscriptionPayment.status, 'submitted')
      )
    )
    .limit(1);
  return Boolean(row);
}

export async function findPlan(tx: Transaction, code: string) {
  const [row] = await tx
    .select({
      code: subscriptionPlan.code,
      currency: subscriptionPlan.currency,
      isActive: subscriptionPlan.isActive,
    })
    .from(subscriptionPlan)
    .where(eq(subscriptionPlan.code, code))
    .limit(1);
  return row ?? null;
}

export async function findActivePlan(tx: Transaction, code: string) {
  const plan = await findPlan(tx, code);
  return plan?.isActive ? plan : null;
}

export async function insertStaffPeriod(
  tx: Transaction,
  input: {
    organizationId: string;
    paidByUserId: string;
    status: 'trial' | 'approved';
    cardId: string;
    planCode: string;
    startAt: Date;
    endAt: Date;
    amountMinor: number;
    currency: string;
    now: Date;
  }
) {
  const [payment] = await tx
    .insert(subscriptionPayment)
    .values({
      organizationId: input.organizationId,
      paidByUserId: input.paidByUserId,
      receiptUrl: null,
      paymentMethod: 'system',
      status: input.status,
      createdAt: input.now,
      updatedAt: input.now,
    })
    .returning({ id: subscriptionPayment.id });
  if (!payment) throw new Error('Period payment insert returned no row.');

  const [item] = await tx
    .insert(subscriptionPaymentItem)
    .values({
      paymentId: payment.id,
      cardId: input.cardId,
      planCode: input.planCode,
      startAt: input.startAt,
      endAt: input.endAt,
      amountMinor: input.amountMinor,
      currency: input.currency,
      createdAt: input.now,
      updatedAt: input.now,
    })
    .returning({ id: subscriptionPaymentItem.id });
  if (!item) throw new Error('Period item insert returned no row.');
  return { paymentId: payment.id, itemId: item.id };
}

export async function saveCurrentPeriod(
  tx: Transaction,
  input: {
    cardId: string;
    planCode: string;
    startAt: Date;
    endAt: Date;
    itemId: string;
    now: Date;
  }
) {
  const values = {
    planCode: input.planCode,
    status: 'active',
    isTrial: false,
    currentPeriodStartAt: input.startAt,
    currentPeriodEndAt: input.endAt,
    lastPaymentItemId: input.itemId,
    activatedAt: input.now,
    expiredAt: null,
    updatedAt: input.now,
  };
  await tx
    .insert(cardSubscription)
    .values({ cardId: input.cardId, ...values })
    .onConflictDoUpdate({
      target: cardSubscription.cardId,
      set: values,
    });
}

export async function findPaymentItemForEdit(tx: Transaction, itemId: string) {
  const [row] = await tx
    .select()
    .from(subscriptionPaymentItem)
    .where(eq(subscriptionPaymentItem.id, itemId))
    .limit(1);
  return row ?? null;
}

export async function updatePaymentItemAmount(
  tx: Transaction,
  itemId: string,
  values: { amountMinor: number; now: Date }
) {
  await tx
    .update(subscriptionPaymentItem)
    .set({ amountMinor: values.amountMinor, updatedAt: values.now })
    .where(eq(subscriptionPaymentItem.id, itemId));
}

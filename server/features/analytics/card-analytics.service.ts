import {
  aggregateCardInteractions,
  type CardAnalyticsScope,
} from '~~/server/features/analytics/card-analytics.repository';
import { insertCardInteraction } from '~~/server/features/analytics/card-interaction.repository';
import {
  listWorkspaceCards,
  type CardWithContext,
} from '~~/server/features/card/card.repository';
import { cardActivity } from '~~/server/features/card/card.service';
import { openAssignmentId } from '~~/server/features/organization/company.service';
import {
  EMAIL_VCF_DOWNLOAD,
  type AnalyticsQuery,
  type CardAnalyticsSummary,
} from '~~/shared/contracts/analytics';
import {
  OTHER_LINK_LABELS,
  SOCIAL_MEDIA_LINK_LABELS,
} from '~~/shared/constants/card-link-options';
import {
  analyticsChartDays,
  analyticsPeriodStart,
} from '~~/shared/utils/analytics-period';

const SOCIAL_LABELS = new Set(
  SOCIAL_MEDIA_LINK_LABELS.map((label) => label.toLowerCase())
);
const OTHER_LABELS = new Set(
  OTHER_LINK_LABELS.map((label) => label.toLowerCase())
);
const KNOWN_LABEL_BY_LOWER = new Map(
  [...SOCIAL_MEDIA_LINK_LABELS, ...OTHER_LINK_LABELS].map((label) => [
    label.toLowerCase(),
    label,
  ])
);

/** Which link labels the cards in scope actually show, for zero-filled charts. */
function configuredLinkLabels(
  cards: { socials: { label: string }[] | null }[]
) {
  const social = new Set<string>();
  const other = new Map<string, string>();
  for (const { socials } of cards) {
    for (const link of socials ?? []) {
      const label = String(link?.label || '').trim();
      const lower = label.toLowerCase();
      if (!lower) continue;
      const canonical = KNOWN_LABEL_BY_LOWER.get(lower) || label;
      if (SOCIAL_LABELS.has(lower)) social.add(canonical);
      else other.set(lower, canonical);
    }
  }
  const knownOther = OTHER_LINK_LABELS.filter((label) =>
    other.has(label.toLowerCase())
  );
  const customOther = [...other.entries()]
    .filter(([lower]) => !OTHER_LABELS.has(lower))
    .map(([, label]) => label)
    .sort((a, b) => a.localeCompare(b));
  return {
    socialConfiguredLabels: SOCIAL_MEDIA_LINK_LABELS.filter((label) =>
      social.has(label)
    ),
    otherConfiguredLabels: [...knownOther, ...customOther],
  };
}

async function summarize(
  scope: CardAnalyticsScope,
  query: AnalyticsQuery,
  coversAllCards: boolean
): Promise<CardAnalyticsSummary> {
  const { cardLinks, dailyViews, ...interactions } =
    await aggregateCardInteractions(
      scope,
      analyticsPeriodStart(query.period),
      query.tzOffset
    );
  // Every day in the period, so a quiet day shows as 0 instead of being skipped.
  const viewsByDay = new Map(dailyViews.map((row) => [row.date, row.count]));
  const days = analyticsChartDays(
    query.period,
    dailyViews.map((row) => row.date),
    query.tzOffset
  );
  return {
    coversAllCards,
    period: query.period,
    ...interactions,
    dailyViews: days.map((day) => ({
      date: day.key,
      count: viewsByDay.get(day.key) ?? 0,
    })),
    ...configuredLinkLabels(cardLinks),
  };
}

/**
 * Personal-workspace owners see every card there; community managers get
 * community insights instead, so in communities everyone sees only their card.
 */
export function summarizeOrganizationAnalytics(params: {
  organizationId: string;
  viewerUserId: string;
  viewerSeesAllCards: boolean;
  query: AnalyticsQuery;
}) {
  const { query } = params;
  return summarize(
    {
      organizationId: params.organizationId,
      holderUserId: params.viewerSeesAllCards ? undefined : params.viewerUserId,
      cardId: query.cardId,
    },
    query,
    params.viewerSeesAllCards
  );
}

/** Every card the user holds, across personal, community and company workspaces. */
export async function summarizeWorkspaceAnalytics(
  userId: string,
  query: AnalyticsQuery
) {
  const cards = await listWorkspaceCards(userId);
  const cardIds = cards.map((row) => row.card.id);
  const scopedIds = query.cardId
    ? cardIds.filter((id) => id === query.cardId)
    : cardIds;
  if (query.cardId && !scopedIds.length) throw notFound('Card');
  if (!scopedIds.length) {
    return {
      coversAllCards: true,
      period: query.period,
      totalStats: [],
      dailyViews: [],
      socialClicks: [],
      linkClicks: [],
      saveActions: [],
      socialConfiguredLabels: [],
      otherConfiguredLabels: [],
    } satisfies CardAnalyticsSummary;
  }
  return summarize({ cardIds: scopedIds, holderUserId: userId }, query, true);
}

/** A "Save contact" button in an email; counted apart from the card page's own button. */
export async function recordEmailVcardDownload(row: CardWithContext) {
  if (cardActivity(row) !== 'ok') return;
  await insertCardInteraction({
    cardId: row.card.id,
    organizationId: row.card.organizationId,
    userId: row.card.userId,
    cardAssignmentId: await openAssignmentId(row.card.id),
    type: 'save_action',
    metadata: { action: EMAIL_VCF_DOWNLOAD },
  });
}

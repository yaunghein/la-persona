import { type TimezoneOffset, viewerRecentDays } from './datetime';

export const ANALYTICS_PERIODS = ['all', '7d', '30d', '90d'] as const;

export type AnalyticsPeriod = (typeof ANALYTICS_PERIODS)[number];

export const DEFAULT_ANALYTICS_PERIOD: AnalyticsPeriod = 'all';

export const ANALYTICS_PERIOD_OPTIONS: {
  label: string;
  value: AnalyticsPeriod;
}[] = [
  { label: 'All Time', value: 'all' },
  { label: '7 Days', value: '7d' },
  { label: '30 Days', value: '30d' },
  { label: '90 Days', value: '90d' },
];

/** Days in a fixed period; `null` for all time. */
export function analyticsPeriodDays(period: AnalyticsPeriod) {
  if (period === 'all') return null;
  if (period === '90d') return 90;
  if (period === '30d') return 30;
  return 7;
}

export function analyticsPeriodStart(
  period: AnalyticsPeriod,
  now = new Date()
) {
  const days = analyticsPeriodDays(period);
  if (days === null) return new Date(0);
  const start = new Date(now);
  start.setDate(start.getDate() - days);
  return start;
}

/**
 * The days a daily chart covers. All time starts at the first recorded day
 * (`YYYY-MM-DD` keys) and spans at least a week, so a quiet chart still reads
 * as a timeline.
 */
export function analyticsChartDays(
  period: AnalyticsPeriod,
  recordedDays: string[],
  timezoneOffset?: TimezoneOffset
) {
  const days = analyticsPeriodDays(period);
  if (days !== null) return viewerRecentDays(days + 1, timezoneOffset);
  const today = viewerRecentDays(1, timezoneOffset)[0]!.key;
  const first = [...recordedDays].sort()[0] ?? today;
  const span = (Date.parse(today) - Date.parse(first)) / 86_400_000 + 1;
  return viewerRecentDays(Math.max(span, 8), timezoneOffset);
}

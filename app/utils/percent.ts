/** Whole-number share of `whole`, capped at 100; 0 when there is nothing to divide by. */
export function percent(part: number, whole: number) {
  if (!whole) return 0;
  return Math.min(100, Math.round((part / whole) * 100));
}

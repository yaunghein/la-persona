/** The community joined in this tab, so the page they land on can welcome them. */
export function useJustJoinedCommunity() {
  return useState<string | null>('organization:just-joined', () => null);
}

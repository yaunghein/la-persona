/**
 * Back to the page the user came from, or `fallback` when this page was opened
 * directly (new tab, link). Tabs push their own history entries, so it skips
 * every entry added since this page opened.
 */
export function useBackNavigation(fallback: () => unknown) {
  const router = useRouter();
  const entry = router.options.history.state;
  const entryPosition =
    typeof entry.back === 'string' && typeof entry.position === 'number'
      ? entry.position
      : null;

  return () => {
    const position = router.options.history.state.position;
    if (entryPosition === null || typeof position !== 'number') {
      fallback();
      return;
    }
    router.go(entryPosition - position - 1);
  };
}

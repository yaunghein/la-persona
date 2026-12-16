// A signed-out visitor pressed Join; the join finishes when the sign-in link
// brings them back. Only their own click records it, so no URL can make
// someone join. Local storage because email apps often open the link in a new
// tab, and it expires with the link (30 minutes).
const STORAGE_KEY = 'lp-pending-community-join';
const EXPIRES_AFTER_MS = 30 * 60 * 1000;

export function rememberCommunityJoin(slug: string) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ slug, at: Date.now() }));
  } catch {
    // Storage off: they press Join again after signing in.
  }
}

/** True once if this visitor asked to join `slug` and hasn't yet. */
export function takeCommunityJoin(slug: string) {
  try {
    const pending = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
    if (pending?.slug !== slug) return false;
    localStorage.removeItem(STORAGE_KEY);
    return Date.now() - pending.at < EXPIRES_AFTER_MS;
  } catch {
    return false;
  }
}

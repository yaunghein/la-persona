// Session storage, not local: forms run on shared booth devices, so the hint
// must not outlive the visitor's tab.
const STORAGE_KEY = 'lp-sign-in-email';

/** Remembers the email a visitor just gave us, to prefill signing in later in this tab. */
export function rememberSignInEmail(email: string) {
  try {
    sessionStorage.setItem(STORAGE_KEY, email);
  } catch {
    // Storage off: sign-in just starts empty.
  }
}

export function recallSignInEmail() {
  try {
    return sessionStorage.getItem(STORAGE_KEY) ?? '';
  } catch {
    return '';
  }
}

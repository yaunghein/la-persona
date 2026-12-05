import { env } from '~~/env';

const SITEVERIFY_URL =
  'https://challenges.cloudflare.com/turnstile/v0/siteverify';
// Our own setup is wrong, not the visitor; surface it as a 5xx error log.
const CONFIGURATION_ERRORS = ['missing-input-secret', 'invalid-input-secret'];

/** Whether Cloudflare accepts a Turnstile token. Each token passes only once. */
export async function verifyTurnstileToken(token: string) {
  const result = await $fetch<{ success: boolean; 'error-codes'?: string[] }>(
    SITEVERIFY_URL,
    {
      method: 'POST',
      body: { secret: env.TURNSTILE_SECRET_KEY, response: token },
      timeout: 5000,
    }
  ).catch(() => {
    throw upstreamFailed('Could not run the spam check. Please try again.');
  });
  if (
    result['error-codes']?.some((code) => CONFIGURATION_ERRORS.includes(code))
  ) {
    throw upstreamFailed('Could not run the spam check. Please try again.');
  }
  return result.success;
}

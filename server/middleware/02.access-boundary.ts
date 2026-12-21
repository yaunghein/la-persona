import type { H3Event } from 'h3';
import { env } from '~~/env';

const STATE_CHANGING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
// Anonymous analytics pings carry no authority, and a client without `Origin`
// can already send them, so the CSRF check would only drop real visitors
// (in-app webviews sending `Origin: null`, translation proxies).
const CROSS_SITE_ALLOWED_PATHS =
  /^\/api\/public\/(cards\/[^/]+\/interactions|form-sources\/[^/]+\/views)$/;

/**
 * Fail-closed API perimeter. A route that forgets its policy check is still
 * protected by the prefix it lives under:
 *
 * | Prefix                     | Who                                       |
 * | -------------------------- | ----------------------------------------- |
 * | `/api/public/**`           | anyone                                    |
 * | `/api/_nuxt_icon/**`       | anyone (public icon SVGs for @nuxt/icon)  |
 * | `/api/auth/organization/**`| nobody over HTTP (app uses its own API)   |
 * | `/api/auth/admin/**`       | platform admins (404 for everyone else)   |
 * | `/api/auth/**`             | anyone (better-auth enforces its own rules)|
 * | `/api/admin/**`            | platform admins (404 for everyone else)   |
 * | any other `/api/**`        | signed-in users (401 otherwise)           |
 *
 * Route handlers still authorize the specific resource (`authorize*Access`).
 */
export default defineEventHandler((event) => {
  const path = event.path.split('?')[0] || '';
  if (!path.startsWith('/api/')) return;

  assertSameOriginWrite(event, path);

  if (path.startsWith('/api/public/')) return;
  // Icons missing from the client bundle load from here, on public pages too.
  if (path.startsWith('/api/_nuxt_icon/') && event.method === 'GET') return;

  if (path.startsWith('/api/auth/')) {
    if (path.startsWith('/api/auth/organization/')) throw notFound();
    if (path.startsWith('/api/auth/admin/')) assertPlatformAdmin(event);
    return;
  }

  if (path.startsWith('/api/admin/')) {
    assertPlatformAdmin(event);
    return;
  }

  if (!event.context.principal) throw unauthorized();
});

function assertPlatformAdmin(event: H3Event) {
  if (!event.context.principal?.isPlatformAdmin) throw notFound();
}

/**
 * CSRF defence for cookie-authenticated writes: browsers always send `Origin`
 * on cross-site POST/PUT/PATCH/DELETE, so a mismatch means a forged request.
 * better-auth applies its own origin check to `/api/auth/**`.
 */
function assertSameOriginWrite(event: H3Event, path: string) {
  if (!STATE_CHANGING_METHODS.has(event.method)) return;
  if (path.startsWith('/api/auth/')) return;
  if (CROSS_SITE_ALLOWED_PATHS.test(path)) return;

  const origin = getRequestHeader(event, 'origin');
  if (!origin) {
    // Non-browser clients (no cookies sent cross-site) omit Origin; browsers mark fetch metadata.
    const fetchSite = getRequestHeader(event, 'sec-fetch-site');
    if (fetchSite && fetchSite !== 'same-origin' && fetchSite !== 'none') {
      enrichLog(event, { cross_site: { fetch_site: fetchSite } });
      throw forbidden('Cross-site request blocked.', 'cross_site_request');
    }
    return;
  }

  const allowedHosts = new Set([
    getRequestHost(event, { xForwardedHost: true }),
    new URL(env.BASE_URL).host,
  ]);
  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    enrichLog(event, { cross_site: { origin_host: origin.slice(0, 100) } });
    throw forbidden('Cross-site request blocked.', 'cross_site_request');
  }
  if (!allowedHosts.has(originHost)) {
    enrichLog(event, { cross_site: { origin_host: originHost } });
    throw forbidden('Cross-site request blocked.', 'cross_site_request');
  }
}

// Removes attributes the browser ignores anyway, so they stop flooding the console:
// - NuxtImg (also behind UAvatar) server-renders an inline onerror="…" handler, which the
//   CSP (script-src-attr 'none') blocks. Dropping it keeps the policy strict.
// - nuxt-security adds `integrity` to Nuxt's `<link rel="preload" as="fetch">` app manifest,
//   but browsers only check SRI on script and style preloads. Other integrity hashes stay.
const NUXT_IMG_ONERROR =
  ' onerror="this.setAttribute(&#39;data-error&#39;, 1)"';
const FETCH_PRELOAD_INTEGRITY =
  /(<link\b[^>]*?) integrity="[^"]*"([^>]*\bas="fetch")/g;

export default defineNitroPlugin((nitroApp) => {
  // render:response, not render:html: nuxt-security's plugins register their render:html
  // hooks after this one, so the integrity attribute only exists once rendering is done.
  nitroApp.hooks.hook('render:response', (response) => {
    if (typeof response.body !== 'string') return;
    response.body = response.body
      .replace(FETCH_PRELOAD_INTEGRITY, '$1$2')
      .replaceAll(NUXT_IMG_ONERROR, '');
  });
});

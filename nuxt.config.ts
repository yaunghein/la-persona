// Build-time values only. Runtime env is validated and read through `~~/env`.
// Crawlers need an absolute og:image. Pages override it via usePageSeo.
const DEFAULT_OG_IMAGE = `${(process.env.BASE_URL || '').replace(/\/$/, '')}/og.png`;

// E2E runs send every request from one IP, so per-IP limits would fail the suite.
const RATE_LIMITS_DISABLED = process.env.DISABLE_RATE_LIMITS === 'true';
// Staging only: a cron run every few minutes keeps Railway Serverless from
// putting the container to sleep. Tasks can still run by hand via runTask.
const SCHEDULED_TASKS_DISABLED = process.env.DISABLE_SCHEDULED_TASKS === 'true';
// Railway's edge sets X-Real-IP to the connecting IP. The default reads the
// first X-Forwarded-For entry, which the client writes, so a bot could pick
// a new IP on every request.
const CLIENT_IP_HEADER = 'x-real-ip';
const rateLimit = (tokensPerInterval: number) =>
  RATE_LIMITS_DISABLED
    ? false
    : { tokensPerInterval, interval: 300000, ipHeader: CLIENT_IP_HEADER };

// Each deploy reads images and takes uploads from its own bucket only.
const BUCKET_HOST = `${process.env.AWS_BUCKET_NAME}.s3.${process.env.AWS_REGION}.amazonaws.com`;
const LEGACY_BUCKET_HOST = `${process.env.AWS_BUCKET_NAME}.s3.amazonaws.com`;

// Feature modules under app/features/<domain>. Components auto-import with the
// domain as prefix (features/event/components/create-slideover.vue -> <EventCreateSlideover>).
const FEATURE_DOMAINS = [
  'admin',
  'analytics',
  'audit',
  'auth',
  'billing',
  'card',
  'contact',
  'event',
  'feedback',
  'form',
  'marketing',
  'media',
  'onboarding',
  'opportunity',
  'organization',
] as const;

const toPascalCase = (value: string) =>
  value.replace(/(^|-)(\w)/g, (_, __, letter: string) => letter.toUpperCase());

export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: true },
  modules: [
    '@nuxt/ui',
    'nuxt-email-renderer',
    '@vueuse/nuxt',
    'nuxt-gtag',
    'nuxt-security',
    '@nuxt/image',
  ],
  image: {
    quality: 80,
    domains: [BUCKET_HOST, LEGACY_BUCKET_HOST],
    ipx: {
      // 30 days. S3 keys are unique per upload; rename public/ images when replacing them.
      // TODO: when traffic grows, put Cloudflare in front so /_ipx is cached at the edge
      // and each image is converted once instead of once per visitor.
      maxAge: 60 * 60 * 24 * 30,
      modifiers: {
        format: 'webp',
      },
    },
  },
  $development: {
    security: {
      headers: {
        strictTransportSecurity: false,
        contentSecurityPolicy: {
          'upgrade-insecure-requests': false,
        },
      },
    },
  },
  security: {
    rateLimiter: !RATE_LIMITS_DISABLED && { ipHeader: CLIENT_IP_HEADER },
    headers: {
      permissionsPolicy: {
        camera: ['self'],
      },
      contentSecurityPolicy: {
        'img-src': [
          "'self'",
          'data:',
          'blob:',
          'https://*.googleusercontent.com',
          `https://${BUCKET_HOST}`,
        ],
        'script-src': [
          "'self'",
          "'unsafe-inline'", // Needed for Nuxt hydration
          "'unsafe-eval'", // <-- REQUIRED for Spline runtime (WebGL/Shaders)
          "'wasm-unsafe-eval'", // QR check-in decoder (zxing wasm)
          'https://fonts.gstatic.com',
          'https://prod.spline.design',
          'https://www.googletagmanager.com',
          'https://www.google-analytics.com/',
          'https://us-assets.i.posthog.com', // Session replay recorder
        ],
        'connect-src': [
          "'self'",
          'https://prod.spline.design',
          'https://fonts.gstatic.com',
          'https://prod.spline.design',
          'https://unpkg.com/@splinetool/', // Spline runtime fetches bevel.wasm from unpkg
          'https://www.googletagmanager.com',
          'https://www.google-analytics.com/',
          `https://${BUCKET_HOST}`,
          'https://us.i.posthog.com',
          'https://us-assets.i.posthog.com',
        ],
      },
    },
  },
  components: [
    '~/components',
    ...FEATURE_DOMAINS.map((domain) => ({
      path: `~/features/${domain}/components`,
      prefix: toPascalCase(domain),
    })),
  ],
  imports: {
    dirs: ['features/*/composables', 'features/*/utils'],
  },
  css: ['~/assets/css/main.css'],
  typescript: {
    // drizzle-kit's config runs in Node outside Nuxt; type-check it with nuxt.config.
    nodeTsConfig: {
      include: [
        '../drizzle.config.ts',
        '../playwright.config.ts',
        '../tests/**/*.ts',
      ],
    },
    // env.ts sits at the root, outside every generated tsconfig; give the editor Nuxt types for it.
    tsConfig: { include: ['../env.ts'] },
  },
  // Browser-readable env (`PublicEnv` in env.ts), inlined at build time.
  runtimeConfig: {
    public: {
      BASE_URL: process.env.BASE_URL,
      AWS_REGION: process.env.AWS_REGION,
      AWS_BUCKET_NAME: process.env.AWS_BUCKET_NAME,
      GTAG_ID: process.env.GTAG_ID,
      POSTHOG_KEY: process.env.POSTHOG_KEY,
      GOOGLE_CALENDAR_ENABLED: process.env.GOOGLE_CALENDAR_ENABLED,
    },
  },
  colorMode: {
    preference: 'dark',
    fallback: 'dark',
  },
  vite: {
    optimizeDeps: {
      include: [
        '@nuxt/ui > prosemirror-state',
        '@nuxt/ui > prosemirror-transform',
        '@nuxt/ui > prosemirror-model',
        '@nuxt/ui > prosemirror-view',
        '@nuxt/ui > prosemirror-gapcursor',
      ],
    },
  },
  gtag: {
    id: process.env.GTAG_ID,
    enabled: process.env.NODE_ENV === 'production',
  },
  icon: {
    serverBundle: {
      collections: ['lucide'],
    },
    clientBundle: {
      scan: {
        // default scan skips .ts/.js; some icon names live there
        globInclude: ['**/*.{vue,ts,js}'],
      },
    },
  },
  nitro: {
    experimental: {
      tasks: true,
    },
    scheduledTasks: SCHEDULED_TASKS_DISABLED
      ? {}
      : {
          // Keep stored subscription statuses in sync with trial/term end dates.
          '*/10 * * * *': ['subscriptions:expire'],
          // Online events: the 1-day and 15-minute reminders.
          '*/5 * * * *': ['events:send-online-reminders'],
        },
    prerender: {
      // Prerendering IPX images silently aborts the build; serve them at runtime.
      ignore: ['/_ipx'],
    },
    compressPublicAssets: true,
    // Email artwork the server draws on (QR ticket); dir is relative to server/.
    serverAssets: [
      { baseName: 'email-images', dir: '../public/images/emails' },
    ],
    externals: {
      external: ['pino', 'pino-pretty'],
    },
  },
  routeRules: {
    // temporary redirect for Imagine First event walk-in
    // dont forget to do this just before the event Friday night
    '/events/EYA2FcWBYgWwlXxE6LUst': {
      redirect: {
        to: '/events/EYA2FcWBYgWwlXxE6LUst/walk-in',
        statusCode: 302,
      },
    },
    // Not prerendered: FAQs are edited in Thakhin, so the page must re-read them at runtime.
    '/': { swr: 600 },
    '/privacy-policy': { prerender: true },
    '/platform': { ssr: false },
    '/platform/**': { ssr: false },
    '/invite/**': { ssr: false },
    // Rendered on the server so shared join links get the community preview.
    '/invite/community/join/**': { ssr: true },
    '/thakhin/**': { ssr: false },
    // Anonymous writes that send email or store data: tight per-IP budgets.
    '/api/public/cards/*/contact-exchanges': {
      security: { rateLimiter: rateLimit(10) },
    },
    '/api/public/legacy-cards/*/contact-exchanges': {
      security: { rateLimiter: rateLimit(10) },
    },
    '/api/public/leads': {
      security: { rateLimiter: rateLimit(5) },
    },
    // Booth visitors often share one venue Wi-Fi IP, so these budgets are roomier.
    '/api/public/form-sources/*/submissions': {
      security: { rateLimiter: rateLimit(60) },
    },
    '/api/public/form-sources/*/uploads': {
      security: { rateLimiter: rateLimit(60) },
    },
    // Each one emails a magic link, but a walk-in queue shares the venue's
    // IP; the per-address and platform-wide caps in submitEventForm stop abuse.
    '/api/public/events/*/registration-requests': {
      security: { rateLimiter: rateLimit(120) },
    },
    // Personal join links of online events; the token is the credential.
    // Many attendees can share one office or venue network at the start.
    '/api/public/event-join-links/**': {
      security: { rateLimiter: rateLimit(300) },
    },
    '/api/public/form-sources/*/views': {
      security: { rateLimiter: rateLimit(300) },
    },
    // Unsubscribe links; mail apps' one-click POST also lands here.
    '/api/public/opportunity-email-opt-outs/*': {
      security: { rateLimiter: rateLimit(30) },
    },
    '/api/public/announcement-opt-outs/*': {
      security: { rateLimiter: rateLimit(30) },
    },
    '/api/admin/email-blasts': { security: { xssValidator: false } },
    '/api/admin/email-blast-tests': { security: { xssValidator: false } },
    // Views and link clicks (60 a minute); the view cookie alone doesn't stop a script.
    '/api/public/cards/*/interactions': {
      security: { rateLimiter: rateLimit(300) },
    },
    // Each download fetches and resizes a photo; event guests share venue Wi-Fi.
    '/api/public/cards/*/vcard': {
      security: { rateLimiter: rateLimit(120) },
    },
    '/api/public/contacts/*/vcard': {
      security: { rateLimiter: rateLimit(120) },
    },
    // Venue Wi-Fi is one public IP, so a walk-in queue shares this budget.
    '/api/auth/sign-in/**': {
      security: { rateLimiter: rateLimit(60) },
    },
    // Pages can request many images; keep them out of the shared request budget.
    '/_ipx/**': {
      security: { rateLimiter: rateLimit(600) },
    },
  },
  app: {
    head: {
      title: 'Elevate Your Presence - LA PERSONA',
      htmlAttrs: { lang: 'en' },
      link: [
        { rel: 'icon', type: 'image/x-icon', href: '/images/favicon.png' },
      ],
      meta: [
        {
          name: 'viewport',
          content: 'width=device-width, initial-scale=1, maximum-scale=1',
        },
        {
          name: 'description',
          content:
            'Experience the elegance of a card tailored to your identity. From the sleek phone wallpaper to the interactive 3D design, each element reflects your brand with precision and style.',
        },
        { property: 'og:type', content: 'website' },
        { property: 'og:title', content: 'Elevate Your Presence - LA PERSONA' },
        {
          property: 'og:description',
          content:
            'Experience the elegance of a card tailored to your identity. From the sleek phone wallpaper to the interactive 3D design, each element reflects your brand with precision and style.',
        },
        { property: 'og:site_name', content: 'LA PERSONA' },
        { property: 'og:image', content: DEFAULT_OG_IMAGE },
        { name: 'twitter:card', content: 'summary_large_image' },
        {
          name: 'twitter:title',
          content: 'Elevate Your Presence - LA PERSONA',
        },
        {
          name: 'twitter:description',
          content:
            'Experience the elegance of a card tailored to your identity. From the sleek phone wallpaper to the interactive 3D design, each element reflects your brand with precision and style.',
        },
        { name: 'twitter:image', content: DEFAULT_OG_IMAGE },
      ],
    },
  },
});

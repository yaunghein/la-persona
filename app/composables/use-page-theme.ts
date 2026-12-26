import type { PageTheme } from '~~/shared/contracts/organization';
import type { BackgroundTheme } from '~~/shared/utils/constants';

/**
 * Themes a public event or form page with the organizer's color and mode.
 * Visitors can't change it. Classes go on <body> so teleported overlays
 * (slideovers, menus) take the theme too.
 */
export function usePageTheme(
  theme: MaybeRefOrGetter<PageTheme | null | undefined>
) {
  const pageMode = usePageMode();
  const colorMode = useColorMode();

  const mode = computed(() => toValue(theme)?.mode ?? null);
  const color = computed(() => toValue(theme)?.color ?? null);
  /** With no mode set anywhere, the page follows the app's color mode. */
  const effectiveMode = computed<BackgroundTheme>(
    () => mode.value ?? (colorMode.value === 'light' ? 'light' : 'dark')
  );

  watch(mode, (value) => (pageMode.value = value), { immediate: true });
  onScopeDispose(() => (pageMode.value = null));

  // Both modes go out as plain hex, so the page works in any browser. With
  // no `.light`/`.dark` on <body>, the app's color mode on <html> picks one.
  // With no color, light still gets the themed ladder in neutral gray (the
  // app's own light fields are too faint for a public form); dark keeps the
  // app's colors.
  const css = computed(() => {
    const block = (hex: string, mode: BackgroundTheme) =>
      Object.entries(pageThemeTokens(hex, mode))
        .map(([name, value]) => `${name}:${value}`)
        .join(';');
    const light = `:where(.light) .page-theme:not(.dark),.page-theme.light{${block(color.value ?? PAGE_THEME_NEUTRAL, 'light')}}`;
    if (!color.value) return light;
    return `${light}:where(.dark) .page-theme:not(.light),.page-theme.dark{${block(color.value, 'dark')}}`;
  });

  useHead({
    bodyAttrs: {
      class: () => [mode.value, 'page-theme'].filter(Boolean).join(' '),
    },
    style: [{ key: 'page-theme', textContent: css }],
    meta: [
      {
        name: 'theme-color',
        content: () =>
          color.value || effectiveMode.value === 'light'
            ? pageThemeTokens(
                color.value ?? PAGE_THEME_NEUTRAL,
                effectiveMode.value
              )['--lp-canvas']
            : '#121212',
      },
    ],
  });
}

/** The mode a themed public page forces, for code that can't read CSS (Turnstile, Spline); null follows the app. */
export function usePageMode() {
  return useState<BackgroundTheme | null>('page-mode', () => null);
}

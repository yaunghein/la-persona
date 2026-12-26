import type { BackgroundTheme } from '~~/shared/utils/constants';

/**
 * Each token is [lightness, share of the picked color's chroma] in OKLCH.
 * Only the hue and a capped chroma come from the pick, so any color stays
 * soft: light never reaches white, dark never reaches black (like Luma).
 * Fields (`raised` fill, `line` border) stand out from the page: in light
 * they sit lighter than the page, like Luma, so they read as clear boxes.
 */
const LADDERS: Record<BackgroundTheme, Record<string, [number, number]>> = {
  light: {
    canvas: [0.935, 0.25],
    surface: [0.962, 0.18],
    'surface-soft': [0.95, 0.2],
    raised: [0.972, 0.16],
    line: [0.84, 0.3],
    'line-strong': [0.8, 0.3],
    'line-heavy': [0.85, 0.3],
    subtle: [0.52, 0.35],
    soft: [0.38, 0.3],
    ink: [0.2, 0.25],
    dimmed: [0.64, 0.2],
  },
  dark: {
    canvas: [0.25, 0.3],
    surface: [0.28, 0.3],
    'surface-soft': [0.3, 0.3],
    raised: [0.33, 0.32],
    line: [0.41, 0.3],
    'line-strong': [0.45, 0.3],
    'line-heavy': [0.46, 0.28],
    subtle: [0.72, 0.2],
    soft: [0.85, 0.12],
    ink: [0.98, 0.04],
    dimmed: [0.56, 0.2],
  },
};

/** Base for a light public page with no color: La Persona's light canvas. */
export const PAGE_THEME_NEUTRAL = '#ededf0';

/** Hex tokens of a tinted public page: plain colors, so any browser shows them. */
export function pageThemeTokens(
  hex: string,
  mode: BackgroundTheme
): Record<string, string> {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883883024 * r + 0.2817188376 * g + 0.6299787005 * b);
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  const chroma = Math.min(Math.hypot(a, bb), 0.16);
  const hue = Math.atan2(bb, a);

  const toHex = ([L, share]: [number, number]) => {
    const A = chroma * share * Math.cos(hue);
    const B = chroma * share * Math.sin(hue);
    const l3 = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
    const m3 = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
    const s3 = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
    return (
      '#' +
      [
        4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3,
        -1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3,
        -0.0041960863 * l3 - 0.7034186147 * m3 + 1.707614701 * s3,
      ]
        .map((c) => {
          const v = c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055;
          return Math.round(Math.min(1, Math.max(0, v)) * 255)
            .toString(16)
            .padStart(2, '0');
        })
        .join('')
    );
  };

  const ladder = LADDERS[mode];
  const tokens: Record<string, string> = {};
  for (const [name, step] of Object.entries(ladder)) {
    if (name !== 'dimmed') tokens[`--lp-${name}`] = toHex(step);
  }
  const ink = tokens['--lp-ink']!;
  const line = tokens['--lp-line']!;
  return {
    ...tokens,
    '--lp-ink-inverse':
      mode === 'light' ? tokens['--lp-surface']! : tokens['--lp-canvas']!,
    '--ui-primary': ink,
    '--ui-text': ink,
    '--ui-text-muted': `${ink}75`,
    '--ui-text-dimmed': toHex(ladder.dimmed!),
    '--ui-bg': tokens['--lp-canvas']!,
    '--ui-bg-elevated': line,
    '--ui-bg-accented': line,
    '--ui-border': line,
    '--ui-border-accented': line,
  };
}

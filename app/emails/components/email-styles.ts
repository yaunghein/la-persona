import type { InjectionKey } from 'vue';

/** Button fill the layout hands to every EmailButton: the brand color or this dark. */
export const BUTTON_COLOR_KEY: InjectionKey<string> =
  Symbol('email-button-color');
export const DEFAULT_BUTTON_COLOR = '#121212';

export const ink = 'color: #00041f';
export const textStyle = `font-size: 14px; line-height: 1.5; letter-spacing: 1.4px; ${ink}`;

// Every block sits 20px below the one before it; text right under a section
// title or label overrides that with `margin-top: 4px`.
export const bodyStyle = `margin: 20px 0 0; ${textStyle}`;
export const titleStyle = `margin: 20px 0 0; font-size: 20px; line-height: 1.5; letter-spacing: 2px; text-transform: uppercase; font-weight: 400; ${ink}`;
export const sectionTitleStyle = `margin: 20px 0 0; font-size: 16px; line-height: 1.5; letter-spacing: 1.6px; text-transform: uppercase; font-weight: 400; ${ink}`;
export const labelStyle = `${bodyStyle}; font-weight: 700; text-transform: uppercase`;
export const noteStyle = `margin: 20px 0 0; font-size: 12px; line-height: 1.5; letter-spacing: 1.2px; color: #6b6d7c`;
export const dividerStyle =
  'margin: 20px 0 0; border: none; border-top: 1px solid rgba(18, 18, 18, 0.1)';
export const imageStyle =
  'display: block; width: 100%; height: auto; margin: 20px 0 0; border: 1px solid rgba(18, 18, 18, 0.1); border-radius: 12px';

/** Absolute URL for an image in public/images/emails; empty base keeps it relative for preview. */
export function emailAsset(assetBaseUrl: string, name: string) {
  return `${assetBaseUrl}/images/emails/${name}`;
}

/**
 * Joins the last two words of each line with a non-breaking space, so text
 * passed in from the server never ends a paragraph on a single word.
 */
export function noWidows(text: string) {
  return text
    .split('\n')
    .map((line) =>
      line.trim().split(/\s+/).length >= 3
        ? line.replace(/\s+(\S+)\s*$/, ' $1')
        : line
    )
    .join('\n');
}

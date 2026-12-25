import sanitizeHtml from 'sanitize-html';

export function sanitizeRichText(value: string | null | undefined) {
  const html = sanitizeHtml(value?.trim() || '', {
    allowedTags: ['p', 'br', 'strong', 'b', 'em', 'i', 'ul', 'ol', 'li', 'a'],
    allowedAttributes: { a: ['href', 'target', 'rel'] },
    allowedSchemes: ['http', 'https', 'mailto', 'tel'],
    transformTags: {
      a: (tagName, attribs) => ({
        tagName,
        attribs: {
          ...attribs,
          ...(attribs.href && {
            href: attribs.href.replace(
              /^https?:\/\/la-persona\.com(?=[/?#]|$)/i,
              'https://www.la-persona.com'
            ),
          }),
          target: '_blank',
          rel: 'noopener noreferrer',
        },
      }),
    },
  }).trim();

  const text = html
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .trim();
  return text ? html : null;
}

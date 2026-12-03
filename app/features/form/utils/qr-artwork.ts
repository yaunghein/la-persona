import { styledQrShapes } from '~~/shared/utils/qr-ticket';

export type QrArtworkLayout = 'plain' | 'title' | 'full';

type TextLine = {
  text: string;
  y: number;
  size: number;
  weight: number;
  color: string;
};

const WIDTH = 1200;
const PADDING = 120;
const QR_SIZE = WIDTH - PADDING * 2;
const FONT_FAMILY = "'Red Hat Display', sans-serif";
const TITLE_SIZE = 64;
const NAME_SIZE = 44;
const LINE_GAP = 1.3;

async function qrMatrix(url: string) {
  const qrModule = await import('qrcode');
  const qrcode =
    (qrModule as { default?: typeof import('qrcode') }).default || qrModule;
  return qrcode.create(url, { errorCorrectionLevel: 'H' });
}

/** Breaks text into lines that fit the artwork, measured with the real font. */
function wrapText(
  text: string,
  size: number,
  weight: number,
  maxLines: number
) {
  const context = document.createElement('canvas').getContext('2d')!;
  context.font = `${weight} ${size}px ${FONT_FAMILY}`;
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (context.measureText(next).width <= QR_SIZE || !line) {
      line = next;
    } else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines);
  kept[maxLines - 1] = `${kept[maxLines - 1]}…`;
  return kept;
}

async function buildLayout(input: {
  url: string;
  layout: QrArtworkLayout;
  title: string;
  sourceName: string;
}) {
  const lines: TextLine[] = [];
  let cursor = PADDING;

  if (input.layout !== 'plain') {
    for (const text of wrapText(input.title, TITLE_SIZE, 700, 3)) {
      cursor += TITLE_SIZE;
      lines.push({
        text,
        y: cursor,
        size: TITLE_SIZE,
        weight: 700,
        color: '#121212',
      });
      cursor += TITLE_SIZE * (LINE_GAP - 1);
    }
    cursor += 56;
  }

  const qrY = cursor;
  cursor += QR_SIZE;

  if (input.layout === 'full') {
    cursor += 64;
    for (const text of wrapText(input.sourceName, NAME_SIZE, 500, 2)) {
      cursor += NAME_SIZE;
      lines.push({
        text,
        y: cursor,
        size: NAME_SIZE,
        weight: 500,
        color: '#6b6b74',
      });
      cursor += NAME_SIZE * (LINE_GAP - 1);
    }
  }

  return {
    width: WIDTH,
    height: cursor + PADDING,
    qrY,
    qrShapes: styledQrShapes(await qrMatrix(input.url), QR_SIZE),
    lines,
  };
}

function escapeXml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function qrOnlySvg(shapes: string) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${QR_SIZE}" height="${QR_SIZE}" viewBox="0 0 ${QR_SIZE} ${QR_SIZE}" fill="#121212">${shapes}</svg>`;
}

/** Print-ready artwork as SVG text (vector, what print shops prefer). */
export async function renderQrArtworkSvg(
  input: Parameters<typeof buildLayout>[0]
) {
  const layout = await buildLayout(input);
  const text = layout.lines
    .map(
      (line) =>
        `<text x="${WIDTH / 2}" y="${line.y}" text-anchor="middle" font-family="${escapeXml(FONT_FAMILY)}" font-size="${line.size}" font-weight="${line.weight}" fill="${line.color}">${escapeXml(line.text)}</text>`
    )
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${layout.width}" height="${layout.height}" viewBox="0 0 ${layout.width} ${layout.height}"><rect width="100%" height="100%" fill="#ffffff"/><g transform="translate(${PADDING} ${layout.qrY})" fill="#121212">${layout.qrShapes}</g>${text}</svg>`;
}

/** The same artwork as a PNG, drawn with the page's loaded fonts. */
export async function renderQrArtworkPng(
  input: Parameters<typeof buildLayout>[0]
): Promise<Blob> {
  const layout = await buildLayout(input);
  const canvas = document.createElement('canvas');
  canvas.width = layout.width;
  canvas.height = layout.height;
  const context = canvas.getContext('2d')!;
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, layout.width, layout.height);

  const qrImage = new Image();
  qrImage.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(qrOnlySvg(layout.qrShapes))}`;
  await qrImage.decode();
  context.drawImage(qrImage, PADDING, layout.qrY, QR_SIZE, QR_SIZE);

  await document.fonts.ready;
  context.textAlign = 'center';
  for (const line of layout.lines) {
    context.font = `${line.weight} ${line.size}px ${FONT_FAMILY}`;
    context.fillStyle = line.color;
    context.fillText(line.text, WIDTH / 2, line.y);
  }

  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('QR export failed'))),
      'image/png'
    )
  );
}

/** Small on-screen preview of the QR alone. */
export async function renderQrPreviewDataUrl(url: string, color: string) {
  const shapes = styledQrShapes(await qrMatrix(url), QR_SIZE);
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${QR_SIZE} ${QR_SIZE}" fill="${color}">${shapes}</svg>`
  )}`;
}

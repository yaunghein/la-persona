import QRCode from 'qrcode';
import sharp from 'sharp';
import {
  QR_TICKET_BACKGROUND_PATH,
  styledQrSvg,
  ticketQrRect,
} from '~~/shared/utils/qr-ticket';

async function loadBackground(backgroundUrl?: string) {
  if (backgroundUrl) {
    const response = await fetch(backgroundUrl);
    if (!response.ok) throw new Error('QR ticket background unavailable');
    return response.arrayBuffer();
  }

  const fileName = QR_TICKET_BACKGROUND_PATH.split('/').pop()!;
  const fallback = await useStorage('assets:email-images').getItemRaw(fileName);
  if (!fallback) throw new Error('QR ticket background missing');
  return fallback;
}

/**
 * The card's QR on the email ticket background, as a PNG. Communities can
 * upload their own background; it must keep the default ticket layout.
 */
export async function renderQrTicketPng(
  cardUrl: string,
  backgroundUrl?: string
) {
  const background = await loadBackground(backgroundUrl);
  const image = sharp(Buffer.from(background));
  const { width = 0, height = 0 } = await image.metadata();
  const rect = ticketQrRect(width, height);

  return image
    .composite([
      {
        input: Buffer.from(
          styledQrSvg(
            QRCode.create(cardUrl, { errorCorrectionLevel: 'H' }),
            rect.size
          )
        ),
        left: rect.x,
        top: rect.y,
      },
    ])
    .png()
    .toBuffer();
}

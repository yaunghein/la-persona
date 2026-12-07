import { SESv2Client, SendEmailCommand } from '@aws-sdk/client-sesv2';
import { convert } from 'html-to-text';
import { createTransport } from 'nodemailer';
import { env } from '~~/env';

// Adaptive retry throttles on the client and retries 429s, which absorbs the
// account's per-second send rate (1/s in the SES sandbox, ~14/s in production).
const ses = new SESv2Client({
  region: env.AWS_REGION,
  credentials: {
    accessKeyId: env.AWS_ACCESS_KEY,
    secretAccessKey: env.AWS_SECRET_ACCESS_KEY,
  },
  retryMode: 'adaptive',
  maxAttempts: 5,
});
const smtp = env.SMTP_URL ? createTransport(env.SMTP_URL) : null;
// Each batch email is its own SES request; groups of 10 stay under the send rate.
const BATCH_SIZE = 10;

type EmailMessage = {
  to: string[];
  /** Display name beside the address; see `server/lib/email-sender.ts`. */
  fromName: string;
  subject: string;
  html: string;
  attachments?: { filename: string; content: Buffer }[];
  /**
   * Marks the email as bulk: it goes out from the updates subdomain with
   * one-click unsubscribe headers (RFC 8058) pointing at this URL.
   */
  unsubscribeUrl?: string;
};

// Quotes and angle brackets would end the display name early; line breaks would inject headers.
const cleanDisplayName = (name: string) =>
  name.replace(/["<>\r\n\\]/g, '').trim();

// SES takes the From header as is, so a non-ASCII name (Myanmar, emoji) needs RFC 2047 encoding.
const encodeDisplayName = (name: string) =>
  /^[\x20-\x7e]*$/.test(name)
    ? `"${name}"`
    : `=?UTF-8?B?${Buffer.from(name).toString('base64')}?=`;

export const sendEmail = async ({
  fromName,
  unsubscribeUrl,
  ...params
}: EmailMessage) => {
  const text = convert(params.html, { wordwrap: false });
  const address = unsubscribeUrl ? env.EMAIL_FROM_UPDATES : env.EMAIL_FROM;
  const name = cleanDisplayName(fromName);
  const headers = unsubscribeUrl
    ? {
        'List-Unsubscribe': `<${unsubscribeUrl}>`,
        'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
      }
    : undefined;

  if (smtp) {
    return smtp.sendMail({
      from: { name, address },
      text,
      headers,
      ...params,
    });
  }

  return ses.send(
    new SendEmailCommand({
      FromEmailAddress: `${encodeDisplayName(name)} <${address}>`,
      Destination: { ToAddresses: params.to },
      Content: {
        Simple: {
          Subject: { Data: params.subject, Charset: 'UTF-8' },
          Body: {
            Html: { Data: params.html, Charset: 'UTF-8' },
            Text: { Data: text, Charset: 'UTF-8' },
          },
          Headers: headers
            ? Object.entries(headers).map(([Name, Value]) => ({ Name, Value }))
            : undefined,
          // Every attachment today is a PNG QR ticket. SES builds the MIME
          // part with the encoding given here; without BASE64 the binary breaks.
          Attachments: params.attachments?.map((attachment) => ({
            FileName: attachment.filename,
            RawContent: attachment.content,
            ContentType: 'image/png',
            ContentDisposition: 'ATTACHMENT',
            ContentTransferEncoding: 'BASE64',
          })),
        },
      },
    })
  );
};

/**
 * One separate email per recipient, sent 10 at a time. Resolves with the
 * recipients that went out and each failed recipient's error, so callers can
 * report partial failures.
 */
export const sendBatchEmails = async (
  emails: (Omit<EmailMessage, 'to' | 'attachments'> & { to: string })[]
) => {
  const chunks: { to: string[]; error?: Error }[] = [];
  for (let start = 0; start < emails.length; start += BATCH_SIZE) {
    const chunk = emails.slice(start, start + BATCH_SIZE);
    const results = await Promise.allSettled(
      chunk.map((email) => sendEmail({ ...email, to: [email.to] }))
    );
    const sent = chunk.filter(
      (_, index) => results[index]!.status === 'fulfilled'
    );
    if (sent.length) chunks.push({ to: sent.map((email) => email.to) });
    results.forEach((result, index) => {
      if (result.status === 'rejected') {
        chunks.push({
          to: [chunk[index]!.to],
          error:
            result.reason instanceof Error
              ? result.reason
              : new Error('Failed to send email'),
        });
      }
    });
  }
  return chunks;
};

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

export const sendEmail = async (params: {
  to: string[];
  subject: string;
  html: string;
  attachments?: { filename: string; content: Buffer }[];
}) => {
  const text = convert(params.html, { wordwrap: false });

  if (smtp) {
    return smtp.sendMail({
      from: env.EMAIL_FROM,
      replyTo: env.EMAIL_REPLY_TO,
      text,
      ...params,
    });
  }

  return ses.send(
    new SendEmailCommand({
      FromEmailAddress: env.EMAIL_FROM,
      ReplyToAddresses: [env.EMAIL_REPLY_TO],
      Destination: { ToAddresses: params.to },
      Content: {
        Simple: {
          Subject: { Data: params.subject, Charset: 'UTF-8' },
          Body: {
            Html: { Data: params.html, Charset: 'UTF-8' },
            Text: { Data: text, Charset: 'UTF-8' },
          },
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
  emails: { to: string; subject: string; html: string }[]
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

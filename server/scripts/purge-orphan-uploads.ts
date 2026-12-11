import {
  DeleteObjectsCommand,
  ListObjectsV2Command,
  S3Client,
} from '@aws-sdk/client-s3';
import { sql } from 'drizzle-orm';
import { env } from '../../env';
import { db } from '../db';

/**
 * Deletes visitor and applicant files that no response or application points
 * to: uploads from people who never submitted, or whose answer changed. Dry
 * run by default; pass `--delete` to remove them.
 */

const VISITOR_FILE =
  /^organizations\/[^/]+\/(forms|opportunities)\/[^/]+\/[^/]+$/;
// Upload links last a minute, so a day leaves room for anyone still submitting.
const MIN_AGE_MS = 24 * 60 * 60 * 1000;
const shouldDelete = process.argv.includes('--delete');

const s3 = new S3Client({
  region: env.AWS_REGION,
  credentials: {
    accessKeyId: env.AWS_ACCESS_KEY,
    secretAccessKey: env.AWS_SECRET_ACCESS_KEY,
  },
});

async function main() {
  const referenced = await db.execute<{ key: string }>(sql`
    select answer.value ->> 'key' as key
    from form_submission, jsonb_each(form_submission.answers) as answer
    where jsonb_typeof(answer.value) = 'object'
    union
    select answer.value ->> 'key'
    from opportunity_application, jsonb_each(opportunity_application.answers) as answer
    where jsonb_typeof(answer.value) = 'object'
  `);
  const inUse = new Set(referenced.rows.map((row) => row.key));

  const cutoff = Date.now() - MIN_AGE_MS;
  const orphans: { key: string; size: number }[] = [];
  let token: string | undefined;
  do {
    const page = await s3.send(
      new ListObjectsV2Command({
        Bucket: env.AWS_BUCKET_NAME,
        Prefix: 'organizations/',
        ContinuationToken: token,
      })
    );
    for (const object of page.Contents ?? []) {
      if (
        object.Key &&
        VISITOR_FILE.test(object.Key) &&
        !inUse.has(object.Key) &&
        (object.LastModified?.getTime() ?? 0) < cutoff
      ) {
        orphans.push({ key: object.Key, size: object.Size ?? 0 });
      }
    }
    token = page.NextContinuationToken;
  } while (token);

  const megabytes = orphans.reduce((sum, file) => sum + file.size, 0) / 1e6;
  console.log(
    `[purge-orphan-uploads] ${orphans.length} unused files, ${megabytes.toFixed(1)} MB`
  );
  for (const file of orphans) console.log(`  ${file.key}`);

  if (!shouldDelete) {
    console.log(
      '[purge-orphan-uploads] Dry run. Pass --delete to remove them.'
    );
    return;
  }
  for (let start = 0; start < orphans.length; start += 1000) {
    await s3.send(
      new DeleteObjectsCommand({
        Bucket: env.AWS_BUCKET_NAME,
        Delete: {
          Objects: orphans
            .slice(start, start + 1000)
            .map((file) => ({ Key: file.key })),
          Quiet: true,
        },
      })
    );
  }
  console.log(`[purge-orphan-uploads] Deleted ${orphans.length} files.`);
}

await main();
process.exit(0);

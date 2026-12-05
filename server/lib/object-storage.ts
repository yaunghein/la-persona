import {
  DeleteObjectCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  NotFound,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { env } from '~~/env';
const UPLOAD_TICKET_TTL_SECONDS = 60;
const DOWNLOAD_URL_TTL_SECONDS = 5 * 60;

let client: S3Client | undefined;

function objectStorageClient() {
  client ??= new S3Client({
    region: env.AWS_REGION,
    // The default ('WHEN_SUPPORTED') signs a CRC32 of the empty presign-time
    // body into the URL, so S3 rejects the real upload with 403.
    requestChecksumCalculation: 'WHEN_REQUIRED',
    credentials: {
      accessKeyId: env.AWS_ACCESS_KEY,
      secretAccessKey: env.AWS_SECRET_ACCESS_KEY,
    },
  });
  return client;
}

/**
 * Presigns a PUT for a server-chosen key. Content type and length are part of
 * the signature, so the client cannot upload a different type or a larger file.
 */
export async function createUploadTicket<TContentType extends string>(input: {
  key: string;
  contentType: TContentType;
  contentLength: number;
}) {
  const command = new PutObjectCommand({
    Bucket: env.AWS_BUCKET_NAME,
    Key: input.key,
    ContentType: input.contentType,
    ContentLength: input.contentLength,
  });
  const uploadUrl = await getSignedUrl(objectStorageClient(), command, {
    expiresIn: UPLOAD_TICKET_TTL_SECONDS,
    signableHeaders: new Set(['content-type', 'content-length']),
  });
  return {
    key: input.key,
    uploadUrl,
    headers: { 'Content-Type': input.contentType } as {
      'Content-Type': TContentType;
    },
    expiresAt: new Date(
      Date.now() + UPLOAD_TICKET_TTL_SECONDS * 1000
    ).toISOString(),
  };
}

/** Keys directly inside `prefix` (no nested folders). */
export async function listObjectKeys(prefix: string) {
  const keys: string[] = [];
  let token: string | undefined;
  do {
    const page = await objectStorageClient().send(
      new ListObjectsV2Command({
        Bucket: env.AWS_BUCKET_NAME,
        Prefix: prefix,
        Delimiter: '/',
        ContinuationToken: token,
      })
    );
    for (const item of page.Contents ?? []) {
      if (item.Key && item.Key !== prefix) keys.push(item.Key);
    }
    token = page.IsTruncated ? page.NextContinuationToken : undefined;
  } while (token);
  return keys;
}

export async function objectExists(key: string) {
  try {
    await objectStorageClient().send(
      new HeadObjectCommand({ Bucket: env.AWS_BUCKET_NAME, Key: key })
    );
    return true;
  } catch (error) {
    if (error instanceof NotFound) return false;
    throw error;
  }
}

export async function deleteObject(key: string) {
  await objectStorageClient().send(
    new DeleteObjectCommand({ Bucket: env.AWS_BUCKET_NAME, Key: key })
  );
}

/** Inclusive byte range. Used to read an image header without the whole file. */
export async function readObjectRange(key: string, start: number, end: number) {
  const response = await objectStorageClient().send(
    new GetObjectCommand({
      Bucket: env.AWS_BUCKET_NAME,
      Key: key,
      Range: `bytes=${start}-${end}`,
    })
  );
  if (!response.Body) return Buffer.alloc(0);
  return Buffer.from(await response.Body.transformToByteArray());
}

/**
 * A short-lived link to a private object. S3 serves it with the given type and
 * file name, on its own origin, so nothing it contains runs on ours.
 */
export function createDownloadUrl(input: {
  key: string;
  /** Defaults to the type the object was stored with. */
  contentType?: string;
  fileName: string;
}) {
  const fileName = input.fileName.replace(/["\\\r\n]/g, '_');
  return getSignedUrl(
    objectStorageClient(),
    new GetObjectCommand({
      Bucket: env.AWS_BUCKET_NAME,
      Key: input.key,
      ResponseContentType: input.contentType,
      ResponseContentDisposition: `inline; filename="${fileName}"; filename*=UTF-8''${encodeURIComponent(input.fileName)}`,
    }),
    { expiresIn: DOWNLOAD_URL_TTL_SECONDS }
  );
}

/** Stored type and size, or `null` when the object does not exist. */
export async function findObjectMetadata(key: string) {
  try {
    const head = await objectStorageClient().send(
      new HeadObjectCommand({ Bucket: env.AWS_BUCKET_NAME, Key: key })
    );
    return {
      contentType: head.ContentType ?? '',
      size: head.ContentLength ?? 0,
    };
  } catch (error) {
    if (error instanceof NotFound) return null;
    throw error;
  }
}

/** Every key under `prefix`, nested folders included. */
export async function listObjectsUnder(prefix: string) {
  const objects: { key: string; lastModified: Date }[] = [];
  let token: string | undefined;
  do {
    const page = await objectStorageClient().send(
      new ListObjectsV2Command({
        Bucket: env.AWS_BUCKET_NAME,
        Prefix: prefix,
        ContinuationToken: token,
      })
    );
    for (const item of page.Contents ?? []) {
      if (item.Key) {
        objects.push({
          key: item.Key,
          lastModified: item.LastModified ?? new Date(0),
        });
      }
    }
    token = page.IsTruncated ? page.NextContinuationToken : undefined;
  } while (token);
  return objects;
}

export async function deleteObjects(keys: string[]) {
  // S3 deletes at most 1000 keys per request.
  for (let start = 0; start < keys.length; start += 1000) {
    await objectStorageClient().send(
      new DeleteObjectsCommand({
        Bucket: env.AWS_BUCKET_NAME,
        Delete: {
          Objects: keys.slice(start, start + 1000).map((Key) => ({ Key })),
          Quiet: true,
        },
      })
    );
  }
}

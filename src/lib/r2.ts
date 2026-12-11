import "server-only";
import { DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { serverEnv } from "@/lib/env";

let client: S3Client | undefined;

function r2() {
  client ??= new S3Client({
    region: "auto",
    endpoint: `https://${serverEnv("R2_ACCOUNT_ID")}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId: serverEnv("R2_ACCESS_KEY_ID"), secretAccessKey: serverEnv("R2_SECRET_ACCESS_KEY") },
    // Newer SDKs otherwise bake a CRC32 of an *empty* body into presigned PUT URLs,
    // and R2 rejects the real upload (seen in the browser as "Failed to fetch").
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  });
  return client;
}
const bucket = () => serverEnv("R2_BUCKET");

/** Browser PUTs straight to R2; type and size are bound into the signature. */
export function presignPut(key: string, mime: string, size: number) {
  return getSignedUrl(r2(), new PutObjectCommand({ Bucket: bucket(), Key: key, ContentType: mime, ContentLength: size }), {
    expiresIn: 600,
  });
}

export function presignGet(key: string, disposition: string, expiresIn = 300) {
  return getSignedUrl(r2(), new GetObjectCommand({ Bucket: bucket(), Key: key, ResponseContentDisposition: disposition }), {
    expiresIn,
  });
}

export async function headObject(key: string) {
  try {
    const head = await r2().send(new HeadObjectCommand({ Bucket: bucket(), Key: key }));
    return { size: head.ContentLength ?? 0, mime: head.ContentType ?? "" };
  } catch {
    return null;
  }
}

export async function deleteObject(key: string) {
  await r2().send(new DeleteObjectCommand({ Bucket: bucket(), Key: key }));
}

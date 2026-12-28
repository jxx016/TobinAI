import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutBucketCorsCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { PRESIGN_DOWNLOAD_SECONDS, PRESIGN_UPLOAD_SECONDS } from "./limits";

const globalStore = globalThis as unknown as { weddingS3?: S3Client; weddingCorsReady?: Promise<void> };

function storageAccessKey(): string {
  return process.env.NEON_STORAGE_ACCESS_KEY_ID?.trim() || process.env.AWS_ACCESS_KEY_ID?.trim() || "";
}

function storageSecretKey(): string {
  return process.env.NEON_STORAGE_SECRET_ACCESS_KEY?.trim() || process.env.AWS_SECRET_ACCESS_KEY?.trim() || "";
}

function storageEndpoint(): string {
  return process.env.NEON_STORAGE_ENDPOINT?.trim() || process.env.AWS_ENDPOINT_URL_S3?.trim() || "";
}

function storageRegion(): string {
  return process.env.NEON_STORAGE_REGION?.trim() || process.env.AWS_REGION?.trim() || "ap-southeast-1";
}

export function storageConfigured(): boolean {
  return Boolean(storageAccessKey() && storageSecretKey() && storageEndpoint() && mediaBucket());
}

export function mediaBucket(): string {
  return process.env.WEDDING_MEDIA_BUCKET?.trim() || "wedding-media";
}

function s3(): S3Client {
  if (!globalStore.weddingS3) {
    globalStore.weddingS3 = new S3Client({
      region: storageRegion(),
      endpoint: storageEndpoint(),
      credentials: {
        accessKeyId: storageAccessKey(),
        secretAccessKey: storageSecretKey(),
      },
      forcePathStyle: true,
    });
  }
  return globalStore.weddingS3;
}

export function originalObjectKey(id: string, ext: string): string {
  return `uploads/${id}/original.${ext}`;
}

export function thumbObjectKey(id: string): string {
  return `uploads/${id}/thumb.jpg`;
}

export async function ensureBucketCors(): Promise<void> {
  if (!storageConfigured()) return;
  globalStore.weddingCorsReady ??= s3()
    .send(
      new PutBucketCorsCommand({
        Bucket: mediaBucket(),
        CORSConfiguration: {
          CORSRules: [
            {
              AllowedOrigins: [
                "https://john-and-agnes.netlify.app",
                "http://localhost:3000",
                "http://localhost:3001",
                "http://localhost:3002",
                "http://localhost:3003",
                "http://127.0.0.1:3000",
                "http://127.0.0.1:3003",
              ],
              AllowedMethods: ["GET", "PUT", "HEAD"],
              AllowedHeaders: ["*"],
              ExposeHeaders: ["ETag", "Content-Type", "Content-Length"],
              MaxAgeSeconds: 3000,
            },
          ],
        },
      }),
    )
    .then(() => undefined)
    .catch((error: unknown) => {
      globalStore.weddingCorsReady = undefined;
      throw error;
    });
  await globalStore.weddingCorsReady;
}

export async function presignUpload(key: string, contentType: string): Promise<{
  url: string;
  method: "PUT";
  headers: Record<string, string>;
}> {
  await ensureBucketCors();
  const url = await getSignedUrl(
    s3(),
    new PutObjectCommand({
      Bucket: mediaBucket(),
      Key: key,
      ContentType: contentType,
    }),
    { expiresIn: PRESIGN_UPLOAD_SECONDS },
  );
  return { url, method: "PUT", headers: { "content-type": contentType } };
}

export async function presignDownload(
  key: string,
  options?: { downloadName?: string; contentType?: string },
): Promise<string> {
  return getSignedUrl(
    s3(),
    new GetObjectCommand({
      Bucket: mediaBucket(),
      Key: key,
      ResponseContentType: options?.contentType,
      ResponseContentDisposition: options?.downloadName
        ? `attachment; filename="${options.downloadName.replace(/"/g, "")}"`
        : undefined,
    }),
    { expiresIn: PRESIGN_DOWNLOAD_SECONDS },
  );
}

export async function putObject(key: string, body: Buffer, contentType: string): Promise<void> {
  await s3().send(
    new PutObjectCommand({
      Bucket: mediaBucket(),
      Key: key,
      Body: body,
      ContentType: contentType,
    }),
  );
}

export async function headObject(key: string): Promise<{ size: number; contentType: string | undefined } | null> {
  try {
    const result = await s3().send(
      new HeadObjectCommand({
        Bucket: mediaBucket(),
        Key: key,
      }),
    );
    return { size: Number(result.ContentLength ?? 0), contentType: result.ContentType };
  } catch {
    return null;
  }
}

export async function getObjectBytes(key: string, range?: { start: number; end: number }): Promise<Buffer> {
  const result = await s3().send(
    new GetObjectCommand({
      Bucket: mediaBucket(),
      Key: key,
      Range: range ? `bytes=${range.start}-${range.end}` : undefined,
    }),
  );
  const bytes = await result.Body?.transformToByteArray();
  if (!bytes) throw new Error("Could not read that file.");
  return Buffer.from(bytes);
}

export async function deleteObject(key: string | null | undefined): Promise<void> {
  if (!key || !storageConfigured()) return;
  await s3()
    .send(
      new DeleteObjectCommand({
        Bucket: mediaBucket(),
        Key: key,
      }),
    )
    .catch(() => undefined);
}

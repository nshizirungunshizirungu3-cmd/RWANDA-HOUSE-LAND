import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

export class R2ConfigurationError extends Error {
  constructor() {
    super("Cloudflare R2 storage is not configured.");
    this.name = "R2ConfigurationError";
  }
}

let client: S3Client | null = null;

function getStorageConfig() {
  const accountId = process.env.R2_ACCOUNT_ID?.trim();
  const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim();
  const bucket = process.env.R2_BUCKET_NAME?.trim();
  if (!accountId || !accessKeyId || !secretAccessKey || !bucket) {
    throw new R2ConfigurationError();
  }
  return { accountId, accessKeyId, secretAccessKey, bucket };
}

function getClient(config: ReturnType<typeof getStorageConfig>) {
  if (!client) {
    client = new S3Client({
      region: "auto",
      endpoint: `https://${config.accountId}.r2.cloudflarestorage.com`,
      forcePathStyle: true,
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
    });
  }
  return client;
}

export async function putR2Object(
  key: string,
  body: Uint8Array,
  contentType: string,
) {
  const config = getStorageConfig();
  await getClient(config).send(
    new PutObjectCommand({
      Bucket: config.bucket,
      Key: key,
      Body: body,
      ContentType: contentType,
    }),
  );
}

export async function deleteR2Object(key: string) {
  const config = getStorageConfig();
  await getClient(config).send(
    new DeleteObjectCommand({ Bucket: config.bucket, Key: key }),
  );
}

export async function createR2DownloadUrl(
  key: string,
  fileName: string,
  disposition: "attachment" | "inline" = "attachment",
) {
  const config = getStorageConfig();
  const asciiName = fileName
    .replace(/[\r\n"]/g, "_")
    .replace(/[^\x20-\x7e]/g, "_");
  const encodedName = encodeURIComponent(fileName).replace(
    /[!'()*]/g,
    (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return getSignedUrl(
    getClient(config),
    new GetObjectCommand({
      Bucket: config.bucket,
      Key: key,
      ResponseContentDisposition: `${disposition}; filename="${asciiName}"; filename*=UTF-8''${encodedName}`,
    }),
    { expiresIn: 120 },
  );
}

export async function readR2Object(key: string) {
  const config = getStorageConfig();
  const response = await getClient(config).send(
    new GetObjectCommand({ Bucket: config.bucket, Key: key }),
  );
  if (!response.Body) {
    throw new Error("Chat attachment was not found in R2.");
  }
  return {
    body: new Uint8Array(await response.Body.transformToByteArray()),
    mimeType: response.ContentType ?? "application/octet-stream",
  };
}

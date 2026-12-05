import { MongoClient, GridFSBucket } from "mongodb";
import { ObjectId } from "mongodb";

declare global {
  var ilphotexMongoClient: MongoClient | undefined;
}

export function getMongoDatabaseName() {
  return process.env.MONGODB_DB_NAME?.trim() || "ilphotex";
}

export function isMongoConfigured() {
  return Boolean(process.env.MONGODB_URI?.trim());
}

export function getMongoClient() {
  const uri = process.env.MONGODB_URI?.trim();
  if (!uri) return null;
  if (!global.ilphotexMongoClient) {
    global.ilphotexMongoClient = new MongoClient(uri, {
      maxPoolSize: 10,
      minPoolSize: 0,
      serverSelectionTimeoutMS: 8_000,
    });
  }
  return global.ilphotexMongoClient;
}

export async function pingMongo() {
  const client = getMongoClient();
  if (!client) return { configured: false, connected: false, latencyMs: 0 };
  const started = Date.now();
  try {
    await client.db(getMongoDatabaseName()).command({ ping: 1 });
    return {
      configured: true,
      connected: true,
      latencyMs: Date.now() - started,
    };
  } catch {
    return {
      configured: true,
      connected: false,
      latencyMs: Date.now() - started,
    };
  }
}

export async function uploadMongoMedia(
  fileName: string,
  mimeType: string,
  bytes: Uint8Array,
  metadata: Record<string, unknown>,
  providedId?: ObjectId,
) {
  const client = getMongoClient();
  if (!client) throw new Error("MongoDB media storage is not configured.");
  const bucket = new GridFSBucket(client.db(getMongoDatabaseName()), {
    bucketName: "chat_media",
  });
  const id = providedId ?? new ObjectId();
  try {
    await new Promise<void>((resolve, reject) => {
      const stream = bucket.openUploadStreamWithId(id, fileName, {
        metadata: { ...metadata, mimeType, size: bytes.byteLength },
      });
      stream.on("error", reject);
      stream.on("finish", resolve);
      stream.end(Buffer.from(bytes));
    });
  } catch (error) {
    try {
      await bucket.delete(id);
    } catch (cleanupError) {
      console.error("Could not clean up an incomplete MongoDB media upload.", cleanupError);
    }
    throw error;
  }
  return id.toHexString();
}

export async function deleteMongoMedia(ids: string[]) {
  const client = getMongoClient();
  if (!client) return;
  const bucket = new GridFSBucket(client.db(getMongoDatabaseName()), {
    bucketName: "chat_media",
  });
  await Promise.all(
    ids.map(async (id) => {
      if (!ObjectId.isValid(id)) return;
      try {
        await bucket.delete(new ObjectId(id));
      } catch (error) {
        console.error("Could not remove a temporary MongoDB media upload.", error);
      }
    }),
  );
}

export async function readMongoMedia(id: string) {
  const client = getMongoClient();
  if (!client || !ObjectId.isValid(id)) return null;
  const db = client.db(getMongoDatabaseName());
  const bucket = new GridFSBucket(db, { bucketName: "chat_media" });
  const file = await db
    .collection("chat_media.files")
    .findOne({ _id: new ObjectId(id) });
  if (!file) return null;
  const chunks: Buffer[] = [];
  for await (const chunk of bucket.openDownloadStream(new ObjectId(id))) {
    chunks.push(Buffer.from(chunk));
  }
  const metadata = file.metadata ?? {};
  return {
    body: Buffer.concat(chunks),
    mimeType:
      typeof metadata.mimeType === "string"
        ? metadata.mimeType
        : "application/octet-stream",
  };
}

export async function saveMongoMonitoringSnapshot(snapshot: Record<string, unknown>) {
  const client = getMongoClient();
  if (!client) return false;
  try {
    await client
      .db(getMongoDatabaseName())
      .collection("monitoring_snapshots")
      .insertOne({
        ...snapshot,
        capturedAt: new Date(),
      });
    return true;
  } catch (error) {
    console.error("MongoDB monitoring snapshot failed.", error);
    return false;
  }
}

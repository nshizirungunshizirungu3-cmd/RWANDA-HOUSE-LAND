import "dotenv/config";
import { createHash } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import {
  MongoClient,
  ObjectId,
  type AnyBulkWriteOperation,
  type Collection,
  type Document,
} from "mongodb";
import { PrismaClient } from "../generated/prisma/client";
import {
  getMongoDatabaseName,
  readMongoMedia,
  uploadMongoMedia,
} from "../lib/mongo";
import { readR2Object } from "../lib/r2-storage";

const batchId = "postgres-support-cutover-v1";
const pageSize = 250;

async function copyModel<T extends { id: string }>(
  modelName: string,
  collection: Collection<Document>,
  loadPage: (afterId?: string) => Promise<T[]>,
  toDocument: (row: T) => Promise<Document> | Document,
) {
  let afterId: string | undefined;
  let copied = 0;
  while (true) {
    const rows = await loadPage(afterId);
    if (rows.length === 0) break;
    const operations: AnyBulkWriteOperation<Document>[] = await Promise.all(
      rows.map(async (row) => ({
        updateOne: {
          filter: { id: row.id },
          update: {
            $set: { ...(await toDocument(row)), migrationBatch: batchId },
          },
          upsert: true,
        },
      })),
    );
    await collection.bulkWrite(operations, { ordered: false });
    copied += rows.length;
    afterId = rows[rows.length - 1].id;
  }
  console.log(`${modelName}: copied ${copied} records`);
  return copied;
}

async function main() {
  const connectionString = process.env.DATABASE_URL?.trim();
  const mongoUri = process.env.MONGODB_URI?.trim();
  if (!connectionString) throw new Error("DATABASE_URL is required.");
  if (!mongoUri) throw new Error("MONGODB_URI is required.");

  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString }),
  });
  const mongo = new MongoClient(mongoUri, {
    maxPoolSize: 5,
    serverSelectionTimeoutMS: 8_000,
  });

  try {
    await mongo.connect();
    const db = mongo.db(getMongoDatabaseName());
    const threads = db.collection("support_threads");
    const messages = db.collection("support_messages");
    const attachments = db.collection("support_attachments");
    const presences = db.collection("support_presence");
    const calls = db.collection("support_voice_calls");
    const signals = db.collection("support_voice_call_signals");

    const countBefore = {
      threads: await prisma.supportThread.count(),
      messages: await prisma.supportMessage.count(),
      attachments: await prisma.supportAttachment.count(),
      presences: await prisma.supportPresence.count(),
      calls: await prisma.supportVoiceCall.count(),
      signals: await prisma.supportVoiceCallSignal.count(),
    };

    const copied = {
      threads: await copyModel(
        "support_threads",
        threads,
        (afterId) =>
          prisma.supportThread.findMany({
            where: afterId ? { id: { gt: afterId } } : {},
            orderBy: { id: "asc" },
            take: pageSize,
          }),
        (row) => ({ ...row, threadId: row.id }),
      ),
      messages: await copyModel(
        "support_messages",
        messages,
        (afterId) =>
          prisma.supportMessage.findMany({
            where: afterId ? { id: { gt: afterId } } : {},
            orderBy: { id: "asc" },
            take: pageSize,
          }),
        (row) => ({ ...row, messageId: row.id }),
      ),
      attachments: await copyModel(
        "support_attachments",
        attachments,
        (afterId) =>
          prisma.supportAttachment.findMany({
            where: afterId ? { id: { gt: afterId } } : {},
            orderBy: { id: "asc" },
            take: pageSize,
          }),
        async (row) => {
          let objectKey = row.objectKey;
          if (objectKey.startsWith("mongo:")) {
            const objectId = objectKey.slice("mongo:".length);
            if (!(await readMongoMedia(objectId))) {
              throw new Error(`MongoDB attachment ${row.id} is missing its media file.`);
            }
          } else {
            const deterministicId = new ObjectId(
              createHash("sha256")
                .update(`support-attachment:${row.id}`)
                .digest()
                .subarray(0, 12),
            );
            if (!(await readMongoMedia(deterministicId.toHexString()))) {
              const file = await readR2Object(objectKey);
              await uploadMongoMedia(
                `${row.threadId}/${row.id}/${row.fileName}`,
                row.mimeType || file.mimeType,
                file.body,
                {
                  threadId: row.threadId,
                  messageId: row.messageId,
                  postgresAttachmentId: row.id,
                  migratedFromR2: true,
                },
                deterministicId,
              );
            }
            objectKey = `mongo:${deterministicId.toHexString()}`;
          }
          return { ...row, objectKey };
        },
      ),
      presences: await copyModel(
        "support_presence",
        presences,
        (afterId) =>
          prisma.supportPresence.findMany({
            where: afterId ? { id: { gt: afterId } } : {},
            orderBy: { id: "asc" },
            take: pageSize,
          }),
        (row) => ({ ...row }),
      ),
      calls: await copyModel(
        "support_voice_calls",
        calls,
        (afterId) =>
          prisma.supportVoiceCall.findMany({
            where: afterId ? { id: { gt: afterId } } : {},
            orderBy: { id: "asc" },
            take: pageSize,
          }),
        (row) => ({ ...row }),
      ),
      signals: await copyModel(
        "support_voice_call_signals",
        signals,
        (afterId) =>
          prisma.supportVoiceCallSignal.findMany({
            where: afterId ? { id: { gt: afterId } } : {},
            orderBy: { id: "asc" },
            take: pageSize,
          }),
        (row) => ({ ...row }),
      ),
    };

    const verified = {
      threads: await threads.countDocuments({ migrationBatch: batchId }),
      messages: await messages.countDocuments({ migrationBatch: batchId }),
      attachments: await attachments.countDocuments({ migrationBatch: batchId }),
      presences: await presences.countDocuments({ migrationBatch: batchId }),
      calls: await calls.countDocuments({ migrationBatch: batchId }),
      signals: await signals.countDocuments({ migrationBatch: batchId }),
    };
    const [threadIds, callIds] = await Promise.all([
      threads.distinct("id", { migrationBatch: batchId }),
      calls.distinct("id", { migrationBatch: batchId }),
    ]);
    const [orphanMessages, orphanAttachments, orphanCalls, orphanSignals] =
      await Promise.all([
        messages.countDocuments({
          migrationBatch: batchId,
          threadId: { $nin: threadIds },
        }),
        attachments.countDocuments({
          migrationBatch: batchId,
          threadId: { $nin: threadIds },
        }),
        calls.countDocuments({
          migrationBatch: batchId,
          threadId: { $nin: threadIds },
        }),
        signals.countDocuments({
          migrationBatch: batchId,
          callId: { $nin: callIds },
        }),
      ]);
    const references = {
      orphanMessages,
      orphanAttachments,
      orphanCalls,
      orphanSignals,
    };
    if (Object.values(references).some((count) => count > 0)) {
      throw new Error(`MongoDB support references are incomplete: ${JSON.stringify(references)}.`);
    }
    for (const key of Object.keys(countBefore) as (keyof typeof countBefore)[]) {
      if (countBefore[key] !== copied[key] || copied[key] !== verified[key]) {
        throw new Error(
          `${key} verification failed: PostgreSQL=${countBefore[key]}, copied=${copied[key]}, MongoDB=${verified[key]}.`,
        );
      }
    }

    console.log(JSON.stringify({ batchId, countBefore, copied, verified, references }, null, 2));
    console.log("Copy verified. PostgreSQL records were not deleted.");
  } finally {
    await prisma.$disconnect();
    await mongo.close();
  }
}

void main().catch((error: unknown) => {
  console.error("Support data copy failed. PostgreSQL records were not deleted.", error);
  process.exitCode = 1;
});

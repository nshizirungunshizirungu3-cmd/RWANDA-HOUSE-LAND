import { randomInt, randomUUID } from "node:crypto";
import type { Collection, Document, Filter, Sort } from "mongodb";
import { getMongoClient, getMongoDatabaseName } from "@/lib/mongo";

export type SupportThreadDocument = {
  id: string;
  publicId: string;
  channel: string;
  directKey: string | null;
  status: string;
  subject: string;
  guestName: string | null;
  guestEmail: string | null;
  guestPhone: string | null;
  guestAccessTokenHash: string | null;
  guestAccessExpiresAt: Date | null;
  customerId: string | null;
  sellerId: string | null;
  agentId: string | null;
  listingId: string | null;
  assignedAdminId: string | null;
  createdAt: Date;
  updatedAt: Date;
  migrationBatch?: string;
};

export type SupportMessageDocument = {
  id: string;
  threadId: string;
  authorType: string;
  adminId: string | null;
  marketplaceUserId: string | null;
  agentId: string | null;
  guestName: string | null;
  guestEmail: string | null;
  body: string;
  emailStatus: string;
  emailError: string | null;
  emailSentAt: Date | null;
  createdAt: Date;
  migrationBatch?: string;
};

export type SupportAttachmentDocument = {
  id: string;
  threadId: string;
  messageId: string | null;
  uploadedByAgentId: string | null;
  uploadedBySellerId: string | null;
  objectKey: string;
  fileName: string;
  mimeType: string;
  size: number;
  createdAt: Date;
  migrationBatch?: string;
};

type SupportPresenceDocument = {
  id: string;
  threadId: string;
  participantKey: string;
  peerId: string | null;
  isTyping: boolean;
  lastSeenAt: Date;
  updatedAt: Date;
};

type SupportCallDocument = {
  id: string;
  threadId: string;
  callerKey: string;
  calleeKey: string;
  status: string;
  mediaMode: string;
  createdAt: Date;
  updatedAt: Date;
  endedAt: Date | null;
};

type SupportCallSignalDocument = {
  id: string;
  callId: string;
  senderKey: string;
  kind: string;
  payload: Record<string, unknown>;
  createdAt: Date;
};

type SupportCollections = {
  threads: Collection<SupportThreadDocument & Document>;
  messages: Collection<SupportMessageDocument & Document>;
  attachments: Collection<SupportAttachmentDocument & Document>;
  presences: Collection<SupportPresenceDocument & Document>;
  calls: Collection<SupportCallDocument & Document>;
  signals: Collection<SupportCallSignalDocument & Document>;
};

declare global {
  var ilphotexSupportIndexes: Promise<void> | undefined;
}

function getCollections(): SupportCollections {
  const client = getMongoClient();
  if (!client) {
    throw new Error("MongoDB support storage is not configured.");
  }
  const db = client.db(getMongoDatabaseName());
  return {
    threads: db.collection<SupportThreadDocument & Document>("support_threads"),
    messages: db.collection<SupportMessageDocument & Document>("support_messages"),
    attachments: db.collection<SupportAttachmentDocument & Document>("support_attachments"),
    presences: db.collection<SupportPresenceDocument & Document>("support_presence"),
    calls: db.collection<SupportCallDocument & Document>("support_voice_calls"),
    signals: db.collection<SupportCallSignalDocument & Document>("support_voice_call_signals"),
  };
}

async function ensureIndexes(collections: SupportCollections) {
  if (!global.ilphotexSupportIndexes) {
    global.ilphotexSupportIndexes = Promise.all([
      collections.threads.createIndex({ id: 1 }, { unique: true, partialFilterExpression: { id: { $type: "string" } }, name: "support_thread_id" }),
      collections.threads.createIndex({ directKey: 1 }, { unique: true, partialFilterExpression: { directKey: { $type: "string" } }, name: "support_thread_direct_key" }),
      collections.threads.createIndex({ channel: 1, status: 1, updatedAt: -1 }, { name: "support_thread_inbox" }),
      collections.threads.createIndex({ customerId: 1, updatedAt: -1 }, { name: "support_thread_customer" }),
      collections.threads.createIndex({ sellerId: 1, updatedAt: -1 }, { name: "support_thread_seller" }),
      collections.threads.createIndex({ agentId: 1, updatedAt: -1 }, { name: "support_thread_agent" }),
      collections.threads.createIndex({ assignedAdminId: 1, status: 1 }, { name: "support_thread_admin" }),
      collections.threads.createIndex({ guestAccessTokenHash: 1, guestAccessExpiresAt: 1 }, { name: "support_thread_guest_token" }),
      collections.messages.createIndex({ id: 1 }, { unique: true, partialFilterExpression: { id: { $type: "string" } }, name: "support_message_id" }),
      collections.messages.createIndex({ threadId: 1, createdAt: -1 }, { name: "support_message_thread_created" }),
      collections.messages.createIndex({ emailStatus: 1, createdAt: 1 }, { name: "support_message_email_status" }),
      collections.attachments.createIndex({ id: 1 }, { unique: true, partialFilterExpression: { id: { $type: "string" } }, name: "support_attachment_id" }),
      collections.attachments.createIndex({ objectKey: 1 }, { unique: true, name: "support_attachment_object_key" }),
      collections.attachments.createIndex({ threadId: 1, createdAt: 1 }, { name: "support_attachment_thread_created" }),
      collections.attachments.createIndex({ messageId: 1 }, { name: "support_attachment_message" }),
      collections.presences.createIndex({ threadId: 1, participantKey: 1 }, { unique: true, name: "support_presence_participant" }),
      collections.calls.createIndex({ id: 1 }, { unique: true, partialFilterExpression: { id: { $type: "string" } }, name: "support_call_id" }),
      collections.calls.createIndex({ threadId: 1, status: 1, createdAt: -1 }, { name: "support_call_thread_status" }),
      collections.signals.createIndex({ id: 1 }, { unique: true, partialFilterExpression: { id: { $type: "string" } }, name: "support_call_signal_id" }),
      collections.signals.createIndex({ callId: 1, createdAt: 1 }, { name: "support_call_signal_call" }),
    ]).then(() => undefined).catch((error: unknown) => {
      global.ilphotexSupportIndexes = undefined;
      throw error;
    });
  }
  await global.ilphotexSupportIndexes;
}

export async function getMongoSupportCollections() {
  const collections = getCollections();
  await ensureIndexes(collections);
  return collections;
}

export function createSupportId() {
  return randomUUID();
}

export function createSupportPublicId() {
  const timestampPart = Date.now().toString().slice(-9).padStart(9, "0");
  const randomPart = Array.from({ length: 8 }, () => randomInt(10)).join("");
  return `SEP${timestampPart}${randomPart}`;
}

export async function findMongoSupportThread(threadId: string) {
  const { threads } = await getMongoSupportCollections();
  return threads.findOne({ id: threadId });
}

export async function findMongoSupportThreadByDirectKey(directKey: string) {
  const { threads } = await getMongoSupportCollections();
  return threads.findOne({ directKey });
}

export async function findMongoSupportThreadByPublicId(publicId: string) {
  const { threads } = await getMongoSupportCollections();
  return threads.findOne({ publicId });
}

export async function findMongoSupportThreads(
  filter: Filter<SupportThreadDocument & Document>,
  options: { limit?: number; skip?: number; sort?: Sort } = {},
) {
  const { threads } = await getMongoSupportCollections();
  return threads
    .find(filter)
    .sort(options.sort ?? { updatedAt: -1 })
    .skip(Math.max(0, options.skip ?? 0))
    .limit(Math.max(1, Math.min(options.limit ?? 100, 10_000)))
    .toArray();
}

export async function countMongoSupportThreads(filter: Filter<SupportThreadDocument & Document> = {}) {
  const { threads } = await getMongoSupportCollections();
  return threads.countDocuments(filter);
}

export async function listMongoSupportThreadIds(
  filter: Filter<SupportThreadDocument & Document> = {},
) {
  const { threads } = await getMongoSupportCollections();
  const matches = await threads.find(filter, { projection: { id: 1 } }).toArray();
  return matches.map((thread) => thread.id);
}

export async function countMongoSupportThreadsByStatus(
  filter: Filter<SupportThreadDocument & Document> = {},
) {
  const { threads } = await getMongoSupportCollections();
  const groups = await threads.aggregate<{ _id: string; count: number }>([
    { $match: filter },
    { $group: { _id: "$status", count: { $sum: 1 } } },
  ]).toArray();
  return new Map(groups.map(({ _id, count }) => [_id, count]));
}

export async function countMongoSupportThreadsByCustomerIds(customerIds: string[]) {
  const { threads } = await getMongoSupportCollections();
  if (!customerIds.length) return new Map<string, number>();
  const counts = await threads.aggregate<{ _id: string; count: number }>([
    { $match: { customerId: { $in: customerIds } } },
    { $group: { _id: "$customerId", count: { $sum: 1 } } },
  ]).toArray();
  return new Map(counts.map(({ _id, count }) => [_id, count]));
}

export async function countMongoSupportMessagesByAuthorType(threadIds: string[]) {
  const { messages } = await getMongoSupportCollections();
  if (!threadIds.length) return new Map<string, number>();
  const groups = await messages.aggregate<{ _id: string; count: number }>([
    { $match: { threadId: { $in: threadIds } } },
    { $group: { _id: "$authorType", count: { $sum: 1 } } },
  ]).toArray();
  return new Map(groups.map((group) => [group._id, group.count]));
}

export async function findMongoSupportMessageThreadIds(query: string) {
  const { messages } = await getMongoSupportCollections();
  const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return messages.distinct("threadId", {
    body: { $regex: escaped, $options: "i" },
  });
}

export async function getMongoSupportThreadSummaries(threadIds: string[]) {
  const { messages } = await getMongoSupportCollections();
  if (!threadIds.length) {
    return new Map<
      string,
      { latestMessage: string; latestAuthorType: string; latestCreatedAt: Date; messageCount: number }
    >();
  }
  const summaries = await messages.aggregate<{
    _id: string;
    latestMessage: string;
    latestAuthorType: string;
    latestCreatedAt: Date;
    messageCount: number;
  }>([
    { $match: { threadId: { $in: threadIds } } },
    { $sort: { createdAt: -1, id: -1 } },
    {
      $group: {
        _id: "$threadId",
        latestMessage: { $first: "$body" },
        latestAuthorType: { $first: "$authorType" },
        latestCreatedAt: { $first: "$createdAt" },
        messageCount: { $sum: 1 },
      },
    },
  ]).toArray();
  return new Map(
    summaries.map((summary) => [
      summary._id,
      {
        latestMessage: summary.latestMessage,
        latestAuthorType: summary.latestAuthorType,
        latestCreatedAt: summary.latestCreatedAt,
        messageCount: summary.messageCount,
      },
    ]),
  );
}

export async function insertMongoSupportThread(
  thread: Pick<SupportThreadDocument, "channel" | "status" | "subject"> &
    Partial<Omit<SupportThreadDocument, "channel" | "status" | "subject">>,
) {
  const now = new Date();
  const document: SupportThreadDocument = {
    ...thread,
    id: thread.id ?? createSupportId(),
    publicId: thread.publicId ?? createSupportPublicId(),
    directKey: thread.directKey ?? null,
    guestName: thread.guestName ?? null,
    guestEmail: thread.guestEmail ?? null,
    guestPhone: thread.guestPhone ?? null,
    guestAccessTokenHash: thread.guestAccessTokenHash ?? null,
    guestAccessExpiresAt: thread.guestAccessExpiresAt ?? null,
    customerId: thread.customerId ?? null,
    sellerId: thread.sellerId ?? null,
    agentId: thread.agentId ?? null,
    listingId: thread.listingId ?? null,
    assignedAdminId: thread.assignedAdminId ?? null,
    createdAt: thread.createdAt ?? now,
    updatedAt: thread.updatedAt ?? now,
  };
  const { threads } = await getMongoSupportCollections();
  await threads.insertOne(document);
  return document;
}

export async function upsertMongoDirectSupportThread({
  directKey,
  create,
  update,
}: {
  directKey: string;
  create: Omit<SupportThreadDocument, "id" | "publicId" | "createdAt" | "updatedAt" | "directKey" | "migrationBatch">;
  update: Partial<Pick<SupportThreadDocument, "status" | "subject" | "updatedAt">>;
}) {
  const { threads } = await getMongoSupportCollections();
  const now = new Date();
  await threads.updateOne(
    { directKey },
    {
      $setOnInsert: {
        ...create,
        id: createSupportId(),
        publicId: createSupportPublicId(),
        directKey,
        createdAt: now,
        updatedAt: now,
      },
    },
    { upsert: true },
  );
  if (Object.keys(update).length) {
    await threads.updateOne({ directKey }, { $set: { ...update, updatedAt: now } });
  }
  const thread = await threads.findOne({ directKey });
  if (!thread) throw new Error("MongoDB did not return the saved direct conversation.");
  return thread;
}

export async function deleteMongoSupportThread(threadId: string) {
  const { threads, messages, attachments, presences, calls, signals } =
    await getMongoSupportCollections();
  const threadCalls = await calls.find({ threadId }, { projection: { id: 1 } }).toArray();
  const callIds = threadCalls.map((call) => call.id);
  await Promise.all([
    messages.deleteMany({ threadId }),
    attachments.deleteMany({ threadId }),
    presences.deleteMany({ threadId }),
    calls.deleteMany({ threadId }),
    signals.deleteMany({ callId: { $in: callIds } }),
  ]);
  await threads.deleteOne({ id: threadId });
}

export async function updateMongoSupportThread(
  threadId: string,
  update: Partial<Omit<SupportThreadDocument, "id" | "createdAt">>,
) {
  const { threads } = await getMongoSupportCollections();
  const result = await threads.updateOne(
    { id: threadId },
    { $set: { ...update, updatedAt: new Date() } },
  );
  return result.matchedCount > 0;
}

export async function createMongoSupportMessage(
  message: Pick<SupportMessageDocument, "threadId" | "authorType" | "body"> &
    Partial<Omit<SupportMessageDocument, "threadId" | "authorType" | "body" | "migrationBatch">>,
) {
  const document: SupportMessageDocument = {
    ...message,
    id: message.id ?? createSupportId(),
    adminId: message.adminId ?? null,
    marketplaceUserId: message.marketplaceUserId ?? null,
    agentId: message.agentId ?? null,
    guestName: message.guestName ?? null,
    guestEmail: message.guestEmail ?? null,
    emailStatus: message.emailStatus ?? "NOT_REQUIRED",
    emailError: message.emailError ?? null,
    emailSentAt: message.emailSentAt ?? null,
    createdAt: message.createdAt ?? new Date(),
  };
  const { messages } = await getMongoSupportCollections();
  await messages.insertOne(document);
  return document;
}

export async function listMongoSupportMessages(threadId: string, limit = 100) {
  const { messages } = await getMongoSupportCollections();
  const rows = await messages
    .find({ threadId })
    .sort({ createdAt: -1, id: -1 })
    .limit(Math.max(1, Math.min(limit, 10_000)))
    .toArray();
  return rows.reverse();
}

export async function findMongoSupportMessages(
  filter: Filter<SupportMessageDocument & Document>,
  limit = 100,
  skip = 0,
) {
  const { messages } = await getMongoSupportCollections();
  return messages
    .find(filter)
    .sort({ createdAt: -1 })
    .skip(Math.max(0, skip))
    .limit(Math.max(1, Math.min(limit, 10_000)))
    .toArray();
}

export async function countMongoSupportMessages(
  filter: Filter<SupportMessageDocument & Document> = {},
) {
  const { messages } = await getMongoSupportCollections();
  return messages.countDocuments(filter);
}

export async function countMongoSupportMessagesByAuthor(
  filter: Filter<SupportMessageDocument & Document> = {},
) {
  const { messages } = await getMongoSupportCollections();
  const groups = await messages.aggregate<{ _id: string; count: number }>([
    { $match: filter },
    { $group: { _id: "$authorType", count: { $sum: 1 } } },
  ]).toArray();
  return new Map(groups.map(({ _id, count }) => [_id, count]));
}

export async function listMongoSupportMessageThreadIds(
  filter: Filter<SupportMessageDocument & Document> = {},
) {
  const { messages } = await getMongoSupportCollections();
  return messages.distinct("threadId", filter);
}

export async function listMongoSupportAttachments(threadId: string, messageId?: string | null) {
  const { attachments } = await getMongoSupportCollections();
  return attachments
    .find({ threadId, messageId: messageId ?? null })
    .sort({ createdAt: 1, id: 1 })
    .toArray();
}

export async function listMongoSupportAttachmentsForMessages(
  threadId: string,
  messageIds: string[],
) {
  if (!messageIds.length) return [];
  const { attachments } = await getMongoSupportCollections();
  return attachments
    .find({ threadId, messageId: { $in: messageIds } })
    .sort({ createdAt: 1, id: 1 })
    .toArray();
}

export async function deleteMongoSupportMessage(messageId: string) {
  const { messages, attachments } = await getMongoSupportCollections();
  await attachments.deleteMany({ messageId });
  await messages.deleteOne({ id: messageId });
}

export async function updateMongoSupportMessage(
  messageId: string,
  update: Partial<Pick<SupportMessageDocument, "emailStatus" | "emailError" | "emailSentAt">>,
) {
  const { messages } = await getMongoSupportCollections();
  const result = await messages.updateOne({ id: messageId }, { $set: update });
  return result.matchedCount > 0;
}

export async function createMongoSupportAttachments(
  attachments: Array<Omit<SupportAttachmentDocument, "id" | "createdAt">>,
) {
  if (!attachments.length) return [];
  const documents = attachments.map((attachment) => ({
    ...attachment,
    id: createSupportId(),
    createdAt: new Date(),
  }));
  const { attachments: collection } = await getMongoSupportCollections();
  await collection.insertMany(documents);
  return documents;
}

export async function findMongoSupportAttachment(attachmentId: string) {
  const { attachments } = await getMongoSupportCollections();
  return attachments.findOne({ id: attachmentId });
}

export async function getMongoSupportPresence(threadId: string, participantKey: string) {
  const { presences } = await getMongoSupportCollections();
  return presences.findOne({ threadId, participantKey });
}

export async function updateMongoSupportPresence(
  threadId: string,
  participantKey: string,
  update: { isTyping: boolean; peerId?: string | null },
) {
  const { presences } = await getMongoSupportCollections();
  const now = new Date();
  await presences.updateOne(
    { threadId, participantKey },
    {
      $set: {
        isTyping: update.isTyping,
        lastSeenAt: now,
        updatedAt: now,
        ...(update.peerId !== undefined ? { peerId: update.peerId } : {}),
      },
      $setOnInsert: { id: createSupportId() },
    },
    { upsert: true },
  );
}

export async function listStaleMongoSupportCalls(threadId: string, now: Date) {
  const { calls } = await getMongoSupportCollections();
  return calls
    .find({
      threadId,
      $or: [
        { status: "RINGING", createdAt: { $lt: new Date(now.getTime() - 60_000) } },
        { status: "ACTIVE", updatedAt: { $lt: new Date(now.getTime() - 90_000) } },
      ],
    })
    .toArray();
}

export async function findActiveMongoSupportCall(threadId: string, participantKey?: string) {
  const { calls } = await getMongoSupportCollections();
  return calls.findOne({
    threadId,
    status: { $in: ["RINGING", "ACTIVE"] },
    ...(participantKey
      ? { $or: [{ callerKey: participantKey }, { calleeKey: participantKey }] }
      : {}),
  }, { sort: { createdAt: -1 } });
}

export async function findMongoSupportCall(callId: string, threadId: string, participantKey?: string) {
  const { calls } = await getMongoSupportCollections();
  return calls.findOne({
    id: callId,
    threadId,
    ...(participantKey
      ? { $or: [{ callerKey: participantKey }, { calleeKey: participantKey }] }
      : {}),
  });
}

export async function createMongoSupportCall(
  call: Omit<SupportCallDocument, "id" | "createdAt" | "updatedAt" | "endedAt">,
) {
  const now = new Date();
  const document: SupportCallDocument = {
    ...call,
    id: createSupportId(),
    createdAt: now,
    updatedAt: now,
    endedAt: null,
  };
  const { calls } = await getMongoSupportCollections();
  await calls.insertOne(document);
  return document;
}

export async function updateMongoSupportCall(
  callId: string,
  update: Partial<Pick<SupportCallDocument, "status" | "endedAt" | "updatedAt">>,
  expectedStatus?: string,
) {
  const { calls } = await getMongoSupportCollections();
  const result = await calls.updateOne(
    { id: callId, ...(expectedStatus ? { status: expectedStatus } : {}) },
    { $set: { ...update, updatedAt: update.updatedAt ?? new Date() } },
  );
  return result.matchedCount > 0;
}

export async function createMongoSupportCallSignal(
  signal: Omit<SupportCallSignalDocument, "id" | "createdAt">,
) {
  const document: SupportCallSignalDocument = {
    ...signal,
    id: createSupportId(),
    createdAt: new Date(),
  };
  const { signals } = await getMongoSupportCollections();
  await signals.insertOne(document);
  return document;
}

export async function listMongoSupportCallSignals(callId: string, exceptSenderKey: string, limit = 50) {
  const { signals } = await getMongoSupportCollections();
  return signals
    .find({ callId, senderKey: { $ne: exceptSenderKey } })
    .sort({ createdAt: 1 })
    .limit(limit)
    .toArray();
}

export async function deleteMongoSupportCallSignals(callIds: string[]) {
  if (!callIds.length) return;
  const { signals } = await getMongoSupportCollections();
  await signals.deleteMany({ callId: { $in: callIds } });
}

import { getPrisma } from "@/lib/prisma";
import {
  createMongoSupportAttachments,
  createMongoSupportMessage,
  deleteMongoSupportMessage,
  findMongoSupportThreads,
  getMongoSupportThreadSummaries,
  listMongoSupportAttachments,
  listMongoSupportAttachmentsForMessages,
  listMongoSupportMessages,
  updateMongoSupportThread,
} from "@/lib/mongo-support";
import type { SupportMessageDocument, SupportThreadDocument } from "@/lib/mongo-support";
import type { UploadedSupportChatAttachment } from "@/lib/support-chat-attachments";

type MessageInput = Pick<SupportMessageDocument, "authorType" | "body"> &
  Partial<
    Omit<
      SupportMessageDocument,
      "id" | "threadId" | "authorType" | "body" | "createdAt"
    >
  >;

export async function saveSupportConversationMessage({
  threadId,
  message,
  uploaded = [],
  uploadedByAgentId = null,
  uploadedBySellerId = null,
  threadUpdate,
}: {
  threadId: string;
  message: MessageInput;
  uploaded?: UploadedSupportChatAttachment[];
  uploadedByAgentId?: string | null;
  uploadedBySellerId?: string | null;
  threadUpdate: Partial<Omit<SupportThreadDocument, "id" | "createdAt">>;
}) {
  const saved = await createMongoSupportMessage({
    threadId,
    authorType: message.authorType,
    body: message.body,
    adminId: message.adminId ?? null,
    marketplaceUserId: message.marketplaceUserId ?? null,
    agentId: message.agentId ?? null,
    guestName: message.guestName ?? null,
    guestEmail: message.guestEmail ?? null,
    emailStatus: message.emailStatus ?? "NOT_REQUIRED",
    emailError: message.emailError ?? null,
    emailSentAt: message.emailSentAt ?? null,
  });
  try {
    await createMongoSupportAttachments(
      uploaded.map((attachment) => ({
        threadId,
        messageId: saved.id,
        uploadedByAgentId,
        uploadedBySellerId,
        objectKey: attachment.key,
        fileName: attachment.fileName,
        mimeType: attachment.mimeType,
        size: attachment.size,
      })),
    );
    const updated = await updateMongoSupportThread(threadId, threadUpdate);
    if (!updated) throw new Error("Support conversation disappeared while saving the reply.");
  } catch (error) {
    await deleteMongoSupportMessage(saved.id);
    throw error;
  }
  return saved;
}

export async function getSupportConversationMessages(threadId: string, limit = 100) {
  const [messages, threadAttachments] = await Promise.all([
    listMongoSupportMessages(threadId, limit),
    listMongoSupportAttachments(threadId, null),
  ]);
  const messageIds = messages.map((message) => message.id);
  const [attachments, admins, agents, users] = await Promise.all([
    listMongoSupportAttachmentsForMessages(threadId, messageIds),
    getPrisma().adminUser.findMany({
      where: {
        id: {
          in: messages.flatMap((message) => message.adminId ? [message.adminId] : []),
        },
      },
      select: { id: true, name: true },
    }),
    getPrisma().agent.findMany({
      where: {
        id: {
          in: messages.flatMap((message) => message.agentId ? [message.agentId] : []),
        },
      },
      select: { id: true, name: true },
    }),
    getPrisma().marketplaceUser.findMany({
      where: {
        id: {
          in: messages.flatMap((message) => message.marketplaceUserId ? [message.marketplaceUserId] : []),
        },
      },
      select: { id: true, name: true },
    }),
  ]);
  const adminNames = new Map(admins.map((admin) => [admin.id, admin.name]));
  const agentNames = new Map(agents.map((agent) => [agent.id, agent.name]));
  const userNames = new Map(users.map((user) => [user.id, user.name]));
  const attachmentsByMessage = new Map<string, typeof attachments>();
  for (const attachment of attachments) {
    if (!attachment.messageId) continue;
    const list = attachmentsByMessage.get(attachment.messageId) ?? [];
    list.push(attachment);
    attachmentsByMessage.set(attachment.messageId, list);
  }
  return {
    messages: messages.map((message) => ({
      id: message.id,
      authorType: message.authorType,
      body: message.body,
      createdAt: message.createdAt,
      agent: message.agentId ? { name: agentNames.get(message.agentId) ?? "Agent" } : null,
      admin: message.adminId
        ? { name: adminNames.get(message.adminId) ?? "Administrator" }
        : null,
      marketplaceUser: message.marketplaceUserId
        ? { name: userNames.get(message.marketplaceUserId) ?? "Customer" }
        : null,
      attachments: (attachmentsByMessage.get(message.id) ?? []).map((attachment) => ({
        id: attachment.id,
        fileName: attachment.fileName,
        mimeType: attachment.mimeType,
        size: attachment.size,
      })),
    })),
    threadAttachments: threadAttachments.map((attachment) => ({
      id: attachment.id,
      fileName: attachment.fileName,
      mimeType: attachment.mimeType,
      size: attachment.size,
    })),
  };
}

export async function getCustomerSupportDashboardThreads(customerId: string) {
  const threads = await findMongoSupportThreads(
    { customerId, channel: "CUSTOMER" },
    { limit: 10_000 },
  );
  const listingIds = [...new Set(
    threads.flatMap((thread) => thread.listingId ? [thread.listingId] : []),
  )];
  const agentIds = [...new Set(
    threads.flatMap((thread) => thread.agentId ? [thread.agentId] : []),
  )];
  const [listings, directAgents, summaries] = await Promise.all([
    listingIds.length
      ? getPrisma().listing.findMany({
          where: { id: { in: listingIds } },
          select: {
            id: true,
            assignedAgentId: true,
            assignedAgent: { select: { name: true } },
          },
        })
      : Promise.resolve([]),
    agentIds.length
      ? getPrisma().agent.findMany({
          where: { id: { in: agentIds } },
          select: { id: true, name: true },
        })
      : Promise.resolve([]),
    getMongoSupportThreadSummaries(threads.map((thread) => thread.id)),
  ]);
  const listingsById = new Map(listings.map((listing) => [listing.id, listing]));
  const agentsById = new Map(directAgents.map((agent) => [agent.id, agent]));
  return threads.map((thread) => {
    const listing = thread.listingId ? listingsById.get(thread.listingId) : null;
    const summary = summaries.get(thread.id);
    return {
      id: thread.id,
      publicId: thread.publicId,
      subject: thread.subject,
      status: thread.status,
      updatedAt: thread.updatedAt,
      agentId: thread.agentId,
      listing: listing
        ? {
            assignedAgentId: listing.assignedAgentId,
            assignedAgent: listing.assignedAgent,
          }
        : null,
      agent: thread.agentId ? agentsById.get(thread.agentId) ?? null : null,
      messages: summary
        ? [{
            authorType: summary.latestAuthorType,
            body: summary.latestMessage,
            createdAt: summary.latestCreatedAt,
          }]
        : [],
      messageCount: summary?.messageCount ?? 0,
    };
  });
}

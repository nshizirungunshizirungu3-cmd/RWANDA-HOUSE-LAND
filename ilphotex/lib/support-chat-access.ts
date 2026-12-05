import { getMongoSupportCollections, findMongoSupportThread } from "@/lib/mongo-support";
import { getPrisma } from "@/lib/prisma";

export async function findSellerSupportThread(threadId: string, sellerId: string) {
  const thread = await findMongoSupportThread(threadId);
  if (!thread || thread.sellerId !== sellerId || thread.channel !== "SELLER") return null;
  return {
    id: thread.id,
    publicId: thread.publicId,
    sellerId: thread.sellerId,
    agentId: thread.agentId,
    channel: thread.channel,
    status: thread.status,
    subject: thread.subject,
    listingId: thread.listingId,
    createdAt: thread.createdAt,
  };
}

export async function hasActiveSellerAgent(sellerId: string, agentId: string | null) {
  if (!agentId) return false;
  const assignment = await getPrisma().sellerAgentAssignment.findFirst({
    where: { sellerId, agentId, status: "ACTIVE" },
    select: { id: true },
  });
  return Boolean(assignment);
}

export async function findAgentSupportThread(threadId: string, agentId: string) {
  const thread = await findMongoSupportThread(threadId);
  if (!thread) return null;
  const prisma = getPrisma();
  const [assignment, listing, authoredMessage] = await Promise.all([
    thread.sellerId
      ? prisma.sellerAgentAssignment.findFirst({
          where: { sellerId: thread.sellerId, agentId, status: "ACTIVE" },
          select: { id: true },
        })
      : Promise.resolve(null),
    thread.listingId
      ? prisma.listing.findUnique({
          where: { id: thread.listingId },
          select: { assignedAgentId: true },
        })
      : Promise.resolve(null),
    (async () => {
      const { messages } = await getMongoSupportCollections();
      return messages.findOne({ threadId, agentId });
    })(),
  ]);
  if (
    thread.agentId !== agentId &&
    !assignment &&
    listing?.assignedAgentId !== agentId &&
    !authoredMessage
  ) {
    return null;
  }
  return {
    id: thread.id,
    publicId: thread.publicId,
    sellerId: thread.sellerId,
    customerId: thread.customerId,
    agentId: thread.agentId,
    channel: thread.channel,
    status: thread.status,
    subject: thread.subject,
    listingId: thread.listingId,
    createdAt: thread.createdAt,
    listing: listing ? { assignedAgentId: listing.assignedAgentId } : null,
  };
}

export async function findCustomerSupportThread(threadId: string, customerId: string) {
  const thread = await findMongoSupportThread(threadId);
  if (!thread || thread.customerId !== customerId || thread.channel !== "CUSTOMER") return null;
  const listing = thread.listingId
    ? await getPrisma().listing.findUnique({
        where: { id: thread.listingId },
        select: { assignedAgentId: true },
      })
    : null;
  return {
    id: thread.id,
    publicId: thread.publicId,
    customerId: thread.customerId,
    agentId: thread.agentId,
    channel: thread.channel,
    status: thread.status,
    subject: thread.subject,
    listingId: thread.listingId,
    createdAt: thread.createdAt,
    listing: listing ? { assignedAgentId: listing.assignedAgentId } : null,
  };
}

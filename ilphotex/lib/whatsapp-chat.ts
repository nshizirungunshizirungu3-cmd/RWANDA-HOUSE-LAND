import { getAdminSession } from "@/lib/admin-auth";
import { isSuperAdmin } from "@/lib/admin-permissions";
import { getPublicAccountSession } from "@/lib/account-auth";
import type { Document, Filter } from "mongodb";
import { getPrisma } from "@/lib/prisma";
import {
  findMongoSupportThread,
  findMongoSupportThreads,
  getMongoSupportThreadSummaries,
} from "@/lib/mongo-support";
import type { SupportThreadDocument } from "@/lib/mongo-support";
import { getSupportContactOptionsForRole } from "@/lib/support-contact-options";
import { hasActiveSellerAgent } from "@/lib/support-chat-access";
import type {
  WhatsAppContact,
  WhatsAppConversation,
  WhatsAppIdentity,
  WhatsAppRole,
} from "@/lib/whatsapp-types";

export type {
  WhatsAppContact,
  WhatsAppConversation,
  WhatsAppIdentity,
  WhatsAppRole,
} from "@/lib/whatsapp-types";

const roleLabels: Record<WhatsAppRole, string> = {
  ADMIN: "Super Admin",
  AGENT: "Agent",
  SELLER: "Seller",
  CUSTOMER: "Customer",
};

type WhatsAppContactRecord = WhatsAppIdentity & { publicId: string };

export function whatsappParticipantKey(role: WhatsAppRole, id: string) {
  return `${role}:${id}`;
}

export function createWhatsAppDirectKey(
  first: WhatsAppIdentity,
  second: WhatsAppIdentity,
) {
  return `|${[whatsappParticipantKey(first.role, first.id), whatsappParticipantKey(second.role, second.id)].sort().join("|")}|`;
}

function parseWhatsAppDirectKey(value: string | null) {
  if (!value) return [];
  return value
    .split("|")
    .filter(Boolean)
    .map((part) => {
      const separator = part.indexOf(":");
      if (separator <= 0) return null;
      const role = part.slice(0, separator);
      const id = part.slice(separator + 1);
      if (
        !id ||
        !Object.prototype.hasOwnProperty.call(roleLabels, role)
      ) {
        return null;
      }
      return { role: role as WhatsAppRole, id };
    })
    .filter((entry): entry is WhatsAppIdentity => entry !== null);
}

export async function getWhatsAppIdentity(): Promise<WhatsAppIdentity | null> {
  const admin = await getAdminSession();
  if (admin) {
    return {
      id: admin.id,
      name: admin.name,
      role: "ADMIN",
      canViewAllContacts: await isSuperAdmin(admin.id),
    };
  }
  const account = await getPublicAccountSession();
  if (!account) return null;
  if (account.type === "agent") {
    return account.status === "APPROVED"
      ? { id: account.id, name: account.name, role: "AGENT" }
      : null;
  }
  if (account.type === "seller") {
    return account.sellerStatus === "APPROVED"
      ? { id: account.id, name: account.name, role: "SELLER" }
      : null;
  }
  return { id: account.id, name: account.name, role: "CUSTOMER" };
}

async function findContactById(
  identity: WhatsAppIdentity,
  role: WhatsAppRole,
  id: string,
): Promise<WhatsAppContactRecord | null> {
  const prisma = getPrisma();
  if (identity.role === "ADMIN") {
    if (!identity.canViewAllContacts) return null;
    if (role === "ADMIN") {
      const admin = await prisma.adminUser.findFirst({
        where: { id: { equals: id, not: identity.id } },
        select: { id: true, publicId: true, name: true },
      });
      return admin ? { ...admin, role } : null;
    }
    if (role === "AGENT") {
      const agent = await prisma.agent.findFirst({
        where: { id },
        select: { id: true, publicId: true, name: true },
      });
      return agent ? { ...agent, role } : null;
    }
    const user = await prisma.marketplaceUser.findFirst({
      where: { id, role },
      select: { id: true, publicId: true, name: true },
    });
    return user ? { ...user, role } : null;
  }

  if (identity.role === "AGENT" && role === "SELLER") {
    const assignment = await prisma.sellerAgentAssignment.findFirst({
      where: { agentId: identity.id, sellerId: id, status: "ACTIVE" },
      select: {
        seller: {
          select: {
            id: true,
            publicId: true,
            name: true,
            isActive: true,
            role: true,
            sellerStatus: true,
          },
        },
      },
    });
    const seller = assignment?.seller;
    return seller?.isActive && seller.role === "SELLER" && seller.sellerStatus === "APPROVED"
      ? { id: seller.id, publicId: seller.publicId, name: seller.name, role }
      : null;
  }
  if (identity.role === "SELLER" && role === "AGENT") {
    const assignment = await prisma.sellerAgentAssignment.findFirst({
      where: { sellerId: identity.id, agentId: id, status: "ACTIVE" },
      select: { agent: { select: { id: true, publicId: true, name: true, status: true } } },
    });
    const agent = assignment?.agent;
    return agent?.status === "APPROVED"
      ? { id: agent.id, publicId: agent.publicId, name: agent.name, role }
      : null;
  }
  if (identity.role === "AGENT" && role === "CUSTOMER") {
    const inquiry = await prisma.customerInquiry.findFirst({
      where: {
        customerId: id,
        customer: { is: { isActive: true, role: "CUSTOMER" } },
        OR: [
          { assignedAgentId: identity.id },
          { listing: { is: { assignedAgentId: identity.id } } },
        ],
      },
      select: { customer: { select: { id: true, publicId: true, name: true } } },
    });
    return inquiry?.customer ? { ...inquiry.customer, role } : null;
  }
  if (identity.role === "CUSTOMER" && role === "AGENT") {
    const inquiry = await prisma.customerInquiry.findFirst({
      where: {
        customerId: identity.id,
        OR: [
          { assignedAgentId: id },
          { listing: { is: { assignedAgentId: id } } },
        ],
        assignedAgent: { is: { status: "APPROVED" } },
      },
      select: { assignedAgent: { select: { id: true, publicId: true, name: true } } },
    });
    const agent = inquiry?.assignedAgent;
    return agent ? { ...agent, role } : null;
  }
  if (identity.role === "SELLER" && role === "CUSTOMER") {
    const inquiry = await prisma.customerInquiry.findFirst({
      where: {
        customerId: id,
        customer: { is: { isActive: true, role: "CUSTOMER" } },
        listing: { is: { sellerId: identity.id } },
      },
      select: { customer: { select: { id: true, publicId: true, name: true } } },
    });
    return inquiry?.customer ? { ...inquiry.customer, role } : null;
  }
  if (identity.role === "CUSTOMER" && role === "SELLER") {
    const inquiry = await prisma.customerInquiry.findFirst({
      where: {
        customerId: identity.id,
        listing: {
          is: {
            sellerId: id,
            seller: { is: { isActive: true, role: "SELLER", sellerStatus: "APPROVED" } },
          },
        },
      },
      select: {
        listing: {
          select: { seller: { select: { id: true, publicId: true, name: true } } },
        },
      },
    });
    const seller = inquiry?.listing?.seller;
    return seller ? { ...seller, role } : null;
  }
  return null;
}

export async function findWhatsAppContact(
  identity: WhatsAppIdentity,
  role: WhatsAppRole,
  publicId: string,
) {
  if (identity.role === "ADMIN" && !identity.canViewAllContacts) return null;
  const prisma = getPrisma();
  let id: string | null = null;
  if (role === "ADMIN") {
    const contact = await prisma.adminUser.findUnique({
      where: { publicId },
      select: { id: true },
    });
    id = contact?.id ?? null;
  } else if (role === "AGENT") {
    const contact = await prisma.agent.findUnique({
      where: { publicId },
      select: { id: true },
    });
    id = contact?.id ?? null;
  } else {
    const contact = await prisma.marketplaceUser.findFirst({
      where: { publicId, role },
      select: { id: true },
    });
    id = contact?.id ?? null;
  }
  return id ? findContactById(identity, role, id) : null;
}

export async function findConfiguredWhatsAppSupportContact(
  identity: WhatsAppIdentity,
  optionId: string,
  topic: string,
) {
  const option = (await getSupportContactOptionsForRole(identity.role)).find(
    (contact) => contact.id === optionId && contact.label === topic,
  );
  if (!option?.helperPublicId) return null;

  const prisma = getPrisma();
  let contact: WhatsAppContactRecord | null = null;
  if (option.helperRole === "ADMIN") {
    const admin = await prisma.adminUser.findUnique({
      where: { publicId: option.helperPublicId },
      select: { id: true, publicId: true, name: true },
    });
    contact = admin ? { ...admin, role: "ADMIN" } : null;
  } else if (option.helperRole === "AGENT") {
    const agent = await prisma.agent.findFirst({
      where: {
        publicId: option.helperPublicId,
        status: "APPROVED",
        isActive: true,
      },
      select: { id: true, publicId: true, name: true },
    });
    contact = agent ? { ...agent, role: "AGENT" } : null;
  } else {
    const user = await prisma.marketplaceUser.findFirst({
      where: {
        publicId: option.helperPublicId,
        role: option.helperRole,
        isActive: true,
        ...(option.helperRole === "SELLER"
          ? { sellerStatus: "APPROVED" }
          : {}),
      },
      select: { id: true, publicId: true, name: true },
    });
    contact = user ? { ...user, role: option.helperRole } : null;
  }
  if (
    contact?.id === identity.id &&
    contact.role === identity.role
  ) {
    return null;
  }
  return contact;
}

export async function searchWhatsAppContacts(
  identity: WhatsAppIdentity,
  query: string,
  page = 1,
): Promise<{ contacts: WhatsAppContact[]; hasMore: boolean }> {
  const prisma = getPrisma();
  const contacts = new Map<string, WhatsAppContactRecord>();
  const add = (contact: WhatsAppContactRecord | null | undefined) => {
    if (contact && !(contact.id === identity.id && contact.role === identity.role)) {
      contacts.set(`${contact.role}:${contact.id}`, contact);
    }
  };

  if (identity.role === "ADMIN") {
    if (!identity.canViewAllContacts) return { contacts: [], hasMore: false };
    const needle = query.trim();
    const take = page * 50 + 1;
    const searchFilter = needle
      ? {
          OR: [
            { name: { contains: needle, mode: "insensitive" as const } },
            { publicId: { contains: needle, mode: "insensitive" as const } },
          ],
        }
      : {};
    const [users, agents, admins] = await Promise.all([
      prisma.marketplaceUser.findMany({
        where: { role: { in: ["CUSTOMER", "SELLER"] }, ...searchFilter },
        orderBy: [{ name: "asc" }, { role: "asc" }, { publicId: "asc" }],
        take,
        select: { id: true, publicId: true, name: true, role: true },
      }),
      prisma.agent.findMany({
        where: searchFilter,
        orderBy: [{ name: "asc" }, { publicId: "asc" }],
        take,
        select: { id: true, publicId: true, name: true },
      }),
      prisma.adminUser.findMany({
        where: { id: { not: identity.id }, ...searchFilter },
        orderBy: [{ name: "asc" }, { publicId: "asc" }],
        take,
        select: { id: true, publicId: true, name: true },
      }),
    ]);
    users.forEach((user) => add({ ...user, role: user.role as "CUSTOMER" | "SELLER" }));
    agents.forEach((agent) => add({ ...agent, role: "AGENT" }));
    admins.forEach((admin) => add({ ...admin, role: "ADMIN" }));
  } else if (identity.role === "AGENT") {
    const [assignments, inquiries] = await Promise.all([
      prisma.sellerAgentAssignment.findMany({
        where: { agentId: identity.id, status: "ACTIVE" },
        select: {
          seller: {
            select: {
              id: true,
              publicId: true,
              name: true,
              isActive: true,
              sellerStatus: true,
            },
          },
        },
      }),
      prisma.customerInquiry.findMany({
        where: {
          customerId: { not: null },
          OR: [
            { assignedAgentId: identity.id },
            { listing: { is: { assignedAgentId: identity.id } } },
          ],
          customer: { is: { isActive: true, role: "CUSTOMER" } },
        },
        orderBy: { updatedAt: "desc" },
        take: 200,
        select: {
          customer: {
            select: { id: true, publicId: true, name: true, isActive: true },
          },
        },
      }),
    ]);
    assignments.forEach(({ seller }) => {
      if (seller.isActive && seller.sellerStatus === "APPROVED") {
        add({ id: seller.id, publicId: seller.publicId, name: seller.name, role: "SELLER" });
      }
    });
    inquiries.forEach(({ customer }) => {
      if (customer?.isActive) {
        add({
          id: customer.id,
          publicId: customer.publicId,
          name: customer.name,
          role: "CUSTOMER",
        });
      }
    });
  } else if (identity.role === "SELLER") {
    const [assignments, inquiries] = await Promise.all([
      prisma.sellerAgentAssignment.findMany({
        where: { sellerId: identity.id, status: "ACTIVE" },
        select: { agent: { select: { id: true, publicId: true, name: true, status: true } } },
      }),
      prisma.customerInquiry.findMany({
        where: {
          customerId: { not: null },
          listing: { is: { sellerId: identity.id } },
          customer: { is: { isActive: true, role: "CUSTOMER" } },
        },
        orderBy: { updatedAt: "desc" },
        take: 200,
        select: {
          customer: {
            select: { id: true, publicId: true, name: true, isActive: true },
          },
        },
      }),
    ]);
    assignments.forEach(({ agent }) => {
      if (agent.status === "APPROVED") {
        add({ id: agent.id, publicId: agent.publicId, name: agent.name, role: "AGENT" });
      }
    });
    inquiries.forEach(({ customer }) => {
      if (customer?.isActive) {
        add({
          id: customer.id,
          publicId: customer.publicId,
          name: customer.name,
          role: "CUSTOMER",
        });
      }
    });
  } else {
    const [inquiries, threads] = await Promise.all([
      prisma.customerInquiry.findMany({
        where: { customerId: identity.id },
        orderBy: { updatedAt: "desc" },
        take: 200,
        select: {
          listing: {
            select: {
              seller: {
                select: {
                  id: true,
                  publicId: true,
                  name: true,
                  isActive: true,
                  sellerStatus: true,
                },
              },
              assignedAgent: { select: { id: true, publicId: true, name: true, status: true } },
            },
          },
          assignedAgent: { select: { id: true, publicId: true, name: true, status: true } },
        },
      }),
      findMongoSupportThreads(
        { customerId: identity.id, channel: "CUSTOMER" },
        { limit: 100 },
      ),
    ]);
    const threadListingIds = Array.from(
      new Set(
        threads
          .map((thread) => thread.listingId)
          .filter((id): id is string => Boolean(id)),
      ),
    );
    const directAgentIds = Array.from(
      new Set(
        threads
          .map((thread) => thread.agentId)
          .filter((id): id is string => Boolean(id)),
      ),
    );
    const [threadListings, directAgents] = await Promise.all([
      threadListingIds.length
        ? prisma.listing.findMany({
            where: { id: { in: threadListingIds } },
            select: {
              id: true,
              seller: {
                select: {
                  id: true,
                  publicId: true,
                  name: true,
                  isActive: true,
                  sellerStatus: true,
                },
              },
              assignedAgent: {
                select: { id: true, publicId: true, name: true, status: true },
              },
            },
          })
        : [],
      directAgentIds.length
        ? prisma.agent.findMany({
            where: { id: { in: directAgentIds } },
            select: { id: true, publicId: true, name: true, status: true },
          })
        : [],
    ]);
    const threadListingsById = new Map(
      threadListings.map((listing) => [listing.id, listing]),
    );
    const directAgentsById = new Map(
      directAgents.map((agent) => [agent.id, agent]),
    );
    for (const inquiry of inquiries) {
      if (inquiry.listing?.seller?.isActive && inquiry.listing.seller.sellerStatus === "APPROVED") {
        add({ ...inquiry.listing.seller, role: "SELLER" });
      }
      if (inquiry.assignedAgent?.status === "APPROVED") add({ ...inquiry.assignedAgent, role: "AGENT" });
      if (inquiry.listing?.assignedAgent?.status === "APPROVED") add({ ...inquiry.listing.assignedAgent, role: "AGENT" });
    }
    for (const thread of threads) {
      const threadAgent = thread.agentId
        ? directAgentsById.get(thread.agentId)
        : null;
      const threadListing = thread.listingId
        ? threadListingsById.get(thread.listingId)
        : null;
      if (threadAgent?.status === "APPROVED") add({ ...threadAgent, role: "AGENT" });
      if (threadListing?.seller?.isActive && threadListing.seller.sellerStatus === "APPROVED") {
        add({ ...threadListing.seller, role: "SELLER" });
      }
      if (threadListing?.assignedAgent?.status === "APPROVED") {
        add({ ...threadListing.assignedAgent, role: "AGENT" });
      }
    }
  }

  const needle = query.trim().toLocaleLowerCase();
  const matchingContacts = [...contacts.values()]
    .filter(
      (contact) =>
        !needle ||
        `${contact.name} ${roleLabels[contact.role]} ${contact.publicId}`
          .toLocaleLowerCase()
          .includes(needle),
    )
    .sort(
      (first, second) =>
        first.name.localeCompare(second.name) ||
        first.role.localeCompare(second.role) ||
        first.publicId.localeCompare(second.publicId),
    );
  if (identity.role === "ADMIN") {
    const start = (page - 1) * 50;
    return {
      contacts: matchingContacts.slice(start, start + 50).map(toPublicContact),
      hasMore: matchingContacts.length > start + 50,
    };
  }
  return { contacts: matchingContacts.slice(0, 40).map(toPublicContact), hasMore: false };
}

function toPublicContact(contact: WhatsAppContactRecord): WhatsAppContact {
  return {
    publicId: contact.publicId,
    name: contact.name,
    role: contact.role,
  };
}

function peerFromDirectKey(thread: { directKey: string | null }, identity: WhatsAppIdentity) {
  const participants = parseWhatsAppDirectKey(thread.directKey);
  if (!participants.some((participant) => participant.id === identity.id && participant.role === identity.role)) {
    return null;
  }
  return participants.find((participant) => participant.id !== identity.id || participant.role !== identity.role) ?? null;
}

type WhatsAppThreadRecord = {
  id: string;
  publicId: string;
  channel: string;
  directKey: string | null;
  subject: string;
  status: string;
  updatedAt: Date;
  guestName: string | null;
  guestPhone: string | null;
  agentId: string | null;
  sellerId: string | null;
  customerId: string | null;
  assignedAdminId: string | null;
  listing: { assignedAgentId: string | null } | null;
  messages: { body: string }[];
  _count: { messages: number };
};

type WhatsAppThreadAccessRecord = Pick<
  WhatsAppThreadRecord,
  "id" | "channel" | "directKey" | "agentId" | "sellerId" | "customerId" | "assignedAdminId" | "listing"
>;

async function getThreadPeer(
  thread: WhatsAppThreadAccessRecord,
  identity: WhatsAppIdentity,
) {
  if (thread.channel === "DIRECT") return peerFromDirectKey(thread, identity);
  if (thread.channel === "GUEST") {
    return identity.role === "AGENT" && thread.agentId === identity.id
      ? { id: thread.id, role: "CUSTOMER" as const }
      : null;
  }
  if (thread.channel === "SELLER") {
    if (identity.role === "SELLER" && thread.sellerId === identity.id) {
      const agentId =
        thread.agentId ??
        (await getPrisma().sellerAgentAssignment.findFirst({
          where: { sellerId: identity.id, status: "ACTIVE" },
          orderBy: { assignedAt: "desc" },
          select: { agentId: true },
        }))?.agentId;
      if (!agentId || !(await hasActiveSellerAgent(identity.id, agentId))) return null;
      const agent = await getPrisma().agent.findFirst({
        where: { id: agentId, status: "APPROVED" },
        select: { id: true },
      });
      return agent ? { id: agentId, role: "AGENT" as const } : null;
    }
    if (identity.role === "AGENT" && thread.sellerId) {
      const activeAssignment = await getPrisma().sellerAgentAssignment.findFirst({
        where: { sellerId: thread.sellerId, agentId: identity.id, status: "ACTIVE" },
        select: { id: true },
      });
      const seller = await getPrisma().marketplaceUser.findFirst({
        where: {
          id: thread.sellerId,
          isActive: true,
          sellerStatus: "APPROVED",
        },
        select: { id: true },
      });
      if (activeAssignment && seller) {
        return { id: thread.sellerId, role: "SELLER" as const };
      }
    }
  }
  if (thread.channel === "CUSTOMER") {
    if (identity.role === "CUSTOMER" && thread.customerId === identity.id) {
      const prisma = getPrisma();
      const agentId =
        thread.listing?.assignedAgentId ??
        (
          await prisma.customerInquiry.findFirst({
            where: { customerId: identity.id, assignedAgentId: { not: null } },
            orderBy: { updatedAt: "desc" },
            select: { assignedAgentId: true },
          })
        )?.assignedAgentId;
      if (!agentId) return null;
      const agent = await prisma.agent.findFirst({
        where: { id: agentId, status: "APPROVED" },
        select: { id: true },
      });
      return agent ? { id: agentId, role: "AGENT" as const } : null;
    }
    if (identity.role === "AGENT" && thread.customerId) {
      const [inquiryAssignment, customer] = await Promise.all([
        getPrisma().customerInquiry.findFirst({
          where: { customerId: thread.customerId, assignedAgentId: identity.id },
          select: { id: true },
        }),
        getPrisma().marketplaceUser.findFirst({
          where: { id: thread.customerId, isActive: true, role: "CUSTOMER" },
          select: { id: true },
        }),
      ]);
      if (customer && (thread.listing?.assignedAgentId === identity.id || inquiryAssignment)) {
        return { id: thread.customerId, role: "CUSTOMER" as const };
      }
    }
  }
  if (thread.channel === "AGENT" && identity.role === "ADMIN" && thread.assignedAdminId === identity.id) {
    return thread.agentId ? { id: thread.agentId, role: "AGENT" as const } : null;
  }
  if (
    thread.channel === "AGENT" &&
    identity.role === "AGENT" &&
    thread.agentId === identity.id &&
    thread.assignedAdminId
  ) {
    return { id: thread.assignedAdminId, role: "ADMIN" as const };
  }
  return null;
}

async function loadContactDetails(
  participants: { id: string; role: WhatsAppRole }[],
) {
  const prisma = getPrisma();
  const idsByRole = new Map<WhatsAppRole, Set<string>>();
  for (const participant of participants) {
    const ids = idsByRole.get(participant.role) ?? new Set<string>();
    ids.add(participant.id);
    idsByRole.set(participant.role, ids);
  }
  const adminIds = [...(idsByRole.get("ADMIN") ?? [])];
  const agentIds = [...(idsByRole.get("AGENT") ?? [])];
  const userIds = [
    ...(idsByRole.get("SELLER") ?? []),
    ...(idsByRole.get("CUSTOMER") ?? []),
  ];
  const [admins, agents, users] = await Promise.all([
    adminIds.length
      ? prisma.adminUser.findMany({
          where: { id: { in: adminIds } },
          select: { id: true, publicId: true, name: true },
        })
      : Promise.resolve([]),
    agentIds.length
      ? prisma.agent.findMany({
          where: { id: { in: agentIds } },
          select: { id: true, publicId: true, name: true, status: true },
        })
      : Promise.resolve([]),
    userIds.length
      ? prisma.marketplaceUser.findMany({
          where: { id: { in: userIds } },
          select: {
            id: true,
            publicId: true,
            name: true,
            role: true,
            isActive: true,
            sellerStatus: true,
          },
        })
      : Promise.resolve([]),
  ]);
  return new Map<
    string,
    {
      name: string;
      publicId: string;
      status?: string;
      isActive?: boolean;
      sellerStatus?: string | null;
    }
  >([
    ...admins.map((contact) => [
      `ADMIN:${contact.id}`,
      { name: contact.name, publicId: contact.publicId },
    ] as const),
    ...agents.map((contact) => [
      `AGENT:${contact.id}`,
      { name: contact.name, publicId: contact.publicId, status: contact.status },
    ] as const),
    ...users.map((contact) => [
      `${contact.role}:${contact.id}`,
      {
        name: contact.name,
        publicId: contact.publicId,
        isActive: contact.isActive,
        sellerStatus: contact.sellerStatus,
      },
    ] as const),
  ]);
}

export async function listWhatsAppConversations(
  identity: WhatsAppIdentity,
): Promise<WhatsAppConversation[]> {
  const prisma = getPrisma();
  let filter: Filter<SupportThreadDocument & Document>;
  if (identity.role === "ADMIN") {
    filter = {
      $or: [
        { channel: "DIRECT", assignedAdminId: identity.id },
        { channel: "AGENT", assignedAdminId: identity.id },
      ],
    };
  } else if (identity.role === "SELLER") {
    filter = {
      $or: [
        { channel: "DIRECT", sellerId: identity.id },
        { channel: "SELLER", sellerId: identity.id },
      ],
    };
  } else if (identity.role === "CUSTOMER") {
    filter = {
      $or: [
        { channel: "DIRECT", customerId: identity.id },
        { channel: "CUSTOMER", customerId: identity.id },
      ],
    };
  } else {
    const [assignments, inquiries, assignedListings] = await Promise.all([
      prisma.sellerAgentAssignment.findMany({
        where: { agentId: identity.id, status: "ACTIVE" },
        select: { sellerId: true },
      }),
      prisma.customerInquiry.findMany({
        where: {
          customerId: { not: null },
          OR: [
            { assignedAgentId: identity.id },
            { listing: { is: { assignedAgentId: identity.id } } },
          ],
        },
        select: { customerId: true, listingId: true },
      }),
      prisma.listing.findMany({
        where: { assignedAgentId: identity.id },
        select: { id: true },
      }),
    ]);
    const sellerIds = [...new Set(assignments.map((entry) => entry.sellerId))];
    const customerIds = [...new Set(inquiries.flatMap((entry) => entry.customerId ? [entry.customerId] : []))];
    const listingIds = [...new Set([
      ...inquiries.flatMap((entry) => entry.listingId ? [entry.listingId] : []),
      ...assignedListings.map((listing) => listing.id),
    ])];
    filter = {
      $or: [
        { channel: "DIRECT", agentId: identity.id },
        { channel: "SELLER", $or: [{ agentId: identity.id }, { sellerId: { $in: sellerIds } }] },
        {
          channel: "CUSTOMER",
          $or: [
            { agentId: identity.id },
            { customerId: { $in: customerIds } },
            { listingId: { $in: listingIds } },
          ],
        },
        { channel: "GUEST", agentId: identity.id },
        { channel: "AGENT", agentId: identity.id, assignedAdminId: { $ne: null } },
      ],
    };
  }
  const threadDocs = await findMongoSupportThreads(filter, { limit: 100 });
  const listingIds = [...new Set(threadDocs.flatMap((thread) => thread.listingId ? [thread.listingId] : []))];
  const [listings, summaries] = await Promise.all([
    listingIds.length
      ? prisma.listing.findMany({
          where: { id: { in: listingIds } },
          select: { id: true, assignedAgentId: true },
        })
      : Promise.resolve([]),
    getMongoSupportThreadSummaries(threadDocs.map((thread) => thread.id)),
  ]);
  const listingAgentIds = new Map(listings.map((listing) => [listing.id, listing.assignedAgentId]));
  const rows: WhatsAppThreadRecord[] = threadDocs.map((thread) => {
    const summary = summaries.get(thread.id);
    return {
      ...thread,
      listing: thread.listingId
        ? { assignedAgentId: listingAgentIds.get(thread.listingId) ?? null }
        : null,
      messages: summary ? [{ body: summary.latestMessage }] : [],
      _count: { messages: summary?.messageCount ?? 0 },
    };
  });
  const customerThreads = rows.filter(
    (thread) => thread.channel === "CUSTOMER",
  );
  const sellerThreads = rows.filter((thread) => thread.channel === "SELLER");
  const [fallbackCustomerAgent, fallbackSellerAssignment] = await Promise.all([
    identity.role === "CUSTOMER" &&
    customerThreads.some(
      (thread) => !thread.agentId && !thread.listing?.assignedAgentId,
    )
      ? prisma.customerInquiry.findFirst({
          where: { customerId: identity.id, assignedAgentId: { not: null } },
          orderBy: { updatedAt: "desc" },
          select: { assignedAgentId: true },
        })
      : Promise.resolve(null),
    identity.role === "SELLER" &&
    sellerThreads.some((thread) => !thread.agentId)
      ? prisma.sellerAgentAssignment.findFirst({
          where: { sellerId: identity.id, status: "ACTIVE" },
          orderBy: { assignedAt: "desc" },
          select: { agentId: true },
        })
      : Promise.resolve(null),
  ]);
  const candidateSellerAgentIds = [
    ...new Set(
      sellerThreads
        .map((thread) =>
          identity.role === "SELLER"
            ? thread.agentId ?? fallbackSellerAssignment?.agentId
            : null,
        )
        .filter((id): id is string => Boolean(id)),
    ),
  ];
  const sellerIds = [
    ...new Set(
      sellerThreads
        .map((thread) => thread.sellerId)
        .filter((id): id is string => Boolean(id)),
    ),
  ];
  const customerIds = [
    ...new Set(
      customerThreads
        .map((thread) => thread.customerId)
        .filter((id): id is string => Boolean(id)),
    ),
  ];
  const [
    sellerAgentAssignments,
    agentSellerAssignments,
    agentCustomerInquiries,
  ] = await Promise.all([
    identity.role === "SELLER" && candidateSellerAgentIds.length
      ? prisma.sellerAgentAssignment.findMany({
          where: {
            sellerId: identity.id,
            status: "ACTIVE",
            agentId: { in: candidateSellerAgentIds },
          },
          select: { agentId: true },
        })
      : Promise.resolve([]),
    identity.role === "AGENT" && sellerIds.length
      ? prisma.sellerAgentAssignment.findMany({
          where: {
            agentId: identity.id,
            status: "ACTIVE",
            sellerId: { in: sellerIds },
          },
          select: { sellerId: true },
        })
      : Promise.resolve([]),
    identity.role === "AGENT" && customerIds.length
      ? prisma.customerInquiry.findMany({
          where: {
            assignedAgentId: identity.id,
            customerId: { in: customerIds },
          },
          select: { customerId: true },
        })
      : Promise.resolve([]),
  ]);
  const assignedAgentIds = new Set(
    sellerAgentAssignments.map((assignment) => assignment.agentId),
  );
  const assignedSellerIds = new Set(
    agentSellerAssignments.map((assignment) => assignment.sellerId),
  );
  const assignedCustomerIds = new Set(
    agentCustomerInquiries.flatMap((inquiry) =>
      inquiry.customerId ? [inquiry.customerId] : [],
    ),
  );
  const peerRecords: {
    thread: WhatsAppThreadRecord;
    peer: { id: string; role: WhatsAppRole };
  }[] = [];
  for (const thread of rows) {
    let peer: { id: string; role: WhatsAppRole } | null = null;
    if (thread.channel === "DIRECT") {
      peer = peerFromDirectKey(thread, identity);
    } else if (
      thread.channel === "GUEST" &&
      identity.role === "AGENT" &&
      thread.agentId === identity.id
    ) {
      peer = { id: thread.id, role: "CUSTOMER" };
    } else if (thread.channel === "SELLER") {
      if (identity.role === "SELLER" && thread.sellerId === identity.id) {
        const agentId =
          thread.agentId ?? fallbackSellerAssignment?.agentId ?? null;
        if (agentId && assignedAgentIds.has(agentId)) {
          peer = { id: agentId, role: "AGENT" };
        }
      } else if (
        identity.role === "AGENT" &&
        thread.sellerId &&
        assignedSellerIds.has(thread.sellerId)
      ) {
        peer = { id: thread.sellerId, role: "SELLER" };
      }
    } else if (thread.channel === "CUSTOMER") {
      if (identity.role === "CUSTOMER" && thread.customerId === identity.id) {
        const agentId =
          thread.agentId ??
          thread.listing?.assignedAgentId ??
          fallbackCustomerAgent?.assignedAgentId;
        if (agentId) peer = { id: agentId, role: "AGENT" };
      } else if (
        identity.role === "AGENT" &&
        thread.customerId &&
        (thread.listing?.assignedAgentId === identity.id ||
          assignedCustomerIds.has(thread.customerId))
      ) {
        peer = { id: thread.customerId, role: "CUSTOMER" };
      }
    } else if (
      thread.channel === "AGENT" &&
      identity.role === "ADMIN" &&
      thread.assignedAdminId === identity.id &&
      thread.agentId
    ) {
      peer = { id: thread.agentId, role: "AGENT" };
    } else if (
      thread.channel === "AGENT" &&
      identity.role === "AGENT" &&
      thread.agentId === identity.id &&
      thread.assignedAdminId
    ) {
      peer = { id: thread.assignedAdminId, role: "ADMIN" };
    }

    if (peer) peerRecords.push({ thread, peer });
  }
  const details = await loadContactDetails(peerRecords.map(({ peer }) => peer));
  return peerRecords.flatMap(({ thread, peer }) => {
    if (thread.channel === "GUEST" && identity.role === "AGENT") {
      return {
        id: thread.id,
        channel: thread.channel,
        subject: thread.subject,
        status: thread.status,
        updatedAt: thread.updatedAt.toISOString(),
        peerRole: "CUSTOMER" as const,
        peerName: thread.guestPhone
          ? `Guest · ${thread.guestPhone}`
          : thread.guestName ?? "Website visitor",
        peerPublicId: "",
        preview: thread.messages[0]?.body ?? thread.subject,
        messageCount: thread._count.messages,
        agentConnected: true,
      };
    }
    const contact = details.get(`${peer.role}:${peer.id}`);
    if (
      identity.role === "SELLER" &&
      thread.channel === "SELLER" &&
      (contact?.status !== "APPROVED" ||
        !assignedAgentIds.has(peer.id))
    ) {
      return [];
    }
    if (
      identity.role === "CUSTOMER" &&
      thread.channel === "CUSTOMER" &&
      contact?.status !== "APPROVED"
    ) {
      return [];
    }
    if (
      identity.role === "AGENT" &&
      thread.channel === "SELLER" &&
      (!assignedSellerIds.has(peer.id) ||
        !contact?.isActive ||
        contact.sellerStatus !== "APPROVED")
    ) {
      return [];
    }
    if (
      identity.role === "AGENT" &&
      thread.channel === "CUSTOMER" &&
      !contact?.isActive
    ) {
      return [];
    }
    return {
      id: thread.id,
      channel: thread.channel,
      subject: thread.subject,
      status: thread.status,
      updatedAt: thread.updatedAt.toISOString(),
      peerRole: peer.role,
      peerName: contact?.name ?? roleLabels[peer.role],
      peerPublicId: contact?.publicId ?? "",
      preview: thread.messages[0]?.body ?? "",
      messageCount: thread._count.messages,
      agentConnected: true,
    };
  });
}

export async function findWhatsAppThread(
  threadId: string,
  identity: WhatsAppIdentity,
) {
  const document = await findMongoSupportThread(threadId);
  if (!document) return null;
  const listing = document.listingId
    ? await getPrisma().listing.findUnique({
        where: { id: document.listingId },
        select: { assignedAgentId: true },
      })
    : null;
  const thread = { ...document, listing };
  const peer = await getThreadPeer(thread, identity);
  if (!peer) return null;
  return { ...thread, peer };
}

export function getWhatsAppAuthorFields(identity: WhatsAppIdentity) {
  if (identity.role === "ADMIN") {
    return { authorType: "ADMIN" as const, adminId: identity.id };
  }
  if (identity.role === "AGENT") {
    return { authorType: "AGENT" as const, agentId: identity.id };
  }
  if (identity.role === "SELLER") {
    return { authorType: "SELLER" as const, marketplaceUserId: identity.id };
  }
  return { authorType: "CUSTOMER" as const, marketplaceUserId: identity.id };
}

export function getWhatsAppParticipantKeys(
  identity: WhatsAppIdentity,
  peer: { id: string; role: WhatsAppRole },
) {
  return {
    ownKey: `${identity.role.toLowerCase()}:${identity.id}`,
    peerKey: `${peer.role.toLowerCase()}:${peer.id}`,
  };
}

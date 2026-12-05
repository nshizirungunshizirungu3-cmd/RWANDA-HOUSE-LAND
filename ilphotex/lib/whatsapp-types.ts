export type WhatsAppRole = "ADMIN" | "AGENT" | "SELLER" | "CUSTOMER";

export type WhatsAppIdentity = {
  id: string;
  name: string;
  role: WhatsAppRole;
  canViewAllContacts?: boolean;
};

export type WhatsAppContact = {
  publicId: string;
  name: string;
  role: WhatsAppRole;
};

export type WhatsAppConversation = {
  id: string;
  channel: string;
  subject: string;
  status: string;
  updatedAt: string;
  peerRole: WhatsAppRole;
  peerName: string;
  peerPublicId: string;
  preview: string;
  messageCount: number;
  agentConnected: boolean;
};

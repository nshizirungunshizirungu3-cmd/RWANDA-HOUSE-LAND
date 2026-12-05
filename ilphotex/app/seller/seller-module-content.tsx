import { cookies } from "next/headers";
import Image from "next/image";
import Link from "next/link";
import AdminStatCard from "@/app/admin/admin-stat-card";
import {
  AdminBarChart,
  AdminDonutChart,
  AdminGroupedBarChart,
} from "@/app/admin/admin-charts";
import KycUploadForm from "@/app/account/kyc-upload-form";
import { MARKETPLACE_SESSION_COOKIE } from "@/lib/account-auth";
import { hashSessionToken } from "@/lib/admin-auth";
import { decryptPaymentReceivingAccounts, getPaymentAccountEncryptionKey } from "@/lib/payment-settings";
import { getPrisma } from "@/lib/prisma";
import {
  countMongoSupportMessages,
  countMongoSupportMessagesByAuthor,
  countMongoSupportThreads,
  countMongoSupportThreadsByStatus,
  findMongoSupportMessages,
  findMongoSupportThreads,
  getMongoSupportThreadSummaries,
  listMongoSupportMessageThreadIds,
  listMongoSupportThreadIds,
} from "@/lib/mongo-support";
import safeImageUrl from "@/lib/safe-image-url";
import type { AwaitedSellerAccount } from "./seller-types";
import {
  SellerListingPaymentForm,
  SellerNotificationPreferencesForm,
  SellerPasswordForm,
  SellerProfileForm,
  SellerProfilePhotoUpload,
  SellerSessionList,
} from "./seller-forms";
import {
  SellerDataTable,
  SellerPagination,
  SellerSearchForm,
  SellerSectionHeading,
} from "./seller-ui";
import { StartAgentConversationForm } from "./support-chat";
import AgentMessageCenter, {
  type AgentMessageConversation,
} from "./agent-message-center";
import SellerAgentAssignmentRequests from "./agent-assignment-requests";
import SupportWhatsAppChooser from "@/app/support-whatsapp-chooser";
import { getSupportContactOptionsForRole } from "@/lib/support-contact-options";

type Props = {
  seller: AwaitedSellerAccount;
  module: "agent" | "messages" | "balance" | "support" | "notifications" | "profile" | "settings";
  section: string;
  query: string;
  page: number;
  connectAgentRequested?: boolean;
};

const colors = { blue: "#1768ac", green: "#16a36a", yellow: "#e5a900", red: "#dc4b4b", violet: "#7c5ce7", slate: "#94a3b8" };
const notificationPreferenceKeys = ["productUpdates", "paymentUpdates", "inquiryUpdates", "agentUpdates", "supportReplies"] as const;
type NotificationPreferenceKey = (typeof notificationPreferenceKeys)[number];

function readNotificationPreferences(value: unknown): Partial<Record<NotificationPreferenceKey, boolean>> {
  const preferences: Partial<Record<NotificationPreferenceKey, boolean>> = {};
  if (typeof value !== "object" || value === null || Array.isArray(value)) return preferences;
  for (const key of notificationPreferenceKeys) {
    const preference = (value as Record<string, unknown>)[key];
    if (typeof preference === "boolean") preferences[key] = preference;
  }
  return preferences;
}

function dateLabel(date: Date) {
  return new Intl.DateTimeFormat("en-RW", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Kigali" }).format(date);
}

function statusLabel(status: string) {
  return status.toLowerCase().replaceAll("_", " ").replace(/\b[a-z]/g, (letter) => letter.toUpperCase());
}

function sixMonths() {
  const now = new Date();
  return Array.from({ length: 6 }, (_, index) => {
    const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5 + index, 1));
    return {
      start,
      end: new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1)),
      label: new Intl.DateTimeFormat("en-RW", { month: "short", timeZone: "Africa/Kigali" }).format(start),
    };
  });
}

function number(value: number | { toNumber(): number } | null) {
  return Number(value ?? 0).toLocaleString("en-RW");
}

function titleFor(module: Props["module"], section: string) {
  const labels: Record<Props["module"], Record<string, string>> = {
    agent: { overview: "My Agent Overview", assigned: "Assigned Agent", "assignment-requests": "Agent Assignment Requests", information: "Agent Information", "message-overview": "Agent Message Overview", messages: "Agent Messages", activity: "Agent Activity" },
    messages: { overview: "Messages Overview", inquiries: "Customer Inquiries", agent: "Agent Messages", ils: "ILS Messages", history: "Conversation History" },
    balance: { overview: "Balance Overview", fees: "Listing Fee Payments", history: "Payment History", earnings: "Sales & Rentals" },
    support: { overview: "Support Overview", create: "Create Support Request", tickets: "My Support Tickets", open: "Open Requests", resolved: "Resolved Requests", history: "Support History" },
    notifications: { overview: "Notification Overview", all: "All Notifications", products: "Product Updates", approval: "Product Approval", rejection: "Product Rejection", payments: "Payment Updates", inquiries: "Customer Inquiries", agent: "Agent Updates", support: "Support Replies", account: "Account Updates" },
    profile: { overview: "Profile Overview", personal: "Personal Information", kyc: "KYC Information", location: "Address & Location", photo: "Profile Photo", registration: "Registration Details", status: "Account Status" },
    settings: { account: "Account Settings", security: "Password & Security", sessions: "Login Sessions", preferences: "Notification Preferences", privacy: "Privacy Settings" },
  };
  return labels[module][section] ?? labels[module][Object.keys(labels[module])[0]];
}

function SectionPanel({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <section className={`rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 ${className}`}>{children}</section>;
}

function EmptyText({ children }: { children: React.ReactNode }) {
  return <p className="rounded-xl border border-dashed border-slate-300 bg-white px-5 py-9 text-center text-sm text-slate-500">{children}</p>;
}

function AgentConnectionPrompt() {
  const connectHref = "/seller/support?section=create&connectAgent=1";
  return (
    <SectionPanel className="overflow-hidden p-0">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-[#f0f2f5] px-4 py-3 sm:px-5">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex size-11 shrink-0 items-center justify-center rounded-full bg-[#128c7e] text-sm font-bold text-white">AG</div>
          <div className="min-w-0">
            <h3 className="truncate text-sm font-bold text-slate-900">Agent Messages</h3>
            <p className="mt-0.5 flex items-center gap-2 text-xs text-slate-500">
              <span className="size-2 rounded-full bg-amber-500" />
              No Agent assigned
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1">
          <Link aria-label="Connect with an Agent before making a voice call" className="flex size-10 items-center justify-center rounded-full text-slate-700 hover:bg-slate-200" href={connectHref} title="Voice call · Agent assignment required">
            <svg aria-hidden="true" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24"><path d="M5 4h3l2 5-2 1.5a15 15 0 0 0 5.5 5.5L15 14l5 2v3c0 1.1-.9 2-2 2C10 21 3 14 3 6c0-1.1.9-2 2-2Z" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </Link>
          <Link aria-label="Connect with an Agent before making a video call" className="flex size-10 items-center justify-center rounded-full text-slate-700 hover:bg-slate-200" href={connectHref} title="Video call · Agent assignment required">
            <svg aria-hidden="true" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24"><rect height="13" rx="2" width="13" x="3" y="5.5" /><path d="m16 10 5-3v10l-5-3" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </Link>
        </div>
      </header>
      <div
        className="flex min-h-[min(55vh,440px)] flex-col gap-5 overflow-y-auto px-4 py-6 sm:px-8"
        style={{
          backgroundImage: "radial-gradient(ellipse at 8% 8%, rgba(57,92,55,.36), transparent 26%), radial-gradient(ellipse at 90% 15%, rgba(64,101,57,.34), transparent 28%), radial-gradient(ellipse at 85% 92%, rgba(92,119,67,.28), transparent 25%), linear-gradient(165deg, #c8dce3 0%, #e8ece8 53%, #c3cfb1 100%)",
        }}
      >
        <div className="flex justify-center">
          <span className="rounded-lg bg-white/90 px-3 py-1 text-[11px] font-semibold text-slate-600 shadow-sm">TODAY</span>
        </div>
        <div className="flex justify-center">
          <p className="max-w-md rounded-lg bg-amber-100/95 px-3 py-2 text-center text-xs leading-5 text-amber-900 shadow-sm">
            Direct messages and calls become available after ILS connects an Agent to your account.
          </p>
        </div>
        <div className="flex justify-start">
          <div className="max-w-[85%] rounded-2xl rounded-bl-md bg-white px-4 py-3 shadow-sm sm:max-w-[70%]">
            <p className="text-xs font-bold text-[#1768ac]">Agent Messages</p>
            <p className="mt-1 text-sm leading-5 text-slate-700">No Agent is assigned yet. Request a connection to start messaging here.</p>
            <Link className="mt-2 inline-flex text-xs font-bold text-[#128c7e] hover:underline" href={connectHref}>
              Request an Agent →
            </Link>
          </div>
        </div>
        <div className="flex justify-end">
          <Link className="max-w-[85%] rounded-2xl rounded-br-md bg-[#d9fdd3] px-4 py-3 text-sm font-medium text-slate-800 shadow-sm hover:bg-[#c8f2c1] sm:max-w-[70%]" href={connectHref}>
            Ask ILS to connect me with an Agent
            <span className="ml-2 whitespace-nowrap text-[11px] text-slate-500">Request access</span>
          </Link>
        </div>
      </div>
      <footer className="flex flex-wrap items-center gap-2 border-t border-slate-200 bg-[#f0f2f5] p-3 sm:px-4">
        <Link aria-label="Request an Agent to unlock message attachments" className="flex size-10 shrink-0 items-center justify-center rounded-full text-slate-600 hover:bg-slate-200" href={connectHref} title="Attachments · Agent assignment required">
          <svg aria-hidden="true" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24"><path d="m9 12.5 5.7-5.7a3 3 0 0 1 4.2 4.2l-8.5 8.5a5 5 0 0 1-7.1-7.1l8.5-8.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </Link>
        <Link aria-label="Request an Agent to unlock chat" className="flex min-h-11 flex-1 items-center rounded-full border border-slate-200 bg-white px-4 text-sm text-slate-500 hover:border-[#128c7e] hover:text-[#128c7e]" href={connectHref}>
          Connect with an Agent to send a message…
        </Link>
        <Link aria-label="Request an Agent to unlock voice notes" className="flex size-10 shrink-0 items-center justify-center rounded-full text-slate-600 hover:bg-slate-200" href={connectHref} title="Voice note · Agent assignment required">
          <svg aria-hidden="true" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24"><rect height="12" rx="6" width="6" x="9" y="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3m-4 0h8" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </Link>
      </footer>
    </SectionPanel>
  );
}

async function AgentModule({ seller, section, query, page }: Props) {
  if (section === "assignment-requests") {
    return (
      <div className="space-y-5">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Agent Assignment Requests</h2>
        </div>
        <SellerAgentAssignmentRequests />
      </div>
    );
  }
  const prisma = getPrisma();
  const assignmentWhere = {
    sellerId: seller.id,
    ...(query ? { agent: { is: { name: { contains: query, mode: "insensitive" as const } } } } : {}),
  };
  const [assignments, assignmentTotal, active, eventListings, assignmentGroups] = await Promise.all([
    prisma.sellerAgentAssignment.findMany({
      where: assignmentWhere,
      orderBy: { assignedAt: "desc" },
      skip: (page - 1) * 10,
      take: 11,
      select: {
        id: true,
        status: true,
        assignedAt: true,
        endedAt: true,
        agent: { select: { id: true, name: true, email: true, phone: true, country: true, province: true, district: true, sector: true, profilePhotoUrl: true } },
      },
    }),
    prisma.sellerAgentAssignment.count({ where: assignmentWhere }),
    prisma.sellerAgentAssignment.findFirst({
      where: { sellerId: seller.id, status: "ACTIVE" },
      orderBy: { assignedAt: "desc" },
      select: {
        id: true,
        status: true,
        assignedAt: true,
        endedAt: true,
        agent: { select: { id: true, name: true, email: true, phone: true, country: true, province: true, district: true, sector: true, profilePhotoUrl: true } },
      },
    }),
    prisma.listingStatusHistory.findMany({
      where: { listing: { is: { sellerId: seller.id } } },
      orderBy: { createdAt: "desc" },
      take: 10,
      select: { id: true, toStatus: true, reason: true, createdAt: true, listing: { select: { publicId: true, title: true } } },
    }),
    prisma.sellerAgentAssignment.groupBy({
      by: ["status"],
      where: { sellerId: seller.id },
      _count: { _all: true },
    }),
  ]);
  const visibleAssignments = assignments.slice(0, 10);
  const conversationWhere = {
    sellerId: seller.id,
    channel: "SELLER",
    agentId: { $ne: null },
  };
  const assignmentCount = assignmentGroups.reduce((sum, item) => sum + item._count._all, 0);
  const activeAssignmentCount = assignmentGroups.find((item) => item.status === "ACTIVE")?._count._all ?? 0;
  const endedAssignmentCount = assignmentGroups.find((item) => item.status === "ENDED")?._count._all ?? 0;

  if (section === "overview") {
    const months = sixMonths();
    const conversationThreadIds = await listMongoSupportThreadIds(conversationWhere);
    const [
      conversationGroups,
      conversationCount,
      listingGroups,
      inquiryGroups,
      agentMessageCount,
      monthlyActivity,
    ] = await Promise.all([
      countMongoSupportThreadsByStatus(conversationWhere),
      countMongoSupportThreads(conversationWhere),
      active
        ? prisma.listing.groupBy({
            by: ["status"],
            where: { sellerId: seller.id, assignedAgentId: active.agent.id },
            _count: { _all: true },
          })
        : Promise.resolve([]),
      active
        ? prisma.customerInquiry.groupBy({
            by: ["status"],
            where: {
              assignedAgentId: active.agent.id,
              listing: { is: { sellerId: seller.id } },
            },
            _count: { _all: true },
          })
        : Promise.resolve([]),
      countMongoSupportMessages({
        threadId: { $in: conversationThreadIds },
        authorType: "AGENT",
      }),
      Promise.all(months.map(async ({ start, end, label }) => {
        const [conversations, replies] = await Promise.all([
          countMongoSupportThreads({
            ...conversationWhere,
            createdAt: { $gte: start, $lt: end },
          }),
          countMongoSupportMessages({
            threadId: { $in: conversationThreadIds },
            authorType: "AGENT",
            createdAt: { $gte: start, $lt: end },
          }),
        ]);
        return { label, values: [conversations, replies] };
      })),
    ]);
    const conversationStatusCount = (status: string) =>
      conversationGroups.get(status) ?? 0;
    const inquiryStatusCount = (status: string) =>
      inquiryGroups.find((item) => item.status === status)?._count._all ?? 0;
    const productCount = listingGroups.reduce((sum, item) => sum + item._count._all, 0);
    const inquiryCount = inquiryGroups.reduce((sum, item) => sum + item._count._all, 0);
    return (
      <div className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <AdminStatCard icon="agent" label="Assigned Agent" tone={active ? "green" : "yellow"} value={active ? active.agent.name : "Not assigned"} />
          <AdminStatCard icon="agent" label="Agent assignments" tone="blue" value={assignmentCount} />
          <AdminStatCard icon="home" label="Products managed by Agent" tone="blue" value={productCount} />
          <AdminStatCard icon="users" label="Inquiries handled by Agent" tone="violet" value={inquiryCount} />
          <AdminStatCard icon="agent" label="Agent conversations" tone="green" value={conversationCount} />
          <AdminStatCard icon="check" label="Agent replies" tone="yellow" value={agentMessageCount} />
        </div>
        {active ? (
          <SectionPanel>
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">Your assigned Agent · since {dateLabel(active.assignedAt)}</p>
                <h3 className="mt-1 text-lg font-bold text-slate-900">{active.agent.name}</h3>
                <p className="mt-1 text-sm text-slate-600">{active.agent.email ?? active.agent.phone ?? "Contact details unavailable"}</p>
              </div>
              <Link className="inline-flex min-h-10 items-center rounded-lg bg-[#073b70] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0b4d8c]" href="/seller/agent?section=messages">Open Agent Messages</Link>
            </div>
          </SectionPanel>
        ) : (
          <SectionPanel>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-slate-600">ILS has not assigned an Agent to your account yet.</p>
              <Link className="text-sm font-semibold text-[#1768ac] hover:underline" href="/seller/support?section=create">Contact ILS Support</Link>
            </div>
          </SectionPanel>
        )}
        <div className="grid gap-5 xl:grid-cols-2">
          <SectionPanel>
            <h3 className="mb-5 text-base font-bold text-slate-900">Agent assignment status</h3>
            <AdminDonutChart centerLabel="assignments" slices={[
              { label: "Active", count: activeAssignmentCount, color: colors.green },
              { label: "Previous", count: endedAssignmentCount, color: colors.slate },
            ]} />
          </SectionPanel>
          <SectionPanel>
            <h3 className="mb-5 text-base font-bold text-slate-900">Products managed by your Agent</h3>
            <AdminDonutChart centerLabel="products" slices={[
              { label: "Approved", count: listingGroups.find((item) => item.status === "APPROVED")?._count._all ?? 0, color: colors.green },
              { label: "Pending", count: listingGroups.find((item) => item.status === "PENDING")?._count._all ?? 0, color: colors.yellow },
              { label: "Rejected", count: listingGroups.find((item) => item.status === "REJECTED")?._count._all ?? 0, color: colors.red },
              { label: "Sold / rented", count: (listingGroups.find((item) => item.status === "SOLD")?._count._all ?? 0) + (listingGroups.find((item) => item.status === "RENTED")?._count._all ?? 0), color: colors.blue },
            ]} />
          </SectionPanel>
          <SectionPanel>
            <h3 className="mb-5 text-base font-bold text-slate-900">Customer inquiries handled by Agent</h3>
            <AdminDonutChart centerLabel="inquiries" slices={[
              { label: "Open", count: inquiryStatusCount("OPEN"), color: colors.yellow },
              { label: "Assigned", count: inquiryStatusCount("ASSIGNED"), color: colors.blue },
              { label: "Closed", count: inquiryStatusCount("CLOSED"), color: colors.green },
            ]} />
          </SectionPanel>
          <SectionPanel>
            <h3 className="mb-5 text-base font-bold text-slate-900">Agent conversations by status</h3>
            <AdminDonutChart centerLabel="conversations" slices={[
              { label: "Open", count: conversationStatusCount("OPEN"), color: colors.yellow },
              { label: "In progress", count: conversationStatusCount("IN_PROGRESS"), color: colors.blue },
              { label: "Resolved", count: conversationStatusCount("RESOLVED"), color: colors.green },
            ]} />
          </SectionPanel>
          <SectionPanel>
            <h3 className="mb-2 text-base font-bold text-slate-900">Monthly Agent activity</h3>
            <p className="mb-4 text-xs text-slate-500">New conversations and Agent replies over the last six months.</p>
            <AdminGroupedBarChart
              items={monthlyActivity}
              series={[
                { label: "New conversations", color: colors.blue },
                { label: "Agent replies", color: colors.green },
              ]}
            />
          </SectionPanel>
        </div>
      </div>
    );
  }

  if (section === "message-overview") {
    const where = {
      ...conversationWhere,
      ...(query
        ? {
            subject: {
              $regex: query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
              $options: "i",
            },
          }
        : {}),
    };
    const months = sixMonths();
    const conversationThreadIds = await listMongoSupportThreadIds(conversationWhere);
    const [threadDocuments, total, conversationGroups, conversationCount, monthlyConversations, agentMessageCount] = await Promise.all([
      findMongoSupportThreads(where, {
        skip: (page - 1) * 10,
        limit: 11,
      }),
      countMongoSupportThreads(where),
      countMongoSupportThreadsByStatus(conversationWhere),
      countMongoSupportThreads(conversationWhere),
      Promise.all(months.map(async ({ start, end, label }) => ({
        label,
        value: await countMongoSupportThreads({
          ...conversationWhere,
          createdAt: { $gte: start, $lt: end },
        }),
        color: colors.blue,
      }))),
      countMongoSupportMessages({
        threadId: { $in: conversationThreadIds },
        authorType: "AGENT",
      }),
    ]);
    const threadSummaries = await getMongoSupportThreadSummaries(
      threadDocuments.map((thread) => thread.id),
    );
    const threads = threadDocuments.map((thread) => ({
      ...thread,
      _count: { messages: threadSummaries.get(thread.id)?.messageCount ?? 0 },
    }));
    const conversationStatusCount = (status: string) =>
      conversationGroups.get(status) ?? 0;
    return (
      <div className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <AdminStatCard icon="agent" label="Agent conversations" tone="blue" value={conversationCount} />
          <AdminStatCard icon="clock" label="Open" tone="yellow" value={conversationStatusCount("OPEN")} />
          <AdminStatCard icon="agent" label="In progress" tone="blue" value={conversationStatusCount("IN_PROGRESS")} />
          <AdminStatCard icon="check" label="Resolved" tone="green" value={conversationStatusCount("RESOLVED")} />
        </div>
        <div className="grid gap-5 xl:grid-cols-2">
          <SectionPanel>
            <h3 className="mb-5 text-base font-bold text-slate-900">Conversation status</h3>
            <AdminDonutChart centerLabel="conversations" slices={[
              { label: "Open", count: conversationStatusCount("OPEN"), color: colors.yellow },
              { label: "In progress", count: conversationStatusCount("IN_PROGRESS"), color: colors.blue },
              { label: "Resolved", count: conversationStatusCount("RESOLVED"), color: colors.green },
            ]} />
          </SectionPanel>
          <SectionPanel>
            <h3 className="mb-2 text-base font-bold text-slate-900">Conversations by month</h3>
            <p className="mb-4 text-xs text-slate-500">{agentMessageCount.toLocaleString()} messages from your assigned Agent.</p>
            <AdminBarChart items={monthlyConversations} />
          </SectionPanel>
        </div>
        <SellerSearchForm query={query} section={section} />
        {threads.length ? <SellerDataTable columns={["Status", "Messages", "Last updated"]} rows={threads.slice(0, 10).map((item) => ({ key: item.id, recordId: item.publicId, name: item.subject, href: `/seller/records/support/${encodeURIComponent(item.publicId)}?from=agent`, values: [item.status.replaceAll("_", " "), String(item._count.messages), dateLabel(item.updatedAt)] }))} /> : <EmptyText>No Agent conversations yet.</EmptyText>}
        <SellerPagination hasNext={page * 10 < total} page={page} query={query} section={section} />
      </div>
    );
  }
  if (section === "messages") {
    const where = {
      ...conversationWhere,
      ...(query
        ? {
            subject: {
              $regex: query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
              $options: "i",
            },
          }
        : {}),
    };
    const [threadDocuments, total] = await Promise.all([
      findMongoSupportThreads(where, { skip: (page - 1) * 10, limit: 11 }),
      countMongoSupportThreads(where),
    ]);
    const [threadSummaries, messageAgents] = await Promise.all([
      getMongoSupportThreadSummaries(
        threadDocuments.map((thread) => thread.id),
      ),
      prisma.agent.findMany({
        where: {
          id: {
            in: threadDocuments
              .map((thread) => thread.agentId)
              .filter((id): id is string => Boolean(id)),
          },
        },
        select: { id: true, name: true },
      }),
    ]);
    const agentsById = new Map(messageAgents.map((agent) => [agent.id, agent]));
    const threads = threadDocuments.map((thread) => {
      const summary = threadSummaries.get(thread.id);
      return {
        ...thread,
        agent: thread.agentId ? agentsById.get(thread.agentId) ?? null : null,
        messages: summary ? [{ body: summary.latestMessage }] : [],
        _count: { messages: summary?.messageCount ?? 0 },
      };
    });
    const conversations: AgentMessageConversation[] = threads.slice(0, 10).map((item) => ({
      id: item.id,
      subject: item.subject,
      status: item.status,
      updatedAt: item.updatedAt.toISOString(),
      peerName: item.agent?.name ?? active?.agent.name ?? "Assigned Agent",
      preview: item.messages[0]?.body ?? "",
      messageCount: item._count.messages,
      agentConnected: active?.agent.id === item.agentId,
    }));
    return (
      <div className="space-y-5">
        <SellerSearchForm placeholder="Search conversation subject" query={query} section={section} />
        {conversations.length ? (
          <AgentMessageCenter
            agentConnected={Boolean(active)}
            conversations={conversations}
            participant="seller"
            participantId={seller.id}
          />
        ) : active ? (
          <StartAgentConversationForm agentName={active.agent.name} />
        ) : (
          <AgentConnectionPrompt />
        )}
        <SellerPagination hasNext={page * 10 < total} page={page} query={query} section={section} />
      </div>
    );
  }
  if (section === "activity") {
    const conversationThreadIds = await listMongoSupportThreadIds(
      conversationWhere,
    );
    const [agentMessages, agentMessageCount, reviewCount, monthlyActivity] = await Promise.all([
      findMongoSupportMessages({
        threadId: { $in: conversationThreadIds },
        authorType: "AGENT",
      }, 10),
      countMongoSupportMessages({
        threadId: { $in: conversationThreadIds },
        authorType: "AGENT",
      }),
      prisma.listingStatusHistory.count({
        where: { listing: { is: { sellerId: seller.id } } },
      }),
      Promise.all(sixMonths().map(async ({ start, end, label }) => {
        const [messages, reviews] = await Promise.all([
          countMongoSupportMessages({
            threadId: { $in: conversationThreadIds },
            authorType: "AGENT",
            createdAt: { $gte: start, $lt: end },
          }),
          prisma.listingStatusHistory.count({
            where: {
              listing: { is: { sellerId: seller.id } },
              createdAt: { gte: start, lt: end },
            },
          }),
        ]);
        return { label, values: [messages, reviews] };
      })),
    ]);
    const messageThreads = await findMongoSupportThreads(
      { id: { $in: agentMessages.map((message) => message.threadId) } },
      { limit: 10 },
    );
    const messageThreadsById = new Map(
      messageThreads.map((thread) => [thread.id, thread]),
    );
    const rows = [
      ...eventListings.map((item) => ({
        key: `review-${item.id}`,
        recordId: item.listing.publicId,
        name: item.listing.title,
        href: `/seller/records/listing/${encodeURIComponent(item.listing.publicId)}`,
        date: item.createdAt,
        values: [`ILS review · ${item.toStatus.replaceAll("_", " ")}`, item.reason ?? "No review note", dateLabel(item.createdAt)],
      })),
      ...agentMessages.map((item) => ({
        key: `message-${item.id}`,
        recordId: messageThreadsById.get(item.threadId)?.publicId ?? item.threadId,
        name: messageThreadsById.get(item.threadId)?.subject ?? "Agent conversation",
        href: `/seller/records/support/${encodeURIComponent(messageThreadsById.get(item.threadId)?.publicId ?? item.threadId)}?from=agent`,
        date: item.createdAt,
        values: ["Agent message", item.body, dateLabel(item.createdAt)],
      })),
    ].sort((a, b) => b.date.getTime() - a.date.getTime()).slice(0, 20);
    return (
      <div className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <AdminStatCard icon="agent" label="Agent messages" tone="blue" value={agentMessageCount} />
          <AdminStatCard icon="home" label="Product review updates" tone="violet" value={reviewCount} />
          <AdminStatCard icon="clock" label="Recent activity records" tone="yellow" value={rows.length} />
        </div>
        <div className="grid gap-5 xl:grid-cols-2">
          <SectionPanel>
            <h3 className="mb-5 text-base font-bold text-slate-900">Activity types</h3>
            <AdminDonutChart centerLabel="updates" slices={[
              { label: "Agent messages", count: agentMessageCount, color: colors.blue },
              { label: "Product reviews", count: reviewCount, color: colors.violet },
            ]} />
          </SectionPanel>
          <SectionPanel>
            <h3 className="mb-5 text-base font-bold text-slate-900">Monthly activity</h3>
            <AdminGroupedBarChart
              items={monthlyActivity}
              series={[
                { label: "Agent messages", color: colors.blue },
                { label: "Product reviews", color: colors.violet },
              ]}
            />
          </SectionPanel>
        </div>
        {rows.length
          ? <SellerDataTable columns={["Activity", "Details", "Date"]} rows={rows} />
          : <EmptyText>Agent and ILS activity will appear here when recorded.</EmptyText>}
      </div>
    );
  }
  if (section === "information") {
    if (!active) {
      return (
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <AdminStatCard icon="agent" label="Agent assignments" tone="blue" value={assignmentCount} />
            <AdminStatCard icon="check" label="Active assignment" tone="green" value={activeAssignmentCount} />
            <AdminStatCard icon="clock" label="Previous assignments" tone="yellow" value={endedAssignmentCount} />
          </div>
          <SectionPanel>
            <h3 className="mb-5 text-base font-bold text-slate-900">Agent assignment status</h3>
            <AdminDonutChart centerLabel="assignments" slices={[
              { label: "Active", count: activeAssignmentCount, color: colors.green },
              { label: "Ended", count: endedAssignmentCount, color: colors.slate },
            ]} />
          </SectionPanel>
          <EmptyText>No Agent is currently assigned to your account.</EmptyText>
        </div>
      );
    }
    const agentPhotoUrl = active.agent.profilePhotoUrl
      ? safeImageUrl(active.agent.profilePhotoUrl)
      : null;
    const [agentProducts, agentInquiries, agentConversations] = await Promise.all([
      prisma.listing.groupBy({
        by: ["status"],
        where: { sellerId: seller.id, assignedAgentId: active.agent.id },
        _count: { _all: true },
      }),
      prisma.customerInquiry.count({
        where: {
          assignedAgentId: active.agent.id,
          listing: { is: { sellerId: seller.id } },
        },
      }),
      countMongoSupportThreads({
        ...conversationWhere,
        agentId: active.agent.id,
      }),
    ]);
    const assignedProductCount = agentProducts.reduce((sum, item) => sum + item._count._all, 0);
    return (
      <div className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <AdminStatCard icon="home" label="Products assigned to Agent" tone="blue" value={assignedProductCount} />
          <AdminStatCard icon="users" label="Customer inquiries handled" tone="violet" value={agentInquiries} />
          <AdminStatCard icon="agent" label="Agent conversations" tone="green" value={agentConversations} />
        </div>
        <SectionPanel>
          <h3 className="mb-4 text-base font-bold text-slate-900">Agent contact information</h3>
          <div className="flex flex-wrap items-start gap-4">
            <div className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-full bg-blue-50 text-2xl font-bold text-[#1768ac]">
              {agentPhotoUrl
                ? <Image alt={`${active.agent.name} profile`} className="size-full object-cover" height={64} src={agentPhotoUrl} unoptimized width={64} />
                : active.agent.name.slice(0, 1).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">Currently assigned</p>
              <h4 className="mt-1 text-lg font-bold text-slate-900">{active.agent.name}</h4>
              <p className="mt-1 break-all text-sm text-slate-600">{active.agent.email ?? "Email not provided"}</p>
              <p className="mt-1 text-sm text-slate-600">{active.agent.phone ?? "Phone number not provided"}</p>
              <p className="mt-1 text-xs text-slate-500">{[active.agent.sector, active.agent.district, active.agent.province, active.agent.country].filter(Boolean).join(", ") || "Work location not provided"}</p>
              <p className="mt-2 text-xs text-slate-500">Assigned {dateLabel(active.assignedAt)}</p>
              <Link className="mt-4 inline-flex rounded-lg bg-[#073b70] px-4 py-2.5 text-sm font-semibold text-white" href="/seller/agent?section=messages">Message your Agent</Link>
            </div>
          </div>
        </SectionPanel>
        <SectionPanel>
          <h3 className="mb-5 text-base font-bold text-slate-900">Your products assigned to this Agent</h3>
          <AdminDonutChart centerLabel="products" slices={[
            { label: "Available", count: agentProducts.find((item) => item.status === "APPROVED")?._count._all ?? 0, color: colors.green },
            { label: "Pending", count: agentProducts.find((item) => item.status === "PENDING")?._count._all ?? 0, color: colors.yellow },
            { label: "Rejected", count: agentProducts.find((item) => item.status === "REJECTED")?._count._all ?? 0, color: colors.red },
            { label: "Sold / rented", count: (agentProducts.find((item) => item.status === "SOLD")?._count._all ?? 0) + (agentProducts.find((item) => item.status === "RENTED")?._count._all ?? 0), color: colors.blue },
          ]} />
        </SectionPanel>
      </div>
    );
  }
  if (section !== "assigned") return <EmptyText>No Agent information is available for this section.</EmptyText>;

  const assignedAgentPhotoUrl = active?.agent.profilePhotoUrl
    ? safeImageUrl(active.agent.profilePhotoUrl)
    : null;
  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <AdminStatCard icon="agent" label="Agent assignments" tone="blue" value={assignmentCount} />
        <AdminStatCard icon="check" label="Active assignment" tone="green" value={activeAssignmentCount} />
        <AdminStatCard icon="clock" label="Previous assignments" tone="yellow" value={endedAssignmentCount} />
      </div>
      <SectionPanel>
        <h3 className="mb-5 text-base font-bold text-slate-900">Assignment history</h3>
        <AdminDonutChart centerLabel="assignments" slices={[
          { label: "Active", count: activeAssignmentCount, color: colors.green },
          { label: "Ended", count: endedAssignmentCount, color: colors.slate },
        ]} />
      </SectionPanel>
      {active ? (
        <SectionPanel>
          <div className="flex flex-wrap items-start gap-4">
            <div className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-full bg-blue-50 text-2xl font-bold text-[#1768ac]">
              {assignedAgentPhotoUrl
                ? <Image alt={`${active.agent.name} profile`} className="size-full object-cover" height={64} src={assignedAgentPhotoUrl} unoptimized width={64} />
                : active.agent.name.slice(0, 1).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">Currently assigned</p>
              <h3 className="mt-1 text-lg font-bold text-slate-900">{active.agent.name}</h3>
              <p className="mt-1 break-all text-sm text-slate-600">{active.agent.email ?? active.agent.phone ?? "Contact details unavailable"}</p>
              <p className="mt-1 text-xs text-slate-500">{[active.agent.sector, active.agent.district, active.agent.province, active.agent.country].filter(Boolean).join(", ") || "Work location not provided"}</p>
              <p className="mt-2 text-xs text-slate-500">Assigned {dateLabel(active.assignedAt)}</p>
              <Link className="mt-4 inline-flex rounded-lg bg-[#073b70] px-4 py-2.5 text-sm font-semibold text-white" href="/seller/agent?section=messages">Message your Agent</Link>
            </div>
          </div>
        </SectionPanel>
      ) : <EmptyText>No Agent is currently assigned. Your previous assignments are listed below.</EmptyText>}
      <SellerSearchForm query={query} section={section} />
      <SellerDataTable columns={["Assignment status", "Assigned", "Ended"]} rows={visibleAssignments.map((item) => ({ key: item.id, recordId: item.id, name: item.agent.name, href: "/seller/agent?section=information", values: [item.status, dateLabel(item.assignedAt), item.endedAt ? dateLabel(item.endedAt) : "—"] }))} />
      <SellerPagination hasNext={page * 10 < assignmentTotal} page={page} query={query} section={section} />
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-100 bg-blue-50 px-4 py-3">
        <p className="text-sm text-blue-900">Need a different Agent? ILS must review and approve reassignment requests.</p>
        <Link className="shrink-0 text-sm font-semibold text-[#1768ac] hover:underline" href="/seller/support?section=create">Contact ILS Support</Link>
      </div>
    </div>
  );
}

async function MessagesModule({ seller, section, query, page }: Props) {
  const prisma = getPrisma();
  const sellerInquiryWhere = {
    listing: { is: { sellerId: seller.id } },
  };
  const sellerThreadWhere = {
    sellerId: seller.id,
    channel: "SELLER",
  };
  const agentThreadWhere = {
    ...sellerThreadWhere,
    agentId: { $ne: null },
  };

  if (section === "overview") {
    const months = sixMonths();
    const sellerThreadIds = await listMongoSupportThreadIds(sellerThreadWhere);
    const adminMessageThreadIds = await listMongoSupportMessageThreadIds({
      authorType: "ADMIN",
    });
    const ilsThreadWhere = {
      ...sellerThreadWhere,
      id: { $in: adminMessageThreadIds },
    };
    const [
      inquiryGroups,
      inquiryCount,
      threadGroups,
      threadCount,
      agentThreadCount,
      ilsThreadCount,
      agentReplyCount,
      ilsReplyCount,
      monthlyActivity,
      recentThreads,
    ] = await Promise.all([
      prisma.customerInquiry.groupBy({
        by: ["status"],
        where: sellerInquiryWhere,
        _count: { _all: true },
      }),
      prisma.customerInquiry.count({ where: sellerInquiryWhere }),
      countMongoSupportThreadsByStatus(sellerThreadWhere),
      countMongoSupportThreads(sellerThreadWhere),
      countMongoSupportThreads(agentThreadWhere),
      countMongoSupportThreads(ilsThreadWhere),
      countMongoSupportMessages({
        threadId: { $in: sellerThreadIds },
        authorType: "AGENT",
      }),
      countMongoSupportMessages({
        threadId: { $in: sellerThreadIds },
        authorType: "ADMIN",
      }),
      Promise.all(months.map(async ({ start, end, label }) => {
        const [inquiries, conversations, agentReplies, ilsReplies] = await Promise.all([
          prisma.customerInquiry.count({
            where: { ...sellerInquiryWhere, createdAt: { gte: start, lt: end } },
          }),
          countMongoSupportThreads({
            ...sellerThreadWhere,
            createdAt: { $gte: start, $lt: end },
          }),
          countMongoSupportMessages({
            threadId: { $in: sellerThreadIds },
            authorType: "AGENT",
            createdAt: { $gte: start, $lt: end },
          }),
          countMongoSupportMessages({
            threadId: { $in: sellerThreadIds },
            authorType: "ADMIN",
            createdAt: { $gte: start, $lt: end },
          }),
        ]);
        return { label, values: [inquiries, conversations, agentReplies, ilsReplies] };
      })),
      findMongoSupportThreads(sellerThreadWhere, { limit: 5 }),
    ]);
    const recentThreadSummaries = await getMongoSupportThreadSummaries(
      recentThreads.map((thread) => thread.id),
    );
    const recentThreadsWithCounts = recentThreads.map((thread) => ({
      ...thread,
      _count: {
        messages: recentThreadSummaries.get(thread.id)?.messageCount ?? 0,
      },
    }));
    const inquiryStatusCount = (status: string) =>
      inquiryGroups.find((item) => item.status === status)?._count._all ?? 0;
    const threadStatusCount = (status: string) =>
      threadGroups.get(status) ?? 0;
    return (
      <div className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <AdminStatCard icon="users" label="Customer inquiries" tone="blue" value={inquiryCount} />
          <AdminStatCard icon="clock" label="Open inquiries" tone="yellow" value={inquiryStatusCount("OPEN")} />
          <AdminStatCard icon="agent" label="Agent conversations" tone="green" value={agentThreadCount} />
          <AdminStatCard icon="users" label="ILS conversations" tone="violet" value={ilsThreadCount} />
          <AdminStatCard icon="agent" label="Agent replies" tone="blue" value={agentReplyCount} />
          <AdminStatCard icon="check" label="ILS replies" tone="green" value={ilsReplyCount} />
        </div>
        <div className="grid gap-5 xl:grid-cols-2">
          <SectionPanel>
            <h3 className="mb-5 text-base font-bold text-slate-900">Customer inquiry status</h3>
            <AdminDonutChart centerLabel="inquiries" slices={[
              { label: "Open", count: inquiryStatusCount("OPEN"), color: colors.yellow },
              { label: "Assigned", count: inquiryStatusCount("ASSIGNED"), color: colors.blue },
              { label: "Closed", count: inquiryStatusCount("CLOSED"), color: colors.green },
            ]} />
          </SectionPanel>
          <SectionPanel>
            <h3 className="mb-5 text-base font-bold text-slate-900">Conversation status</h3>
            <AdminDonutChart centerLabel="conversations" slices={[
              { label: "Open", count: threadStatusCount("OPEN"), color: colors.yellow },
              { label: "In progress", count: threadStatusCount("IN_PROGRESS"), color: colors.blue },
              { label: "Resolved", count: threadStatusCount("RESOLVED"), color: colors.green },
            ]} />
          </SectionPanel>
          <SectionPanel className="xl:col-span-2">
            <h3 className="mb-2 text-base font-bold text-slate-900">Monthly message activity</h3>
            <p className="mb-4 text-xs text-slate-500">Inquiries, conversations, and replies over the last six months.</p>
            <AdminGroupedBarChart
              items={monthlyActivity}
              series={[
                { label: "Inquiries", color: colors.violet },
                { label: "Conversations", color: colors.blue },
                { label: "Agent replies", color: colors.green },
                { label: "ILS replies", color: colors.yellow },
              ]}
            />
          </SectionPanel>
          <SectionPanel className="xl:col-span-2">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">Recent conversations</h3>
                <p className="mt-1 text-xs text-slate-500">{threadCount.toLocaleString()} conversations in total.</p>
              </div>
              <Link className="text-sm font-semibold text-[#1768ac] hover:underline" href="/seller/messages?section=history">View history</Link>
            </div>
            {recentThreadsWithCounts.length ? (
              <SellerDataTable columns={["Channel", "Status", "Messages", "Last updated"]} rows={recentThreadsWithCounts.map((item) => ({
                key: item.id,
                recordId: item.publicId,
                name: item.subject,
                href: `/seller/records/support/${encodeURIComponent(item.publicId)}`,
                values: [item.agentId ? "Agent" : "ILS / Support", statusLabel(item.status), String(item._count.messages), dateLabel(item.updatedAt)],
              }))} />
            ) : <EmptyText>No conversations yet.</EmptyText>}
          </SectionPanel>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link className="rounded-lg border border-[#1768ac] bg-white px-4 py-2.5 text-sm font-semibold text-[#1768ac] hover:bg-blue-50" href="/seller/messages?section=inquiries">Customer inquiries</Link>
          <Link className="rounded-lg border border-[#1768ac] bg-white px-4 py-2.5 text-sm font-semibold text-[#1768ac] hover:bg-blue-50" href="/seller/messages?section=agent">Agent messages</Link>
          <Link className="rounded-lg border border-[#1768ac] bg-white px-4 py-2.5 text-sm font-semibold text-[#1768ac] hover:bg-blue-50" href="/seller/messages?section=ils">ILS messages</Link>
        </div>
      </div>
    );
  }

  if (section === "inquiries") {
    const where = {
      ...sellerInquiryWhere,
      ...(query ? { listing: { is: { sellerId: seller.id, title: { contains: query, mode: "insensitive" as const } } } } : {}),
    };
    const months = sixMonths();
    const [items, inquiryGroups, total, monthlyInquiries] = await Promise.all([
      prisma.customerInquiry.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * 10,
        take: 11,
        select: { id: true, publicId: true, status: true, createdAt: true, listing: { select: { publicId: true, title: true } } },
      }),
      prisma.customerInquiry.groupBy({
        by: ["status"],
        where: sellerInquiryWhere,
        _count: { _all: true },
      }),
      prisma.customerInquiry.count({ where }),
      Promise.all(months.map(async ({ start, end, label }) => ({
        label,
        value: await prisma.customerInquiry.count({
          where: { ...sellerInquiryWhere, createdAt: { gte: start, lt: end } },
        }),
        color: colors.violet,
      }))),
    ]);
    const inquiryStatusCount = (status: string) =>
      inquiryGroups.find((item) => item.status === status)?._count._all ?? 0;
    return (
      <div className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <AdminStatCard icon="users" label="Customer inquiries" tone="blue" value={inquiryGroups.reduce((sum, item) => sum + item._count._all, 0)} />
          <AdminStatCard icon="clock" label="Open" tone="yellow" value={inquiryStatusCount("OPEN")} />
          <AdminStatCard icon="agent" label="Assigned" tone="blue" value={inquiryStatusCount("ASSIGNED")} />
          <AdminStatCard icon="check" label="Closed" tone="green" value={inquiryStatusCount("CLOSED")} />
        </div>
        <div className="grid gap-5 xl:grid-cols-2">
          <SectionPanel>
            <h3 className="mb-5 text-base font-bold text-slate-900">Inquiry status</h3>
            <AdminDonutChart centerLabel="inquiries" slices={[
              { label: "Open", count: inquiryStatusCount("OPEN"), color: colors.yellow },
              { label: "Assigned", count: inquiryStatusCount("ASSIGNED"), color: colors.blue },
              { label: "Closed", count: inquiryStatusCount("CLOSED"), color: colors.green },
            ]} />
          </SectionPanel>
          <SectionPanel>
            <h3 className="mb-2 text-base font-bold text-slate-900">Inquiries by month</h3>
            <p className="mb-4 text-xs text-slate-500">Customer inquiries received for your products.</p>
            <AdminBarChart items={monthlyInquiries} />
          </SectionPanel>
        </div>
        <SellerSearchForm placeholder="Search product title" query={query} section={section} />
        {items.length ? (
          <SellerDataTable columns={["Product", "Status", "Received"]} rows={items.slice(0, 10).map((item) => ({ key: item.id, recordId: item.publicId, name: item.listing?.title ?? "Product inquiry", href: `/seller/records/inquiry/${encodeURIComponent(item.publicId)}`, values: [item.listing?.publicId ?? "—", statusLabel(item.status), dateLabel(item.createdAt)] }))} />
        ) : <EmptyText>No customer inquiries for your products.</EmptyText>}
        <SellerPagination hasNext={page * 10 < total} page={page} query={query} section={section} />
      </div>
    );
  }
  if (section === "agent") {
    const where = {
      ...agentThreadWhere,
      ...(query
        ? {
            subject: {
              $regex: query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
              $options: "i",
            },
          }
        : {}),
    };
    const [threadDocuments, total, activeAssignment] = await Promise.all([
      findMongoSupportThreads(where, { skip: (page - 1) * 10, limit: 11 }),
      countMongoSupportThreads(where),
      prisma.sellerAgentAssignment.findFirst({
        where: { sellerId: seller.id, status: "ACTIVE" },
        select: { agentId: true, agent: { select: { name: true } } },
      }),
    ]);
    const threadSummaries = await getMongoSupportThreadSummaries(
      threadDocuments.map((thread) => thread.id),
    );
    const threadAgentIds = Array.from(
      new Set(
        threadDocuments
          .map((thread) => thread.agentId)
          .filter((id): id is string => Boolean(id)),
      ),
    );
    const threadAgents = threadAgentIds.length
      ? await prisma.agent.findMany({
          where: { id: { in: threadAgentIds } },
          select: { id: true, name: true },
        })
      : [];
    const threadAgentsById = new Map(
      threadAgents.map((agent) => [agent.id, agent]),
    );
    const threads = threadDocuments.map((thread) => {
      const summary = threadSummaries.get(thread.id);
      return {
        ...thread,
        agent: thread.agentId
          ? threadAgentsById.get(thread.agentId) ?? null
          : null,
        messages: summary ? [{ body: summary.latestMessage }] : [],
        _count: { messages: summary?.messageCount ?? 0 },
      };
    });
    const conversations: AgentMessageConversation[] = threads.slice(0, 10).map((item) => ({
      id: item.id,
      subject: item.subject,
      status: item.status,
      updatedAt: item.updatedAt.toISOString(),
      peerName: item.agent?.name ?? activeAssignment?.agent.name ?? "Assigned Agent",
      preview: item.messages[0]?.body ?? "",
      messageCount: item._count.messages,
      agentConnected: activeAssignment?.agentId === item.agentId,
    }));
    return (
      <div className="space-y-5">
        <SellerSearchForm placeholder="Search conversation subject" query={query} section={section} />
        {conversations.length ? (
          <AgentMessageCenter
            conversations={conversations}
            participant="seller"
            participantId={seller.id}
          />
        ) : activeAssignment ? (
          <StartAgentConversationForm agentName={activeAssignment.agent.name} />
        ) : (
          <AgentConnectionPrompt />
        )}
        <SellerPagination hasNext={page * 10 < total} page={page} query={query} section={section} />
      </div>
    );
  }
  const threadScopeWhere = {
    ...sellerThreadWhere,
    ...(section === "agent" ? { agentId: { $ne: null } } : {}),
  };
  const adminMessageThreadIds =
    section === "ils"
      ? await listMongoSupportMessageThreadIds({ authorType: "ADMIN" })
      : [];
  if (section === "ils") {
    Object.assign(threadScopeWhere, { id: { $in: adminMessageThreadIds } });
  }
  const where = {
    ...threadScopeWhere,
    ...(query
      ? {
          subject: {
            $regex: query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
            $options: "i",
          },
        }
      : {}),
  };
  const replyAuthorType = section === "agent"
    ? "AGENT"
    : section === "ils"
      ? "ADMIN"
      : null;
  const months = sixMonths();
  const threadScopeIds = await listMongoSupportThreadIds(threadScopeWhere);
  const [threadDocuments, total, statusGroups, conversationCount, messageCount, replyCount, monthlyActivity] = await Promise.all([
    findMongoSupportThreads(where, { skip: (page - 1) * 10, limit: 11 }),
    countMongoSupportThreads(where),
    countMongoSupportThreadsByStatus(threadScopeWhere),
    countMongoSupportThreads(threadScopeWhere),
    countMongoSupportMessages({ threadId: { $in: threadScopeIds } }),
    replyAuthorType
      ? countMongoSupportMessages({
          threadId: { $in: threadScopeIds },
          authorType: replyAuthorType,
        })
      : countMongoSupportMessages({ threadId: { $in: threadScopeIds } }),
    Promise.all(months.map(async ({ start, end, label }) => {
      const [conversations, replies] = await Promise.all([
        countMongoSupportThreads({
          ...threadScopeWhere,
          createdAt: { $gte: start, $lt: end },
        }),
        countMongoSupportMessages({
          threadId: { $in: threadScopeIds },
          ...(replyAuthorType ? { authorType: replyAuthorType } : {}),
          createdAt: { $gte: start, $lt: end },
        }),
      ]);
      return { label, values: [conversations, replies] };
    })),
  ]);
  const threadSummaries = await getMongoSupportThreadSummaries(
    threadDocuments.map((thread) => thread.id),
  );
  const threads = threadDocuments.map((thread) => ({
    ...thread,
    _count: { messages: threadSummaries.get(thread.id)?.messageCount ?? 0 },
  }));
  const conversationLabel = section === "agent" ? "Agent conversations" : section === "ils" ? "ILS conversations" : "Conversations";
  const replyLabel = section === "agent" ? "Agent replies" : section === "ils" ? "ILS replies" : "Messages exchanged";
  const statusCount = (status: string) =>
    statusGroups.get(status) ?? 0;
  const activeAgent = section === "agent"
    ? await prisma.sellerAgentAssignment.findFirst({
        where: { sellerId: seller.id, status: "ACTIVE" },
        select: { id: true },
      })
    : null;
  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <AdminStatCard icon={section === "agent" ? "agent" : "users"} label={conversationLabel} tone="blue" value={conversationCount} />
        <AdminStatCard icon="clock" label="Open" tone="yellow" value={statusCount("OPEN")} />
        <AdminStatCard icon="agent" label="In progress" tone="violet" value={statusCount("IN_PROGRESS")} />
        <AdminStatCard icon="check" label="Resolved" tone="green" value={statusCount("RESOLVED")} />
        <AdminStatCard icon="check" label={replyLabel} tone="blue" value={section === "history" ? messageCount : replyCount} />
      </div>
      <div className="grid gap-5 xl:grid-cols-2">
        <SectionPanel>
          <h3 className="mb-5 text-base font-bold text-slate-900">{conversationLabel} by status</h3>
          <AdminDonutChart centerLabel="conversations" slices={[
            { label: "Open", count: statusCount("OPEN"), color: colors.yellow },
            { label: "In progress", count: statusCount("IN_PROGRESS"), color: colors.violet },
            { label: "Resolved", count: statusCount("RESOLVED"), color: colors.green },
          ]} />
        </SectionPanel>
        <SectionPanel>
          <h3 className="mb-2 text-base font-bold text-slate-900">Monthly activity</h3>
          <p className="mb-4 text-xs text-slate-500">New conversations and {replyLabel.toLowerCase()} over the last six months.</p>
          <AdminGroupedBarChart
            items={monthlyActivity}
            series={[
              { label: "Conversations", color: colors.blue },
              { label: replyLabel, color: colors.green },
            ]}
          />
        </SectionPanel>
      </div>
      <SellerSearchForm placeholder="Search conversation subject" query={query} section={section} />
      {section === "agent" && !activeAgent ? (
        <AgentConnectionPrompt />
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3">
          {section === "agent" ? (
            <Link className="inline-flex min-h-10 items-center rounded-lg bg-[#073b70] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0b4d8c]" href="/seller/agent?section=messages">
              Open Agent Messages
            </Link>
          ) : section !== "history" ? (
            <Link className="inline-flex min-h-10 items-center rounded-lg bg-[#073b70] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0b4d8c]" href="/seller/support?section=create">
              Contact ILS Support
            </Link>
          ) : null}
        </div>
      )}
      {threads.length ? (
        <SellerDataTable columns={["Status", "Messages", "Last updated"]} rows={threads.slice(0, 10).map((item) => ({ key: item.id, recordId: item.publicId, name: item.subject, href: `/seller/records/support/${encodeURIComponent(item.publicId)}${section === "agent" ? "?from=agent" : ""}`, values: [statusLabel(item.status), String(item._count.messages), dateLabel(item.updatedAt)] }))} />
      ) : <EmptyText>{section === "ils" ? "No ILS replies yet." : section === "agent" ? "No Agent conversations yet." : "No conversations have been started."}</EmptyText>}
      <SellerPagination hasNext={page * 10 < total} page={page} query={query} section={section} />
    </div>
  );
}

async function BalanceModule({ seller, section, query, page }: Props) {
  const prisma = getPrisma();
  const feeWhere = { payerId: seller.id, purpose: { in: ["LISTING_SALE_FEE", "LISTING_RENTAL_FEE"] as ["LISTING_SALE_FEE", "LISTING_RENTAL_FEE"] } };
  const paymentWhere = {
    payerId: seller.id,
    ...(section === "fees" ? { purpose: { in: ["LISTING_SALE_FEE", "LISTING_RENTAL_FEE"] as ["LISTING_SALE_FEE", "LISTING_RENTAL_FEE"] } } : {}),
    ...(query ? {
      OR: [
        { reference: { contains: query, mode: "insensitive" as const } },
        { listing: { is: { title: { contains: query, mode: "insensitive" as const } } } },
      ],
    } : {}),
  };
  const transactionWhere = {
    sellerId: seller.id,
    ...(query ? { listing: { is: { title: { contains: query, mode: "insensitive" as const } } } } : {}),
  };
  const [payments, paymentCount, feeGroups, paymentStatusGroups, paidTotal, pendingTotal, transactions, transactionCount, transactionGroups, feeSettings, methodsSetting, receivingInstructionsSetting, accountSetting] = await Promise.all([
    prisma.payment.findMany({
      where: paymentWhere,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * 10,
      take: 11,
      select: { id: true, publicId: true, amount: true, purpose: true, status: true, reference: true, createdAt: true, listing: { select: { title: true } } },
    }),
    prisma.payment.count({ where: paymentWhere }),
    prisma.payment.groupBy({ by: ["status"], where: feeWhere, _count: { _all: true } }),
    prisma.payment.groupBy({ by: ["status"], where: { payerId: seller.id }, _count: { _all: true } }),
    prisma.payment.aggregate({ where: { ...feeWhere, status: "COMPLETED" }, _sum: { amount: true } }),
    prisma.payment.count({ where: { ...feeWhere, status: "PENDING" } }),
    prisma.propertyTransaction.findMany({
      where: transactionWhere,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * 10,
      take: 11,
      select: { id: true, publicId: true, amount: true, transactionType: true, status: true, createdAt: true, listing: { select: { title: true } } },
    }),
    prisma.propertyTransaction.count({ where: transactionWhere }),
    prisma.propertyTransaction.groupBy({
      by: ["status", "transactionType"],
      where: { sellerId: seller.id },
      _sum: { amount: true },
      _count: { _all: true },
    }),
    prisma.systemSetting.findMany({ where: { key: { in: ["listing_sale_fee_rwf", "listing_rental_fee_rwf"] } }, select: { key: true, value: true } }),
    prisma.systemSetting.findUnique({ where: { key: "enabled_payment_methods" }, select: { value: true } }),
    prisma.systemSetting.findUnique({ where: { key: "payment_receiving_instructions" }, select: { value: true } }),
    prisma.systemSetting.findUnique({ where: { key: "payment_receiving_accounts_encrypted" }, select: { value: true } }),
  ]);
  const totals = new Map(feeGroups.map((item) => [item.status, item._count._all]));
  const feeMap = new Map(feeSettings.map(({ key, value }) => [key, Number(value)]));
  const saleFee = feeMap.get("listing_sale_fee_rwf") ?? 500;
  const rentalFee = feeMap.get("listing_rental_fee_rwf") ?? 300;
  const paymentMethods = (methodsSetting?.value ?? "MANUAL_CASH,BANK_TRANSFER,MOBILE_MONEY,OTHER").split(",").map((item) => item.trim()).filter((item) => ["MANUAL_CASH", "BANK_TRANSFER", "MOBILE_MONEY", "OTHER"].includes(item));
  const loadMonthlyTransactions = () => Promise.all(sixMonths().map(async ({ start, end, label }) => {
    const [sales, rentals] = await Promise.all([
      prisma.propertyTransaction.count({
        where: { sellerId: seller.id, status: "COMPLETED", transactionType: "SALE", createdAt: { gte: start, lt: end } },
      }),
      prisma.propertyTransaction.count({
        where: { sellerId: seller.id, status: "COMPLETED", transactionType: "RENT", createdAt: { gte: start, lt: end } },
      }),
    ]);
    return { label, values: [sales, rentals] };
  }));
  const [openListings, monthlyPayments] = await Promise.all([
    prisma.listing.findMany({ where: { sellerId: seller.id, status: { in: ["PENDING", "REJECTED"] } }, orderBy: { createdAt: "desc" }, select: { id: true, title: true, listingType: true } }),
    Promise.all(sixMonths().map(async ({ start, end, label }) => {
      const [feeTotal, paymentTotal] = await Promise.all([
        prisma.payment.aggregate({
          where: { ...feeWhere, status: "COMPLETED", createdAt: { gte: start, lt: end } },
          _sum: { amount: true },
        }),
        prisma.payment.aggregate({
          where: { payerId: seller.id, status: "COMPLETED", createdAt: { gte: start, lt: end } },
          _sum: { amount: true },
        }),
      ]);
      return {
        label,
        feeValue: Number(feeTotal._sum.amount ?? 0),
        paymentValue: Number(paymentTotal._sum.amount ?? 0),
      };
    })),
  ]);
  const monthlyFeeItems = monthlyPayments.map((item) => ({ label: item.label, value: item.feeValue, color: colors.blue }));
  const monthlyPaymentItems = monthlyPayments.map((item) => ({ label: item.label, value: item.paymentValue, color: colors.green }));
  let receivingAccounts: { label: string; provider: string; account: string }[] = [];
  let paymentAccountWarning = "";
  if (accountSetting?.value) {
    if (!getPaymentAccountEncryptionKey()) {
      paymentAccountWarning = "Payment account details are currently unavailable. Contact ILS Support before paying.";
    } else {
      try {
        receivingAccounts = decryptPaymentReceivingAccounts(accountSetting.value);
      } catch {
        paymentAccountWarning = "Payment account details could not be loaded. Contact ILS Support before paying.";
      }
    }
  }
  if (section === "earnings") {
    const monthlyTransactionItems = await loadMonthlyTransactions();
    const saleGroup = transactionGroups.find((item) => item.status === "COMPLETED" && item.transactionType === "SALE");
    const rentGroup = transactionGroups.find((item) => item.status === "COMPLETED" && item.transactionType === "RENT");
    const saleTotal = Number(saleGroup?._sum.amount ?? 0);
    const rentTotal = Number(rentGroup?._sum.amount ?? 0);
    const pendingTransactions = transactionGroups
      .filter((item) => item.status === "PENDING")
      .reduce((sum, item) => sum + item._count._all, 0);
    return (
      <div className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <AdminStatCard icon="home" label="Completed sales" tone="blue" value={`RWF ${saleTotal.toLocaleString("en-RW")}`} />
          <AdminStatCard icon="home" label="Completed rentals" tone="green" value={`RWF ${rentTotal.toLocaleString("en-RW")}`} />
          <AdminStatCard icon="check" label="Completed transactions" tone="violet" value={(saleGroup?._count._all ?? 0) + (rentGroup?._count._all ?? 0)} />
          <AdminStatCard icon="clock" label="Transactions in review" tone="yellow" value={pendingTransactions} />
        </div>
        <div className="grid gap-5 xl:grid-cols-2">
          <SectionPanel>
            <h3 className="mb-5 text-base font-bold text-slate-900">Completed transactions</h3>
            <AdminDonutChart centerLabel="transactions" slices={[
              { label: "Sales", count: saleGroup?._count._all ?? 0, color: colors.blue },
              { label: "Rentals", count: rentGroup?._count._all ?? 0, color: colors.green },
            ]} />
          </SectionPanel>
          <SectionPanel>
            <h3 className="mb-5 text-base font-bold text-slate-900">Completed value by type · RWF</h3>
            <AdminBarChart items={[
              { label: "Sales", value: saleTotal, color: colors.blue },
              { label: "Rentals", value: rentTotal, color: colors.green },
            ]} />
          </SectionPanel>
          <SectionPanel className="xl:col-span-2">
            <h3 className="mb-2 text-base font-bold text-slate-900">Completed sales and rentals by month</h3>
            <p className="mb-4 text-xs text-slate-500">Completed transaction counts over the last six months.</p>
            <AdminGroupedBarChart
              items={monthlyTransactionItems}
              series={[
                { label: "Sales", color: colors.blue },
                { label: "Rentals", color: colors.green },
              ]}
            />
          </SectionPanel>
        </div>
        <p className="rounded-xl border border-blue-100 bg-blue-50 px-4 py-3 text-sm text-blue-900">Seller commission is not shown because the policy does not define whether the 0.2% commission belongs to the Seller. Platform fee details are shown on each transaction record.</p>
        <SellerSearchForm placeholder="Search sales and rentals" query={query} section={section} />
        {transactions.length ? <SellerDataTable columns={["Transaction", "Amount", "Status", "Date"]} rows={transactions.slice(0, 10).map((item) => ({ key: item.id, recordId: item.publicId, name: item.listing.title, href: `/seller/records/transaction/${encodeURIComponent(item.publicId)}`, values: [item.transactionType === "SALE" ? "Sale" : "Rental", `RWF ${number(item.amount)}`, statusLabel(item.status), dateLabel(item.createdAt)] }))} /> : <EmptyText>No sales or rentals have been recorded.</EmptyText>}
        <SellerPagination hasNext={page * 10 < transactionCount} page={page} query={query} section={section} />
      </div>
    );
  }
  const listingOptions = openListings.filter((item) => item.listingType).map((item) => ({ id: item.id, title: item.title, listingType: item.listingType! }));
  const paymentRows = payments.slice(0, 10).map((item) => ({
    key: item.id,
    recordId: item.publicId,
    name: item.listing?.title ?? statusLabel(item.purpose),
    href: `/seller/records/payment/${encodeURIComponent(item.publicId)}`,
    values: [statusLabel(item.purpose), `RWF ${number(item.amount)}`, statusLabel(item.status), item.reference ?? "—", dateLabel(item.createdAt)],
  }));
  const allPaymentTotals = new Map(paymentStatusGroups.map((item) => [item.status, item._count._all]));
  const allPaymentCount = paymentStatusGroups.reduce((sum, item) => sum + item._count._all, 0);
  const completedPaymentCount = allPaymentTotals.get("COMPLETED") ?? 0;
  const failedPaymentCount = (allPaymentTotals.get("FAILED") ?? 0) + (allPaymentTotals.get("REFUNDED") ?? 0);
  const feeRecordCount = feeGroups.reduce((sum, item) => sum + item._count._all, 0);
  const saleGroup = transactionGroups.find((item) => item.status === "COMPLETED" && item.transactionType === "SALE");
  const rentGroup = transactionGroups.find((item) => item.status === "COMPLETED" && item.transactionType === "RENT");
  const saleTotal = Number(saleGroup?._sum.amount ?? 0);
  const rentTotal = Number(rentGroup?._sum.amount ?? 0);
  const monthlyTransactionItems = section === "overview" ? await loadMonthlyTransactions() : [];
  const recentBalanceRows = [
    ...payments.map((item) => ({
      key: `payment-${item.id}`,
      recordId: item.publicId,
      name: item.listing?.title ?? statusLabel(item.purpose),
      href: `/seller/records/payment/${encodeURIComponent(item.publicId)}`,
      values: [statusLabel(item.purpose), `RWF ${number(item.amount)}`, statusLabel(item.status), dateLabel(item.createdAt)],
      createdAt: item.createdAt,
    })),
    ...transactions.map((item) => ({
      key: `transaction-${item.id}`,
      recordId: item.publicId,
      name: item.listing.title,
      href: `/seller/records/transaction/${encodeURIComponent(item.publicId)}`,
      values: [item.transactionType === "SALE" ? "Sale" : "Rental", `RWF ${number(item.amount)}`, statusLabel(item.status), dateLabel(item.createdAt)],
      createdAt: item.createdAt,
    })),
  ]
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
    .slice(0, 10)
    .map((row) => ({
      key: row.key,
      recordId: row.recordId,
      name: row.name,
      href: row.href,
      values: row.values,
    }));
  return (
    <div className="space-y-5">
      {section === "overview" ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <AdminStatCard icon="home" label="Listing fees paid" tone="green" value={`RWF ${number(paidTotal._sum.amount)}`} />
          <AdminStatCard icon="clock" label="Pending listing fees" tone="yellow" value={pendingTotal} />
          <AdminStatCard icon="check" label="Completed fee payments" tone="blue" value={totals.get("COMPLETED") ?? 0} />
          <AdminStatCard icon="home" label="Completed sales" tone="violet" value={`RWF ${saleTotal.toLocaleString("en-RW")}`} />
          <AdminStatCard icon="home" label="Completed rentals" tone="green" value={`RWF ${rentTotal.toLocaleString("en-RW")}`} />
          <AdminStatCard icon="check" label="Sales & rentals" tone="blue" value={transactionGroups.filter((item) => item.status === "COMPLETED").reduce((sum, item) => sum + item._count._all, 0)} />
        </div>
      ) : null}
      {section === "fees" ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <AdminStatCard icon="home" label="Listing fee records" tone="blue" value={feeRecordCount} />
          <AdminStatCard icon="home" label="Listing fees paid" tone="green" value={`RWF ${number(paidTotal._sum.amount)}`} />
          <AdminStatCard icon="clock" label="Pending payments" tone="yellow" value={pendingTotal} />
          <AdminStatCard icon="check" label="Completed payments" tone="blue" value={totals.get("COMPLETED") ?? 0} />
        </div>
      ) : null}
      {section === "history" ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <AdminStatCard icon="home" label="Payment records" tone="blue" value={allPaymentCount} />
          <AdminStatCard icon="check" label="Completed" tone="green" value={completedPaymentCount} />
          <AdminStatCard icon="clock" label="Pending" tone="yellow" value={allPaymentTotals.get("PENDING") ?? 0} />
          <AdminStatCard icon="agent" label="Failed / refunded" tone="violet" value={failedPaymentCount} />
        </div>
      ) : null}
      {section === "overview" || section === "fees" ? (
        <>
          <div className="grid gap-5 xl:grid-cols-2">
            <SectionPanel>
              <h3 className="mb-2 text-base font-bold text-slate-900">Listing fee payment status</h3>
              <p className="mb-5 text-xs text-slate-500">Fees remain pending until ILS verifies the payment reference.</p>
              <AdminDonutChart centerLabel="payments" slices={[
                { label: "Pending", count: totals.get("PENDING") ?? 0, color: colors.yellow },
                { label: "Completed", count: totals.get("COMPLETED") ?? 0, color: colors.green },
                { label: "Failed / refunded", count: (totals.get("FAILED") ?? 0) + (totals.get("REFUNDED") ?? 0), color: colors.red },
              ]} />
            </SectionPanel>
            <SectionPanel>
              <h3 className="mb-2 text-base font-bold text-slate-900">Verified listing fees by month</h3>
              <p className="mb-5 text-xs text-slate-500">Completed listing-fee payments over the last six months · RWF</p>
              <AdminBarChart items={monthlyFeeItems} />
            </SectionPanel>
          </div>
          {section === "overview" ? (
            <>
              <div className="grid gap-5 xl:grid-cols-2">
                <SectionPanel>
                  <h3 className="mb-5 text-base font-bold text-slate-900">Completed sales vs rentals</h3>
                  <AdminDonutChart centerLabel="transactions" slices={[
                    { label: "Sales", count: saleGroup?._count._all ?? 0, color: colors.blue },
                    { label: "Rentals", count: rentGroup?._count._all ?? 0, color: colors.green },
                  ]} />
                </SectionPanel>
                <SectionPanel>
                  <h3 className="mb-2 text-base font-bold text-slate-900">Sales and rentals by month</h3>
                  <p className="mb-4 text-xs text-slate-500">Completed transaction counts over the last six months.</p>
                  <AdminGroupedBarChart
                    items={monthlyTransactionItems}
                    series={[
                      { label: "Sales", color: colors.blue },
                      { label: "Rentals", color: colors.green },
                    ]}
                  />
                </SectionPanel>
              </div>
              <SectionPanel>
                <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base font-bold text-slate-900">Recent balance activity</h3>
                    <p className="mt-1 text-xs text-slate-500">Latest payments, sales, and rentals.</p>
                  </div>
                  <Link className="text-sm font-semibold text-[#1768ac] hover:underline" href="/seller/balance?section=history">View payment history</Link>
                </div>
                {recentBalanceRows.length ? (
                  <SellerDataTable columns={["Type", "Amount", "Status", "Date"]} rows={recentBalanceRows} />
                ) : <EmptyText>No balance records have been recorded.</EmptyText>}
              </SectionPanel>
            </>
          ) : null}
          <SellerListingPaymentForm listings={listingOptions} methods={paymentMethods} rentalFee={rentalFee} saleFee={saleFee} />
          <SectionPanel>
            <h3 className="text-base font-bold text-slate-900">Payment instructions</h3>
            {receivingAccounts.length ? <ul className="mt-3 space-y-2">{receivingAccounts.map((account) => <li className="rounded-lg bg-slate-50 p-3 text-sm" key={`${account.provider}-${account.label}`}><span className="font-semibold text-slate-800">{account.label}</span><span className="ml-2 text-slate-500">{account.provider} · {account.account}</span></li>)}</ul> : <p className="mt-2 text-sm text-slate-600">No receiving account is currently listed.</p>}
            {receivingInstructionsSetting?.value ? <p className="mt-3 whitespace-pre-wrap text-sm text-slate-600">{receivingInstructionsSetting.value}</p> : null}
            {paymentAccountWarning ? <p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{paymentAccountWarning}</p> : null}
          </SectionPanel>
        </>
      ) : null}
      {section === "history" ? (
        <div className="grid gap-5 xl:grid-cols-2">
          <SectionPanel>
            <h3 className="mb-5 text-base font-bold text-slate-900">Payment status</h3>
            <AdminDonutChart centerLabel="payments" slices={[
              { label: "Pending", count: allPaymentTotals.get("PENDING") ?? 0, color: colors.yellow },
              { label: "Completed", count: completedPaymentCount, color: colors.green },
              { label: "Failed / refunded", count: failedPaymentCount, color: colors.red },
            ]} />
          </SectionPanel>
          <SectionPanel>
            <h3 className="mb-2 text-base font-bold text-slate-900">Completed payments by month</h3>
            <p className="mb-4 text-xs text-slate-500">All completed Seller payment records · RWF.</p>
            <AdminBarChart items={monthlyPaymentItems} />
          </SectionPanel>
        </div>
      ) : null}
      {section === "history" || section === "fees" ? (
        <>
          <SellerSearchForm placeholder={section === "fees" ? "Search listing fee payments" : "Search payment history"} query={query} section={section} />
          {paymentRows.length ? <SellerDataTable columns={["Purpose", "Amount", "Status", "Reference", "Date"]} rows={paymentRows} /> : <EmptyText>No payment records found.</EmptyText>}
          <SellerPagination hasNext={page * 10 < paymentCount} page={page} query={query} section={section} />
        </>
      ) : null}
    </div>
  );
}

async function SupportModule({ seller, section, query, page, connectAgentRequested = false }: Props) {
  if (section === "create") {
    const supportContacts = await getSupportContactOptionsForRole("SELLER");
    return (
      <div className="space-y-4">
        {connectAgentRequested ? (
          <SectionPanel className="border-blue-200 bg-blue-50">
            <h3 className="text-base font-bold text-slate-900">Request an Agent connection</h3>
            <p className="mt-1 text-sm text-slate-600">Send this request to ILS. You can chat with a configured Support helper in the system now; Agent-specific messaging and calls become available after an assignment.</p>
          </SectionPanel>
        ) : null}
        <SupportWhatsAppChooser contacts={supportContacts} />
      </div>
    );
  }

  const supportWhere = {
    sellerId: seller.id,
    channel: "SELLER",
  };
  const statusFilter = section === "open"
    ? { status: { $in: ["OPEN", "IN_PROGRESS"] } }
    : section === "resolved"
      ? { status: "RESOLVED" }
      : {};
  const scopedWhere = {
    ...supportWhere,
    ...statusFilter,
  };
  const where = {
    ...scopedWhere,
    ...(query
      ? {
          subject: {
            $regex: query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
            $options: "i",
          },
        }
      : {}),
  };
  const months = sixMonths();
  const scopedThreadIds = await listMongoSupportThreadIds(scopedWhere);
  const [threadDocuments, total, statusGroups, replyCount, monthlyActivity] = await Promise.all([
    findMongoSupportThreads(where, {
      skip: section === "overview" ? 0 : (page - 1) * 10,
      limit: section === "overview" ? 6 : 11,
    }),
    countMongoSupportThreads(where),
    countMongoSupportThreadsByStatus(supportWhere),
    countMongoSupportMessages({
      threadId: { $in: scopedThreadIds },
      authorType: { $in: ["ADMIN", "AGENT"] },
    }),
    Promise.all(months.map(async ({ start, end, label }) => {
      const [requests, replies] = await Promise.all([
        countMongoSupportThreads({
          ...scopedWhere,
          createdAt: { $gte: start, $lt: end },
        }),
        countMongoSupportMessages({
          threadId: { $in: scopedThreadIds },
          authorType: { $in: ["ADMIN", "AGENT"] },
          createdAt: { $gte: start, $lt: end },
        }),
      ]);
      return { label, values: [requests, replies] };
    })),
  ]);
  const supportThreadSummaries = await getMongoSupportThreadSummaries(
    threadDocuments.map((thread) => thread.id),
  );
  const threads = threadDocuments.map((thread) => ({
    ...thread,
    _count: {
      messages: supportThreadSummaries.get(thread.id)?.messageCount ?? 0,
    },
  }));
  const visibleThreads = threads.slice(0, section === "overview" ? 5 : 10);
  const statusCount = (status: string) => statusGroups.get(status) ?? 0;
  const totalTickets = [...statusGroups.values()].reduce((sum, count) => sum + count, 0);
  const openCount = statusCount("OPEN");
  const inProgressCount = statusCount("IN_PROGRESS");
  const resolvedCount = statusCount("RESOLVED");
  const requestLabel = section === "open"
    ? "Open / in-progress requests"
    : section === "resolved"
      ? "Resolved requests"
      : "Requests opened";
  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <AdminStatCard icon="home" label="Support tickets" tone="blue" value={totalTickets} />
        <AdminStatCard icon="clock" label="Open" tone="yellow" value={openCount} />
        <AdminStatCard icon="agent" label="In progress" tone="blue" value={inProgressCount} />
        <AdminStatCard icon="check" label="Resolved" tone="green" value={resolvedCount} />
        <AdminStatCard icon="agent" label="Team replies" tone="violet" value={replyCount} />
      </div>
      <div className="grid gap-5 xl:grid-cols-2">
        <SectionPanel>
          <h3 className="mb-5 text-base font-bold text-slate-900">Support request status</h3>
          <AdminDonutChart centerLabel="tickets" slices={[
            { label: "Open", count: openCount, color: colors.yellow },
            { label: "In progress", count: inProgressCount, color: colors.blue },
            { label: "Resolved", count: resolvedCount, color: colors.green },
          ]} />
        </SectionPanel>
        <SectionPanel>
          <h3 className="mb-2 text-base font-bold text-slate-900">{section === "overview" ? "Support activity by month" : `${requestLabel} by month`}</h3>
          <p className="mb-4 text-xs text-slate-500">
            {section === "resolved"
              ? "Requests now resolved, grouped by the month they were opened."
              : section === "open"
                ? "Requests still open or in progress, grouped by the month they were opened."
                : "Support requests and ILS / Agent replies over the last six months."}
          </p>
          <AdminGroupedBarChart
            items={monthlyActivity}
            series={[
              { label: requestLabel, color: colors.blue },
              { label: "Team replies", color: colors.green },
            ]}
          />
        </SectionPanel>
      </div>
      {section === "overview" ? (
        <SectionPanel>
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-slate-900">Recent support requests</h3>
              <p className="mt-1 text-xs text-slate-500">Latest tickets and their current status.</p>
            </div>
            <Link className="text-sm font-semibold text-[#1768ac] hover:underline" href="/seller/support?section=history">View support history</Link>
          </div>
          {visibleThreads.length ? (
            <SellerDataTable columns={["Status", "Messages", "Opened", "Last updated"]} rows={visibleThreads.map((item) => ({
              key: item.id,
              recordId: item.publicId,
              name: item.subject,
              href: `/seller/records/support/${encodeURIComponent(item.publicId)}`,
              values: [statusLabel(item.status), String(item._count.messages), dateLabel(item.createdAt), dateLabel(item.updatedAt)],
            }))} />
          ) : <EmptyText>No support requests yet.</EmptyText>}
        </SectionPanel>
      ) : null}
      {["tickets", "open", "resolved", "history"].includes(section) ? (
        <>
          <SellerSearchForm placeholder="Search support requests" query={query} section={section} />
          {visibleThreads.length ? <SellerDataTable columns={["Status", "Messages", "Opened", "Last updated"]} rows={visibleThreads.map((item) => ({ key: item.id, recordId: item.publicId, name: item.subject, href: `/seller/records/support/${encodeURIComponent(item.publicId)}`, values: [statusLabel(item.status), String(item._count.messages), dateLabel(item.createdAt), dateLabel(item.updatedAt)] }))} /> : <EmptyText>No support requests in this view.</EmptyText>}
          <SellerPagination hasNext={page * 10 < total} page={page} query={query} section={section} />
        </>
      ) : null}
      <div className="rounded-xl border border-blue-100 bg-blue-50 px-4 py-3 text-sm text-blue-900">Do not include passwords, full card numbers, or identity document numbers in support messages.</div>
    </div>
  );
}

async function NotificationsModule({ seller, section }: Props) {
  const prisma = getPrisma();
  const productWhere = { listing: { is: { sellerId: seller.id } } };
  const sellerThreadWhere = {
    sellerId: seller.id,
    channel: "SELLER",
    $or: [{ agentId: { $ne: null } }, { assignedAdminId: { $ne: null } }],
  };
  const sellerSupportThreadIds = await listMongoSupportThreadIds(
    sellerThreadWhere,
  );
  const months = sixMonths();
  const overviewSections = section === "overview" || section === "all";
  const loadProductMonths = overviewSections || ["products", "approval", "rejection"].includes(section);
  const loadPaymentMonths = overviewSections || section === "payments";
  const loadInquiryMonths = overviewSections || section === "inquiries";
  const loadAgentMessageMonths = overviewSections || section === "agent";
  const loadSupportReplyMonths = overviewSections || section === "support";
  const loadAccountMonths = overviewSections || section === "account";
  const [
    productEvents,
    payments,
    inquiries,
    agentMessageDocuments,
    accountEvents,
    profile,
    productStatusGroups,
    paymentStatusGroups,
    inquiryStatusGroups,
    messageAuthorGroups,
    accountStatusGroups,
    monthlyActivity,
  ] = await Promise.all([
    prisma.listingStatusHistory.findMany({
      where: productWhere,
      orderBy: { createdAt: "desc" },
      take: 15,
      select: { id: true, toStatus: true, reason: true, createdAt: true, listing: { select: { publicId: true, title: true } } },
    }),
    prisma.payment.findMany({
      where: { payerId: seller.id },
      orderBy: { createdAt: "desc" },
      take: 15,
      select: { id: true, publicId: true, status: true, purpose: true, amount: true, createdAt: true },
    }),
    prisma.customerInquiry.findMany({
      where: productWhere,
      orderBy: { createdAt: "desc" },
      take: 15,
      select: { id: true, publicId: true, createdAt: true, listing: { select: { publicId: true, title: true } } },
    }),
    findMongoSupportMessages({
      threadId: { $in: sellerSupportThreadIds },
      authorType: { $in: ["ADMIN", "AGENT"] },
    }, 15),
    prisma.sellerStatusHistory.findMany({
      where: { sellerId: seller.id },
      orderBy: { createdAt: "desc" },
      take: 15,
      select: { id: true, toStatus: true, reason: true, createdAt: true },
    }),
    prisma.marketplaceUser.findUnique({ where: { id: seller.id }, select: { notificationPreferences: true } }),
    prisma.listingStatusHistory.groupBy({ by: ["toStatus"], where: productWhere, _count: { _all: true } }),
    prisma.payment.groupBy({ by: ["status"], where: { payerId: seller.id }, _count: { _all: true } }),
    prisma.customerInquiry.groupBy({ by: ["status"], where: productWhere, _count: { _all: true } }),
    countMongoSupportMessagesByAuthor({
      threadId: { $in: sellerSupportThreadIds },
      authorType: { $in: ["ADMIN", "AGENT"] },
    }),
    prisma.sellerStatusHistory.groupBy({ by: ["toStatus"], where: { sellerId: seller.id }, _count: { _all: true } }),
    Promise.all(months.map(async ({ start, end, label }) => {
      const period = { gte: start, lt: end };
      const [products, monthlyPayments, monthlyInquiries, monthlyMessages, monthlyAccountEvents] = await Promise.all([
        loadProductMonths
          ? prisma.listingStatusHistory.groupBy({
              by: ["toStatus"],
              where: { ...productWhere, createdAt: period },
              _count: { _all: true },
            })
          : Promise.resolve([]),
        loadPaymentMonths ? prisma.payment.count({ where: { payerId: seller.id, createdAt: period } }) : Promise.resolve(0),
        loadInquiryMonths ? prisma.customerInquiry.count({ where: { ...productWhere, createdAt: period } }) : Promise.resolve(0),
        loadAgentMessageMonths || loadSupportReplyMonths
          ? countMongoSupportMessagesByAuthor({
              threadId: { $in: sellerSupportThreadIds },
              authorType: { $in: ["ADMIN", "AGENT"] },
              createdAt: { $gte: start, $lt: end },
            })
          : Promise.resolve(new Map<string, number>()),
        loadAccountMonths ? prisma.sellerStatusHistory.count({ where: { sellerId: seller.id, createdAt: period } }) : Promise.resolve(0),
      ]);
      const productCount = (status: string) =>
        products.find((item) => item.toStatus === status)?._count._all ?? 0;
      const messageCount = (authorType: string) =>
        monthlyMessages.get(authorType) ?? 0;
      return {
        label,
        values: [
          loadProductMonths ? productCount("APPROVED") + productCount("REJECTED") + products.reduce(
            (sum, item) => item.toStatus === "APPROVED" || item.toStatus === "REJECTED" ? sum : sum + item._count._all,
            0,
          ) : 0,
          productCount("APPROVED"),
          productCount("REJECTED"),
          monthlyPayments,
          monthlyInquiries,
          loadAgentMessageMonths ? messageCount("AGENT") : 0,
          loadSupportReplyMonths ? messageCount("ADMIN") : 0,
          monthlyAccountEvents,
        ],
      };
    })),
  ]);
  const messageThreadDocuments = await findMongoSupportThreads(
    { id: { $in: agentMessageDocuments.map((message) => message.threadId) } },
    { limit: 15 },
  );
  const messageThreadById = new Map(
    messageThreadDocuments.map((thread) => [thread.id, thread]),
  );
  const agentThreads = agentMessageDocuments.flatMap((message) => {
    const thread = messageThreadById.get(message.threadId);
    return thread
      ? [{
          ...message,
          thread: { publicId: thread.publicId, subject: thread.subject },
        }]
      : [];
  });
  const preferences = readNotificationPreferences(profile?.notificationPreferences);
  const sumCounts = (groups: { _count: { _all: number } }[]) =>
    groups.reduce((sum, item) => sum + item._count._all, 0);
  const productCount = preferences.productUpdates === false ? 0 : sumCounts(productStatusGroups);
  const approvalCount = preferences.productUpdates === false
    ? 0
    : productStatusGroups.find((item) => item.toStatus === "APPROVED")?._count._all ?? 0;
  const rejectionCount = preferences.productUpdates === false
    ? 0
    : productStatusGroups.find((item) => item.toStatus === "REJECTED")?._count._all ?? 0;
  const otherProductCount = Math.max(0, productCount - approvalCount - rejectionCount);
  const paymentCount = preferences.paymentUpdates === false ? 0 : sumCounts(paymentStatusGroups);
  const inquiryCount = preferences.inquiryUpdates === false ? 0 : sumCounts(inquiryStatusGroups);
  const agentMessageCount = preferences.agentUpdates === false
    ? 0
    : messageAuthorGroups.get("AGENT") ?? 0;
  const supportReplyCount = preferences.supportReplies === false
    ? 0
    : messageAuthorGroups.get("ADMIN") ?? 0;
  const accountCount = sumCounts(accountStatusGroups);
  const totalNotificationCount = productCount + paymentCount + inquiryCount + agentMessageCount + supportReplyCount + accountCount;
  const categorySlices = [
    { label: "Products", count: productCount, color: colors.blue },
    { label: "Payments", count: paymentCount, color: colors.green },
    { label: "Inquiries", count: inquiryCount, color: colors.violet },
    { label: "Messages", count: agentMessageCount + supportReplyCount, color: colors.yellow },
    { label: "Account", count: accountCount, color: colors.red },
  ];
  const selectedProductEvents = productEvents.filter((item) =>
    (section === "overview" || section === "all" || section === "products" || section === "approval" || section === "rejection") &&
    preferences.productUpdates !== false &&
    (section !== "approval" || item.toStatus === "APPROVED") &&
    (section !== "rejection" || item.toStatus === "REJECTED"),
  );
  const selectedInquiries = inquiries.filter(() => (section === "overview" || section === "all" || section === "inquiries") && preferences.inquiryUpdates !== false);
  const events = [
    ...selectedProductEvents.map((item) => ({ id: `product-${item.id}`, type: item.toStatus === "APPROVED" ? "Product approved" : item.toStatus === "REJECTED" ? "Product rejected" : "Product update", detail: `${item.listing.title} · ${item.toStatus}${item.reason ? ` · ${item.reason}` : ""}`, date: item.createdAt, href: `/seller/records/listing/${encodeURIComponent(item.listing.publicId)}`, color: item.toStatus === "APPROVED" ? colors.green : item.toStatus === "REJECTED" ? colors.red : colors.yellow })),
    ...(section === "overview" || section === "all" || section === "payments" ? payments.filter(() => preferences.paymentUpdates !== false).map((item) => ({ id: `payment-${item.id}`, type: "Payment update", detail: `${statusLabel(item.purpose)} · RWF ${number(item.amount)} · ${statusLabel(item.status)}`, date: item.createdAt, href: `/seller/records/payment/${encodeURIComponent(item.publicId)}`, color: item.status === "COMPLETED" ? colors.green : colors.yellow })) : []),
    ...selectedInquiries.map((item) => ({ id: `inquiry-${item.id}`, type: "New customer inquiry", detail: item.listing?.title ?? "Product inquiry", date: item.createdAt, href: `/seller/records/inquiry/${encodeURIComponent(item.publicId)}`, color: colors.violet })),
    ...(section === "overview" || section === "all" || section === "agent" || section === "support" ? agentThreads.filter((item) => section === "support" ? item.authorType === "ADMIN" && preferences.supportReplies !== false : section === "agent" ? item.authorType === "AGENT" && preferences.agentUpdates !== false : item.authorType === "AGENT" ? preferences.agentUpdates !== false : preferences.supportReplies !== false).map((item) => ({ id: `message-${item.id}`, type: item.authorType === "AGENT" ? "Agent update" : "ILS reply", detail: item.thread.subject, date: item.createdAt, href: `/seller/records/support/${encodeURIComponent(item.thread.publicId)}`, color: colors.blue })) : []),
    ...(section === "overview" || section === "all" || section === "account" ? accountEvents.map((item) => ({ id: `account-${item.id}`, type: "Account update", detail: `${statusLabel(item.toStatus)}${item.reason ? ` · ${item.reason}` : ""}`, date: item.createdAt, href: "/seller/profile?section=status", color: item.toStatus === "APPROVED" ? colors.green : item.toStatus === "REJECTED" || item.toStatus === "SUSPENDED" ? colors.red : colors.yellow })) : []),
  ].sort((a, b) => b.date.getTime() - a.date.getTime());
  const currentCount = section === "approval"
    ? approvalCount
    : section === "rejection"
      ? rejectionCount
      : section === "products"
        ? productCount
        : section === "payments"
          ? paymentCount
          : section === "inquiries"
            ? inquiryCount
            : section === "agent"
              ? agentMessageCount
              : section === "support"
                ? supportReplyCount
                : section === "account"
                  ? accountCount
                  : totalNotificationCount;
  const productStatusSlices = [
    { label: "Approved", count: approvalCount, color: colors.green },
    { label: "Rejected", count: rejectionCount, color: colors.red },
    { label: "Other updates", count: otherProductCount, color: colors.yellow },
  ];
  const paymentStatusSlices = paymentStatusGroups.map((item) => ({
    label: statusLabel(item.status),
    count: preferences.paymentUpdates === false ? 0 : item._count._all,
    color: item.status === "COMPLETED" ? colors.green : item.status === "PENDING" ? colors.yellow : colors.red,
  }));
  const inquiryStatusSlices = inquiryStatusGroups.map((item) => ({
    label: statusLabel(item.status),
    count: preferences.inquiryUpdates === false ? 0 : item._count._all,
    color: item.status === "OPEN" ? colors.yellow : item.status === "ASSIGNED" ? colors.blue : colors.green,
  }));
  const messageStatusSlices = [
    { label: "Agent updates", count: agentMessageCount, color: colors.blue },
    { label: "ILS replies", count: supportReplyCount, color: colors.violet },
  ];
  const accountStatusSlices = accountStatusGroups.map((item) => ({
    label: statusLabel(item.toStatus),
    count: item._count._all,
    color: item.toStatus === "APPROVED" ? colors.green : item.toStatus === "REJECTED" || item.toStatus === "SUSPENDED" ? colors.red : colors.yellow,
  }));
  const statusSlices = overviewSections
    ? categorySlices
    : section === "products" || section === "approval" || section === "rejection"
      ? productStatusSlices
      : section === "payments"
        ? paymentStatusSlices
        : section === "inquiries"
          ? inquiryStatusSlices
          : section === "agent" || section === "support"
            ? messageStatusSlices
            : accountStatusSlices;
  const groupedMonthlyItems = monthlyActivity.map((item) => ({
    label: item.label,
    values: [
      preferences.productUpdates === false ? 0 : item.values[0],
      preferences.paymentUpdates === false ? 0 : item.values[3],
      preferences.inquiryUpdates === false ? 0 : item.values[4],
      (preferences.agentUpdates === false ? 0 : item.values[5]) + (preferences.supportReplies === false ? 0 : item.values[6]),
      item.values[7],
    ],
  }));
  const individualChart = section === "products"
    ? { title: "Product updates by month", index: 0, color: colors.blue }
    : section === "approval"
      ? { title: "Product approvals by month", index: 1, color: colors.green }
      : section === "rejection"
        ? { title: "Product rejections by month", index: 2, color: colors.red }
        : section === "payments"
          ? { title: "Payment updates by month", index: 3, color: colors.green }
          : section === "inquiries"
            ? { title: "Customer inquiries by month", index: 4, color: colors.violet }
            : section === "agent"
              ? { title: "Agent updates by month", index: 5, color: colors.blue }
              : section === "support"
                ? { title: "Support replies by month", index: 6, color: colors.yellow }
                : { title: "Account updates by month", index: 7, color: colors.red };
  const monthlyBars = monthlyActivity.map((item) => ({
    label: item.label,
    value: preferences.productUpdates === false && individualChart.index <= 2
      ? 0
      : individualChart.index === 3 && preferences.paymentUpdates === false
        ? 0
        : individualChart.index === 4 && preferences.inquiryUpdates === false
          ? 0
          : individualChart.index === 5 && preferences.agentUpdates === false
            ? 0
            : individualChart.index === 6 && preferences.supportReplies === false
              ? 0
              : item.values[individualChart.index],
    color: individualChart.color,
  }));
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <AdminStatCard icon="clock" label="Notifications in this view" tone="blue" value={currentCount} />
        <AdminStatCard icon="home" label="Product updates" tone="blue" value={productCount} />
        <AdminStatCard icon="check" label="Payment updates" tone="green" value={paymentCount} />
        <AdminStatCard icon="users" label="Customer inquiries" tone="violet" value={inquiryCount} />
        <AdminStatCard icon="agent" label="Agent / ILS messages" tone="yellow" value={agentMessageCount + supportReplyCount} />
        <AdminStatCard icon="check" label="Account updates" tone="green" value={accountCount} />
      </div>
      <div className="grid gap-5 xl:grid-cols-2">
        <SectionPanel>
          <h3 className="mb-5 text-base font-bold text-slate-900">
            {overviewSections ? "Notifications by category" : `${titleFor("notifications", section)} breakdown`}
          </h3>
          <AdminDonutChart centerLabel="updates" slices={statusSlices} />
        </SectionPanel>
        <SectionPanel>
          <h3 className="mb-2 text-base font-bold text-slate-900">
            {overviewSections ? "Monthly notification activity" : individualChart.title}
          </h3>
          <p className="mb-4 text-xs text-slate-500">Updates across the last six months.</p>
          {overviewSections ? (
            <AdminGroupedBarChart
              items={groupedMonthlyItems}
              series={[
                { label: "Products", color: colors.blue },
                { label: "Payments", color: colors.green },
                { label: "Inquiries", color: colors.violet },
                { label: "Messages", color: colors.yellow },
                { label: "Account", color: colors.red },
              ]}
            />
          ) : <AdminBarChart items={monthlyBars} />}
        </SectionPanel>
      </div>
      {events.length ? (
        <ol className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white px-5 shadow-sm">
          {events.map((item) => <li className="flex items-start gap-3 py-4" key={item.id}><span aria-hidden="true" className="mt-1.5 size-2.5 shrink-0 rounded-full" style={{ backgroundColor: item.color }} /><div className="min-w-0 flex-1"><Link className="text-sm font-semibold text-slate-800 hover:text-[#1768ac]" href={item.href}>{item.type}</Link><p className="mt-1 text-xs text-slate-500">{item.detail}</p></div><time className="shrink-0 text-[11px] text-slate-400">{dateLabel(item.date)}</time></li>)}
        </ol>
      ) : <EmptyText>No notifications in this category.</EmptyText>}
    </div>
  );
}

async function ProfileModule({ seller, section }: Props) {
  const prisma = getPrisma();
  const [profile, kyc] = await Promise.all([
    prisma.marketplaceUser.findUnique({
      where: { id: seller.id },
      select: { publicId: true, name: true, email: true, phone: true, country: true, province: true, district: true, sector: true, cell: true, village: true, latitude: true, longitude: true, profilePhotoMimeType: true, createdAt: true, sellerStatus: true },
    }),
    prisma.kycRecord.findUnique({
      where: { marketplaceUserId: seller.id },
      select: { publicId: true, status: true, legalName: true, documentType: true, country: true, reviewerNotes: true, submittedAt: true, reviewedAt: true, documents: { orderBy: { createdAt: "desc" }, select: { id: true, fileName: true, size: true, createdAt: true } } },
    }),
  ]);
  if (!profile) return <EmptyText>Seller profile could not be loaded.</EmptyText>;
  const profileInitial = {
    name: profile.name,
    email: profile.email ?? "",
    phone: profile.phone ?? "",
    country: profile.country ?? "",
    province: profile.province ?? "",
    district: profile.district ?? "",
    sector: profile.sector ?? "",
    cell: profile.cell ?? "",
    village: profile.village ?? "",
    latitude: profile.latitude,
    longitude: profile.longitude,
  };
  const contactFieldCount = [profile.name, profile.email, profile.phone].filter((value) => Boolean(value?.trim())).length;
  const addressFieldCount = [
    profile.country,
    profile.province,
    profile.district,
    profile.sector,
    profile.cell,
    profile.village,
    profile.latitude !== null && profile.longitude !== null ? "coordinates" : null,
  ].filter(Boolean).length;
  const profileFieldCount = contactFieldCount + addressFieldCount;
  const hasProfilePhoto = Boolean(profile.profilePhotoMimeType);
  const kycDocumentCount = kyc?.documents.length ?? 0;
  const profileSummary = (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <AdminStatCard icon="check" label="Seller account" tone={profile.sellerStatus === "APPROVED" ? "green" : "yellow"} value={statusLabel(profile.sellerStatus ?? "PENDING")} />
        <AdminStatCard icon="clock" label="Identity verification" tone={kyc?.status === "VERIFIED" ? "green" : "yellow"} value={statusLabel(kyc?.status ?? "PENDING")} />
        <AdminStatCard icon="users" label="Contact fields" tone="blue" value={`${contactFieldCount} / 3`} />
        <AdminStatCard icon="home" label="Address fields" tone="violet" value={`${addressFieldCount} / 7`} />
        <AdminStatCard icon="check" label="KYC documents" tone="green" value={kycDocumentCount} />
        <AdminStatCard icon="home" label="Profile photo" tone={hasProfilePhoto ? "green" : "yellow"} value={hasProfilePhoto ? "Uploaded" : "Not uploaded"} />
      </div>
      <div className="grid gap-5 xl:grid-cols-2">
        <SectionPanel>
          <h3 className="mb-2 text-base font-bold text-slate-900">Profile information on file</h3>
          <p className="mb-5 text-xs text-slate-500">Contact and address fields saved to your Seller profile.</p>
          <AdminDonutChart centerLabel="fields" slices={[
            { label: "On file", count: profileFieldCount, color: colors.blue },
            { label: "Not provided", count: 10 - profileFieldCount, color: colors.slate },
          ]} />
        </SectionPanel>
        <SectionPanel>
          <h3 className="mb-2 text-base font-bold text-slate-900">Profile details by section</h3>
          <p className="mb-5 text-xs text-slate-500">Saved contact/address fields and uploaded profile items.</p>
          <AdminBarChart items={[
            { label: "Contact", value: contactFieldCount, color: colors.blue },
            { label: "Address", value: addressFieldCount, color: colors.violet },
            { label: "KYC files", value: kycDocumentCount, color: colors.green },
            { label: "Photo", value: hasProfilePhoto ? 1 : 0, color: colors.yellow },
          ]} />
        </SectionPanel>
      </div>
    </div>
  );
  if (section === "overview") {
    const profileSections = [
      { label: "Personal Information", href: "/seller/profile?section=personal" },
      { label: "Address & Location", href: "/seller/profile?section=location" },
      { label: "Profile Photo", href: "/seller/profile?section=photo" },
      { label: "KYC Information", href: "/seller/profile?section=kyc" },
      { label: "Registration Details", href: "/seller/profile?section=registration" },
      { label: "Account Status", href: "/seller/profile?section=status" },
    ];
    return (
      <div className="space-y-5">
        {profileSummary}
        <SectionPanel>
          <h3 className="mb-4 text-base font-bold text-slate-900">Profile sections</h3>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {profileSections.map((item) => (
              <Link className="rounded-xl border border-slate-200 bg-white p-4 text-sm font-semibold text-[#1768ac] shadow-sm transition hover:border-blue-200 hover:bg-blue-50" href={item.href} key={item.href}>
                {item.label}
              </Link>
            ))}
          </div>
        </SectionPanel>
      </div>
    );
  }
  if (section === "personal" || section === "location") {
    return (
      <div className="space-y-5">
        {profileSummary}
        <SellerProfileForm initial={profileInitial} section={section} />
      </div>
    );
  }
  if (section === "photo") {
    return (
      <div className="space-y-5">
        {profileSummary}
        <SellerProfilePhotoUpload initialUrl={hasProfilePhoto ? "/api/seller/profile-photo" : null} />
      </div>
    );
  }
  if (section === "kyc") {
    return (
      <div className="space-y-5">
        {profileSummary}
        <SectionPanel>
          <h3 className="text-base font-bold text-slate-900">Identity verification</h3>
          <dl className="mt-4 grid gap-3 sm:grid-cols-2">
            {[["KYC ID", kyc?.publicId ?? "Not submitted"], ["Status", statusLabel(kyc?.status ?? "PENDING")], ["Legal name", kyc?.legalName ?? profile.name], ["Document type", kyc?.documentType ?? "Not provided"], ["Country", kyc?.country ?? profile.country ?? "Not provided"], ["Submitted", kyc ? dateLabel(kyc.submittedAt) : "Not submitted"], ["Review date", kyc?.reviewedAt ? dateLabel(kyc.reviewedAt) : "Not reviewed"], ["Review notes", kyc?.reviewerNotes ?? "No review note"]].map(([label, value]) => <div className="rounded-lg bg-slate-50 p-3" key={label}><dt className="text-xs text-slate-500">{label}</dt><dd className="mt-1 break-words text-sm font-semibold text-slate-800">{value}</dd></div>)}
          </dl>
          {kyc?.documents.length ? <ul className="mt-4 divide-y divide-slate-100">{kyc.documents.map((doc) => <li className="flex justify-between gap-3 py-3 text-sm" key={doc.id}><span className="truncate font-medium text-slate-700">{doc.fileName}</span><span className="shrink-0 text-xs text-slate-500">{(doc.size / 1024).toFixed(0)} KB · {dateLabel(doc.createdAt)}</span></li>)}</ul> : <p className="mt-4 text-sm text-slate-500">No identity documents submitted.</p>}
        </SectionPanel>
        <KycUploadForm isLocked={kyc?.status === "VERIFIED" || kyc?.status === "BLOCKED"} />
      </div>
    );
  }
  if (section === "registration") return <div className="space-y-5">{profileSummary}<SectionPanel><h3 className="text-base font-bold text-slate-900">Registration details</h3><dl className="mt-4 grid gap-3 sm:grid-cols-2">{[["Seller ID", profile.publicId], ["Role", "Seller"], ["Registered", dateLabel(profile.createdAt)], ["Email", profile.email ?? "Not provided"], ["KYC status", statusLabel(kyc?.status ?? "PENDING")]].map(([label, value]) => <div className="rounded-lg bg-slate-50 p-3" key={label}><dt className="text-xs text-slate-500">{label}</dt><dd className="mt-1 break-words text-sm font-semibold text-slate-800">{value}</dd></div>)}</dl></SectionPanel></div>;
  if (section === "status") return <div className="space-y-5">{profileSummary}<SectionPanel><h3 className="text-base font-bold text-slate-900">Account status</h3><p className="mt-2 text-sm text-slate-600">Seller account: {statusLabel(profile.sellerStatus ?? "PENDING")} · Identity verification: {statusLabel(kyc?.status ?? "PENDING")}</p></SectionPanel></div>;
  return null;
}

async function SettingsModule({ seller, section }: Props) {
  const prisma = getPrisma();
  if (section === "account") return <SectionPanel><h3 className="text-base font-bold text-slate-900">Account settings</h3><p className="mt-1 text-sm text-slate-500">Update contact information in My Profile. Email and identity fields are protected and must be verified by ILS.</p><Link className="mt-4 inline-flex rounded-lg bg-[#073b70] px-4 py-2.5 text-sm font-semibold text-white" href="/seller/profile?section=personal">Open profile settings</Link></SectionPanel>;
  if (section === "security") return <div className="space-y-5"><SellerPasswordForm /><SectionPanel><h3 className="text-base font-bold text-slate-900">Two-factor authentication</h3><p className="mt-2 text-sm text-slate-600">Two-factor enrollment is not currently enabled for Seller accounts. Password updates and active-session controls are available here.</p></SectionPanel></div>;
  if (section === "preferences") {
    const account = await prisma.marketplaceUser.findUnique({ where: { id: seller.id }, select: { notificationPreferences: true } });
    const initial = readNotificationPreferences(account?.notificationPreferences);
    return <SellerNotificationPreferencesForm initial={initial} />;
  }
  if (section === "sessions") {
    const token = (await cookies()).get(MARKETPLACE_SESSION_COOKIE)?.value;
    const tokenHash = token && /^[\da-f]{64}$/i.test(token) ? hashSessionToken(token) : "";
    const sessions = await prisma.marketplaceUserSession.findMany({
      where: { userId: seller.id, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: "desc" },
      take: 20,
      select: { id: true, tokenHash: true, createdAt: true },
    });
    return <SellerSessionList sessions={sessions.map((item) => ({ id: item.id, createdAt: item.createdAt.toISOString(), current: item.tokenHash === tokenHash }))} />;
  }
  return <SectionPanel><h3 className="text-base font-bold text-slate-900">Privacy and account safety</h3><ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-slate-600"><li>Your dashboard only shows products registered to your account.</li><li>Customer contact information is hidden from Seller views.</li><li>Identity documents are private and available only to authorized ILS reviewers.</li><li>Use a unique password and end sessions you no longer recognize.</li></ul></SectionPanel>;
}

export default async function SellerModuleContent(props: Props) {
  const title = titleFor(props.module, props.section);
  if (props.module === "agent") return <AgentModule {...props} />;
  if (props.module === "messages") return <MessagesModule {...props} />;
  if (props.module === "balance") return <BalanceModule {...props} />;
  if (props.module === "support") return <SupportModule {...props} />;
  if (props.module === "notifications") return <NotificationsModule {...props} />;
  if (props.module === "profile") return <ProfileModule {...props} />;
  if (props.module === "settings") return <SettingsModule {...props} />;
  return <SellerSectionHeading title={title} />;
}

import AdminShell from "./admin-shell";
import AdminStatCard from "./admin-stat-card";
import { AdminBarChart, AdminDonutChart, type DonutSlice } from "./admin-charts";
import ViewRecordLink from "./view-record-link";
import { getPrisma } from "@/lib/prisma";
import {
  findMongoSupportMessageThreadIds,
  findMongoSupportThreads,
  getMongoSupportThreadSummaries,
} from "@/lib/mongo-support";

type MessagesSection =
  | "overview"
  | "all"
  | "client"
  | "seller"
  | "agent"
  | "customer"
  | "support"
  | "seller-support"
  | "agent-support"
  | "customer-support"
  | "open"
  | "in-progress"
  | "resolved";

type SearchParams = {
  q?: string;
  section?: string;
};

type MessagesSupportManagementProps = {
  adminName: string;
  searchParams: SearchParams;
};

type ConversationRow = {
  id: string;
  subject: string;
  sender: string;
  contact: string;
  channel: string;
  message: string;
  listing: string;
  assignedAdmin: string;
  status: string;
  updatedAt: Date;
};

const sections = [
  "overview",
  "all",
  "client",
  "seller",
  "agent",
  "customer",
  "support",
  "seller-support",
  "agent-support",
  "customer-support",
  "open",
  "in-progress",
  "resolved",
] as const satisfies readonly MessagesSection[];

const sectionTitles: Record<MessagesSection, string> = {
  overview: "Support Overview",
  all: "All Messages & Support",
  client: "Client Messages",
  seller: "Seller Messages",
  agent: "Agent Messages",
  customer: "Customer Messages",
  support: "Support Requests",
  "seller-support": "Seller Support",
  "agent-support": "Agent Support",
  "customer-support": "Customer Support",
  open: "Open Conversations",
  "in-progress": "In Progress",
  resolved: "Resolved Conversations",
};

const channels = ["GUEST", "SELLER", "AGENT", "CUSTOMER", "DIRECT"] as const;
const channelLabels: Record<(typeof channels)[number], string> = {
  GUEST: "Website guests",
  SELLER: "Sellers",
  AGENT: "Agents",
  CUSTOMER: "Customers",
  DIRECT: "WhatsApp",
};
const channelColors: Record<(typeof channels)[number], string> = {
  GUEST: "#1768ac",
  SELLER: "#80c813",
  AGENT: "#8b5cf6",
  CUSTOMER: "#f2cb19",
  DIRECT: "#128c7e",
};
const statuses = ["OPEN", "IN_PROGRESS", "RESOLVED"] as const;
const statusLabels: Record<(typeof statuses)[number], string> = {
  OPEN: "Open",
  IN_PROGRESS: "In progress",
  RESOLVED: "Resolved",
};
const statusColors: Record<(typeof statuses)[number], string> = {
  OPEN: "#f2cb19",
  IN_PROGRESS: "#1768ac",
  RESOLVED: "#80c813",
};

function isMessagesSection(value: string | undefined): value is MessagesSection {
  return sections.some((section) => section === value);
}

function formatDateTime(value: Date) {
  return new Intl.DateTimeFormat("en-RW", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Africa/Kigali",
  }).format(value);
}

function statusStyle(status: string) {
  if (status === "OPEN") return "bg-amber-50 text-amber-800";
  if (status === "IN_PROGRESS") return "bg-blue-50 text-blue-800";
  return "bg-emerald-50 text-emerald-800";
}

function SearchForm({
  query,
  section,
}: {
  query: string;
  section: MessagesSection;
}) {
  return (
    <form action="" className="mb-5 flex flex-wrap gap-2" method="get">
      <input name="section" type="hidden" value={section} />
      <label className="sr-only" htmlFor="messages-search">
        Search conversations
      </label>
      <input
        className="h-10 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none focus:border-[#1768ac] focus:ring-4 focus:ring-blue-100 sm:max-w-md"
        defaultValue={query}
        id="messages-search"
        maxLength={100}
        name="q"
        placeholder="Search subject, sender, listing, or message"
        type="search"
      />
      <button
        className="h-10 rounded-lg bg-[#073b70] px-4 text-sm font-semibold text-white hover:bg-[#0b4d8c]"
        type="submit"
      >
        Search
      </button>
    </form>
  );
}

function ConversationTable({ rows }: { rows: ConversationRow[] }) {
  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
        <h3 className="text-base font-bold text-slate-900">
          Conversation inbox
        </h3>
        <span className="text-sm text-slate-500">
          {rows.length.toLocaleString()} conversations
        </span>
      </div>
      {rows.length ? (
        <div className="overflow-x-auto">
          <table className="admin-data-table w-full min-w-[1120px] text-left">
            <thead className="bg-[#f3f7fc] text-xs font-bold uppercase tracking-[0.08em] text-slate-500">
              <tr>
                <th className="px-4 py-3">Subject / Sender</th>
                <th className="px-4 py-3">Phone / Email</th>
                <th className="px-4 py-3">Latest message</th>
                <th className="px-4 py-3">Listing ID</th>
                <th className="px-4 py-3">Assigned staff</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Updated</th>
                <th className="px-4 py-3">Conversation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((row) => (
                <tr className="align-top hover:bg-blue-50/40" key={row.id}>
                  <td className="px-4 py-3">
                    <span className="block max-w-[220px] truncate text-sm font-semibold text-slate-800">
                      {row.subject}
                    </span>
                    <span className="mt-1 block text-xs text-slate-600">
                      {row.sender} · {row.channel}
                    </span>
                    <span className="font-mono text-[10px] text-slate-400">
                      {row.id}
                    </span>
                  </td>
                  <td className="max-w-[200px] px-4 py-3 text-sm text-slate-600">
                    {row.contact}
                  </td>
                  <td className="max-w-[360px] px-4 py-3 text-sm text-slate-600">
                    <span className="line-clamp-3 break-words">{row.message}</span>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-600">
                    {row.listing}
                  </td>
                  <td className="px-4 py-3 text-sm text-slate-600">
                    {row.assignedAdmin}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${statusStyle(row.status)}`}
                    >
                      {statusLabels[row.status as (typeof statuses)[number]] ??
                        row.status}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-sm text-slate-500">
                    {formatDateTime(row.updatedAt)}
                  </td>
                  <td className="px-4 py-3">
                    <ViewRecordLink
                      href={`/admin/messages/${encodeURIComponent(row.id)}`}
                      label="support conversation"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="px-5 py-12 text-center text-sm text-slate-500">
          No conversations match this view.
        </p>
      )}
    </section>
  );
}

export default async function MessagesSupportManagement({
  adminName,
  searchParams,
}: MessagesSupportManagementProps) {
  const section = isMessagesSection(searchParams.section)
    ? searchParams.section
    : "all";
  const query = searchParams.q?.trim().slice(0, 100) ?? "";
  const prisma = getPrisma();
  const channelForSection = {
    client: "GUEST",
    seller: "SELLER",
    agent: "AGENT",
    customer: "CUSTOMER",
    "seller-support": "SELLER",
    "agent-support": "AGENT",
    "customer-support": "CUSTOMER",
  } as const;
  const now = new Date();
  const chartStart = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5, 1),
  );
  const chartEnd = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1),
  );

  const allThreads = await findMongoSupportThreads({}, { limit: 10_000 });
  const threadIds = allThreads.map((thread) => thread.id);
  const [users, agents, admins, listings, summaries, matchingMessageIds] =
    await Promise.all([
      prisma.marketplaceUser.findMany({
        where: {
          id: {
            in: [...new Set(allThreads.flatMap((thread) =>
              [thread.customerId, thread.sellerId].filter((id): id is string => Boolean(id)),
            ))],
          },
        },
        select: { id: true, name: true, email: true, phone: true },
      }),
      prisma.agent.findMany({
        where: { id: { in: [...new Set(allThreads.flatMap((thread) => thread.agentId ? [thread.agentId] : []))] } },
        select: { id: true, name: true, email: true, phone: true },
      }),
      prisma.adminUser.findMany({
        where: { id: { in: [...new Set(allThreads.flatMap((thread) => thread.assignedAdminId ? [thread.assignedAdminId] : []))] } },
        select: { id: true, name: true },
      }),
      prisma.listing.findMany({
        where: { id: { in: [...new Set(allThreads.flatMap((thread) => thread.listingId ? [thread.listingId] : []))] } },
        select: { id: true, title: true },
      }),
      getMongoSupportThreadSummaries(threadIds),
      query ? findMongoSupportMessageThreadIds(query) : Promise.resolve([]),
    ]);
  const usersById = new Map(users.map((user) => [user.id, user]));
  const agentsById = new Map(agents.map((agent) => [agent.id, agent]));
  const adminsById = new Map(admins.map((admin) => [admin.id, admin]));
  const listingsById = new Map(listings.map((listing) => [listing.id, listing]));
  const messageMatches = new Set(
    matchingMessageIds.filter((id): id is string => typeof id === "string"),
  );
  const channelFilter = channelForSection[section as keyof typeof channelForSection];
  const openSupportOnly =
    section === "support" ||
    section === "seller-support" ||
    section === "agent-support" ||
    section === "customer-support";
  const filteredThreads = allThreads.filter((thread) => {
    if (channelFilter && thread.channel !== channelFilter) return false;
    if (openSupportOnly && thread.status !== "OPEN" && thread.status !== "IN_PROGRESS") return false;
    if (section === "open" && thread.status !== "OPEN") return false;
    if (section === "in-progress" && thread.status !== "IN_PROGRESS") return false;
    if (section === "resolved" && thread.status !== "RESOLVED") return false;
    if (!query) return true;
    const user = thread.customerId
      ? usersById.get(thread.customerId)
      : thread.sellerId
        ? usersById.get(thread.sellerId)
        : null;
    const agent = thread.agentId ? agentsById.get(thread.agentId) : null;
    const listing = thread.listingId ? listingsById.get(thread.listingId) : null;
    const searchable = [
      thread.id,
      thread.subject,
      thread.guestName,
      thread.guestEmail,
      thread.guestPhone,
      thread.listingId,
      user?.name,
      user?.email,
      user?.phone,
      agent?.name,
      agent?.email,
      agent?.phone,
      listing?.title,
    ].filter(Boolean).join(" ").toLocaleLowerCase();
    return searchable.includes(query.toLocaleLowerCase()) || messageMatches.has(thread.id);
  });
  const total = allThreads.length;
  const unassigned = allThreads.filter((thread) => !thread.assignedAdminId).length;
  const statusGroups = statuses.map((status) => ({
    status,
    _count: { _all: allThreads.filter((thread) => thread.status === status).length },
  }));
  const channelGroups = channels.map((channel) => ({
    channel,
    _count: { _all: allThreads.filter((thread) => thread.channel === channel).length },
  }));
  const threads = filteredThreads.slice(0, section === "overview" ? 8 : 50);
  const monthlyCounts = allThreads
    .filter((thread) => thread.createdAt >= chartStart && thread.createdAt < chartEnd)
    .reduce((counts, thread) => {
      const month = new Date(Date.UTC(thread.createdAt.getUTCFullYear(), thread.createdAt.getUTCMonth(), 1))
        .toISOString()
        .slice(0, 7);
      counts.set(month, (counts.get(month) ?? 0) + 1);
      return counts;
    }, new Map<string, number>());

  const countForStatus = (status: (typeof statuses)[number]) =>
    statusGroups.find((group) => group.status === status)?._count._all ?? 0;
  const statusSlices: DonutSlice[] = statuses.map((status) => ({
    label: statusLabels[status],
    count: countForStatus(status),
    color: statusColors[status],
  }));
  const channelSlices: DonutSlice[] = channels.map((channel) => ({
    label: channelLabels[channel],
    count:
      channelGroups.find((group) => group.channel === channel)?._count._all ??
      0,
    color: channelColors[channel],
  }));
  const monthFormatter = new Intl.DateTimeFormat("en-RW", {
    month: "short",
    timeZone: "UTC",
  });
  const monthlyItems = Array.from({ length: 6 }, (_, index) => {
    const month = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5 + index, 1),
    );
    return {
      label: monthFormatter.format(month),
      value: monthlyCounts.get(month.toISOString().slice(0, 7)) ?? 0,
      color: "#1768ac",
    };
  });

  const rows: ConversationRow[] = threads.map((thread) => {
    const channelLabel = channels.find((channel) => channel === thread.channel);
    const customer = thread.customerId ? usersById.get(thread.customerId) : null;
    const seller = thread.sellerId ? usersById.get(thread.sellerId) : null;
    const agent = thread.agentId ? agentsById.get(thread.agentId) : null;
    const assignedAdmin = thread.assignedAdminId ? adminsById.get(thread.assignedAdminId) : null;
    const latestMessage = summaries.get(thread.id)?.latestMessage;
    const sender =
      thread.guestName ??
      customer?.name ??
      seller?.name ??
      agent?.name ??
      "Unknown sender";
    const email =
      thread.guestEmail ??
      customer?.email ??
      seller?.email ??
      agent?.email;
    const phone =
      thread.guestPhone ??
      customer?.phone ??
      seller?.phone ??
      agent?.phone;
    return {
      id: thread.id,
      subject: thread.subject,
      sender,
      contact: [phone, email].filter(Boolean).join(" · ") || "Not provided",
      channel: channelLabel ? channelLabels[channelLabel] : thread.channel,
      message: latestMessage ?? "No messages in this conversation.",
      listing: thread.listingId
        ? listingsById.get(thread.listingId)?.title ?? thread.listingId
        : "—",
      assignedAdmin: assignedAdmin?.name ?? "Unassigned",
      status: thread.status,
      updatedAt: thread.updatedAt,
    };
  });

  const descriptions: Record<MessagesSection, string> = {
    overview:
      "Monitor incoming messages, active support requests, staff assignments, and response activity.",
    all: "Search and manage conversations from website visitors, sellers, agents, and customers.",
    client: "Messages submitted by website visitors who are not signed in.",
    seller: "All conversations connected to seller accounts.",
    agent: "All conversations connected to agent accounts.",
    customer: "All conversations connected to signed-in customer accounts.",
    support:
      "Unresolved support requests across guest, seller, agent, and customer channels.",
    "seller-support":
      "Open and in-progress support conversations from sellers.",
    "agent-support": "Open and in-progress support conversations from agents.",
    "customer-support":
      "Open and in-progress support conversations from customers.",
    open: "Conversations awaiting their first response or review.",
    "in-progress": "Conversations currently being handled by support staff.",
    resolved: "Conversations marked resolved, available for review.",
  };
  const cards = [
    {
      label: "Total conversations",
      value: total,
      icon: "home" as const,
      tone: "blue" as const,
    },
    {
      label: "Open",
      value: countForStatus("OPEN"),
      icon: "clock" as const,
      tone: "yellow" as const,
    },
    {
      label: "In progress",
      value: countForStatus("IN_PROGRESS"),
      icon: "agent" as const,
      tone: "blue" as const,
    },
    {
      label: "Resolved",
      value: countForStatus("RESOLVED"),
      icon: "check" as const,
      tone: "green" as const,
    },
    {
      label: "Unassigned",
      value: unassigned,
      icon: "users" as const,
      tone: "violet" as const,
    },
  ];

  return (
    <AdminShell
      active="messages"
      currentSubsection={section}
      adminName={adminName}
      breadcrumb="ILS Admin / Messages & Support"
      title="Messages & Support"
    >
      <div className="mb-5">
        <h2 className="text-xl font-bold text-slate-900">
          {sectionTitles[section]}
        </h2>
        <p className="mt-1 max-w-3xl text-sm text-slate-500">
          {descriptions[section]}
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {cards.map((card) => (
          <AdminStatCard {...card} key={card.label} />
        ))}
      </div>

      {section === "overview" ? (
        <div className="mt-6 grid gap-5 xl:grid-cols-2">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <h3 className="mb-5 text-base font-bold text-slate-900">
              Conversation status
            </h3>
            <AdminDonutChart centerLabel="threads" slices={statusSlices} />
          </section>
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <h3 className="mb-5 text-base font-bold text-slate-900">
              Messages by sender type
            </h3>
            <AdminDonutChart centerLabel="threads" slices={channelSlices} />
          </section>
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 xl:col-span-2">
            <div className="mb-5">
              <h3 className="text-base font-bold text-slate-900">
                New conversations by month
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                Incoming messages and support requests over the last six months
              </p>
            </div>
            <AdminBarChart items={monthlyItems} />
          </section>
        </div>
      ) : null}

      <section className="mt-6">
        <SearchForm query={query} section={section} />
        <ConversationTable rows={rows} />
      </section>
    </AdminShell>
  );
}

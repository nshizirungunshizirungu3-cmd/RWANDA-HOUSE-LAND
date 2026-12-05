import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import AdminShell from "../../admin-shell";
import AdminRecordHeader from "../../admin-record-header";
import RecordPdfActions from "../../record-pdf-actions";
import SupportThreadActions from "../../support-thread-actions";
import { getAdminSession } from "@/lib/admin-auth";
import { hasAdminPermission, type AdminPermissionKey } from "@/lib/admin-permissions";
import { getPrisma } from "@/lib/prisma";
import {
  findMongoSupportMessages,
  findMongoSupportThread,
  listMongoSupportAttachments,
} from "@/lib/mongo-support";

type Props = { params: Promise<{ module: string; recordId: string }> };
type RecordField = { label: string; value: string };

const modulePermissions: Record<string, AdminPermissionKey> = {
  customers: "customers.manage",
  payments: "payments.manage",
  transactions: "payments.manage",
  messages: "messages.manage",
  staff: "staff.manage",
  settings: "settings.manage",
  audit: "audit.view",
};

function formatDate(value: Date | null) {
  if (!value) return "Not provided";
  return new Intl.DateTimeFormat("en-RW", {
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Africa/Kigali",
  }).format(value);
}

export default async function AdminModuleRecordPage({ params }: Props) {
  const admin = await getAdminSession();
  if (!admin) redirect("/admin/login");
  const { module, recordId } = await params;
  const permission = modulePermissions[module];
  if (!permission || !(await hasAdminPermission(admin.id, permission))) {
    notFound();
  }

  const prisma = getPrisma();
  let title = "";
  let recordType = "";
  let recordPublicId = recordId;
  let status = "Recorded";
  let fields: RecordField[] = [];
  let supportStatus: string | null = null;
  let supportAssignedAdminId: string | null = null;
  let supportStaff: { id: string; name: string }[] = [];
  let supportAttachments: {
    id: string;
    fileName: string;
    size: number;
    createdAt: Date;
  }[] = [];

  if (module === "customers") {
    const customer = await prisma.marketplaceUser.findFirst({
      where: { id: recordId, role: "CUSTOMER" },
      select: {
        id: true,
        publicId: true,
        name: true,
        email: true,
        phone: true,
        country: true,
        province: true,
        district: true,
        sector: true,
        cell: true,
        village: true,
        isActive: true,
        createdAt: true,
        _count: { select: { customerInquiries: true, transactionsAsCustomer: true } },
      },
    });
    if (!customer) notFound();
    title = customer.name;
    recordType = "Customer";
    recordPublicId = customer.publicId;
    status = customer.isActive ? "Active" : "Inactive";
    fields = [
      { label: "Customer ID", value: customer.publicId },
      { label: "Email", value: customer.email ?? "Not provided" },
      { label: "Phone", value: customer.phone ?? "Not provided" },
      {
        label: "Location",
        value:
          [customer.village, customer.cell, customer.sector, customer.district, customer.province, customer.country]
            .filter(Boolean)
            .join(", ") || "Not provided",
      },
      { label: "Inquiries", value: String(customer._count.customerInquiries) },
      { label: "Transactions", value: String(customer._count.transactionsAsCustomer) },
      { label: "Registered", value: formatDate(customer.createdAt) },
    ];
  } else if (module === "payments") {
    const payment = await prisma.payment.findUnique({
      where: { id: recordId },
      select: {
        id: true,
        publicId: true,
        amount: true,
        currency: true,
        purpose: true,
        method: true,
        status: true,
        reference: true,
        notes: true,
        paidAt: true,
        createdAt: true,
        payer: { select: { name: true } },
        listing: { select: { title: true } },
        transaction: { select: { id: true, publicId: true } },
        recordedByAdmin: { select: { name: true } },
      },
    });
    if (!payment) notFound();
    title = `RWF ${Number(payment.amount).toLocaleString("en-RW")}`;
    recordType = "Payment";
    recordPublicId = payment.publicId;
    status = payment.status.replaceAll("_", " ");
    fields = [
      { label: "Payment ID", value: payment.publicId },
      { label: "Purpose", value: payment.purpose.replaceAll("_", " ") },
      { label: "Method", value: payment.method.replaceAll("_", " ") },
      { label: "Status", value: status },
      { label: "Payer", value: payment.payer?.name ?? "Not linked" },
      { label: "Listing", value: payment.listing?.title ?? "Not linked" },
      { label: "Transaction", value: payment.transaction?.publicId ?? "Not linked" },
      { label: "Reference", value: payment.reference ?? "Not provided" },
      { label: "Notes", value: payment.notes ?? "Not provided" },
      { label: "Recorded by", value: payment.recordedByAdmin?.name ?? "Not provided" },
      { label: "Paid at", value: formatDate(payment.paidAt) },
      { label: "Created", value: formatDate(payment.createdAt) },
    ];
  } else if (module === "messages") {
    const [thread, messageDocuments, attachments, availableSupportStaff] = await Promise.all([
      findMongoSupportThread(recordId),
      findMongoSupportMessages({ threadId: recordId }, 10_000),
      listMongoSupportAttachments(recordId),
      prisma.adminUser.findMany({
        where: {
          OR: [
            { id: admin.id },
            {
              roles: {
                some: {
                  role: {
                    permissions: {
                      some: { permission: { key: "messages.manage" } },
                    },
                  },
                },
              },
            },
          ],
        },
        orderBy: { name: "asc" },
        select: { id: true, name: true },
      }),
    ]);
    if (!thread) notFound();
    const marketplaceUserIds = [thread.customerId, thread.sellerId]
      .filter((id): id is string => Boolean(id));
    const agentIds = [thread.agentId, ...messageDocuments.map((message) => message.agentId)]
      .filter((id): id is string => Boolean(id));
    const adminIds = [
      thread.assignedAdminId,
      ...messageDocuments.map((message) => message.adminId),
    ].filter((id): id is string => Boolean(id));
    const [marketplaceUsers, agents, listing, adminUsers] = await Promise.all([
      marketplaceUserIds.length
        ? prisma.marketplaceUser.findMany({
            where: { id: { in: marketplaceUserIds } },
            select: { id: true, name: true, email: true, phone: true },
          })
        : [],
      agentIds.length
        ? prisma.agent.findMany({
            where: { id: { in: [...new Set(agentIds)] } },
            select: { id: true, name: true, email: true, phone: true },
          })
        : [],
      thread.listingId
        ? prisma.listing.findUnique({
            where: { id: thread.listingId },
            select: { id: true, publicId: true, title: true },
          })
        : null,
      adminIds.length
        ? prisma.adminUser.findMany({
            where: { id: { in: [...new Set(adminIds)] } },
            select: { id: true, name: true },
          })
        : [],
    ]);
    const marketplaceUsersById = new Map(
      marketplaceUsers.map((user) => [user.id, user]),
    );
    const agentsById = new Map(agents.map((agent) => [agent.id, agent]));
    const adminUsersById = new Map(adminUsers.map((user) => [user.id, user]));
    const customer = thread.customerId
      ? marketplaceUsersById.get(thread.customerId)
      : null;
    const seller = thread.sellerId
      ? marketplaceUsersById.get(thread.sellerId)
      : null;
    const agent = thread.agentId ? agentsById.get(thread.agentId) : null;
    const assignedAdmin = thread.assignedAdminId
      ? adminUsersById.get(thread.assignedAdminId)
      : null;
    const messages = messageDocuments.reverse().map((message) => ({
      ...message,
      admin: message.adminId ? adminUsersById.get(message.adminId) : null,
      marketplaceUser: message.marketplaceUserId
        ? marketplaceUsersById.get(message.marketplaceUserId)
        : null,
      agent: message.agentId ? agentsById.get(message.agentId) : null,
    }));
    supportStaff = availableSupportStaff;
    title = thread.subject;
    recordType = "Support conversation";
    recordPublicId = thread.publicId;
    status = thread.status.replaceAll("_", " ");
    supportStatus = thread.status;
    supportAssignedAdminId = thread.assignedAdminId;
    supportAttachments = attachments;
    fields = [
      { label: "Thread ID", value: thread.publicId },
      { label: "Channel", value: thread.channel },
      {
        label: "Sender",
        value:
          thread.guestName ??
          customer?.name ??
          seller?.name ??
          agent?.name ??
          "Account holder",
      },
      {
        label: "Email",
        value:
          thread.guestEmail ??
          customer?.email ??
          seller?.email ??
          agent?.email ??
          "Not provided",
      },
      {
        label: "Phone",
        value:
          thread.guestPhone ??
          customer?.phone ??
          seller?.phone ??
          agent?.phone ??
          "Not provided",
      },
      { label: "Listing", value: listing ? `${listing.title} · ${listing.publicId}` : "Not linked" },
      { label: "Assigned support staff", value: assignedAdmin?.name ?? "Unassigned" },
      { label: "Opened", value: formatDate(thread.createdAt) },
      { label: "Last updated", value: formatDate(thread.updatedAt) },
      {
        label: "Attachments",
        value:
          attachments.map((attachment) => attachment.fileName).join("\n") ||
          "No files attached",
      },
      {
        label: "Conversation",
        value:
          messages
            .map((message) => {
              const author =
                message.admin?.name ??
                message.marketplaceUser?.name ??
                message.agent?.name ??
                message.guestName ??
                message.authorType;
              const delivery =
                message.authorType === "ADMIN"
                  ? ` · Email ${message.emailStatus}`
                  : "";
              const emailError = message.emailError
                ? `\nDelivery note: ${message.emailError}`
                : "";
              return `${author} · ${formatDate(message.createdAt)}${delivery}\n${message.body}${emailError}`;
            })
            .join("\n\n") || "No messages",
      },
    ];
  } else if (module === "transactions") {
    const transaction = await prisma.propertyTransaction.findUnique({
      where: { id: recordId },
      select: {
        id: true,
        publicId: true,
        amount: true,
        transactionType: true,
        status: true,
        platformFeeRate: true,
        platformFee: true,
        commissionRate: true,
        commissionAmount: true,
        commissionBasis: true,
        createdAt: true,
        completedAt: true,
        completionNotes: true,
        listing: { select: { title: true } },
        seller: { select: { name: true } },
        agent: { select: { name: true } },
        customer: { select: { name: true } },
        completedByAdmin: { select: { name: true } },
      },
    });
    if (!transaction) notFound();
    title = transaction.listing.title;
    recordType = "Property transaction";
    recordPublicId = transaction.publicId;
    status = transaction.status.replaceAll("_", " ");
    fields = [
      { label: "Transaction ID", value: transaction.publicId },
      { label: "Type", value: transaction.transactionType === "SALE" ? "Sale" : "Rental" },
      { label: "Status", value: status },
      { label: "Agreement amount", value: `RWF ${Number(transaction.amount).toLocaleString("en-RW")}` },
      { label: "Platform fee rate", value: `${transaction.platformFeeRate}%` },
      { label: "Platform fee", value: `RWF ${Number(transaction.platformFee).toLocaleString("en-RW")}` },
      { label: "Seller", value: transaction.seller?.name ?? "Not linked" },
      { label: "Agent", value: transaction.agent?.name ?? "Not assigned" },
      { label: "Customer", value: transaction.customer?.name ?? "Not linked" },
      { label: "Agent commission", value: transaction.commissionAmount ? `RWF ${Number(transaction.commissionAmount).toLocaleString("en-RW")}` : "Not configured" },
      { label: "Commission basis", value: transaction.commissionBasis ?? "Not configured" },
      { label: "Created", value: formatDate(transaction.createdAt) },
      { label: "Completed", value: formatDate(transaction.completedAt) },
      { label: "Completion notes", value: transaction.completionNotes ?? "Not provided" },
      { label: "Completed by", value: transaction.completedByAdmin?.name ?? "Not completed" },
    ];
  } else if (module === "staff") {
    const account = await prisma.adminUser.findUnique({
      where: { id: recordId },
      select: {
        id: true,
        publicId: true,
        name: true,
        email: true,
        phone: true,
        createdAt: true,
        roles: {
          select: {
            role: {
              select: {
                name: true,
                permissions: {
                  select: { permission: { select: { key: true } } },
                },
              },
            },
          },
        },
      },
    });
    if (!account) notFound();
    title = account.name;
    recordType = "Admin account";
    recordPublicId = account.publicId;
    fields = [
      { label: "Admin ID", value: account.publicId },
      { label: "Email", value: account.email },
      { label: "Phone", value: account.phone ?? "Not provided" },
      {
        label: "Roles",
        value: account.roles.map(({ role }) => role.name).join(", ") || "No role assigned",
      },
      {
        label: "Permissions",
        value:
          account.roles
            .flatMap(({ role }) => role.permissions.map(({ permission: item }) => item.key))
            .join(", ") || "No permissions assigned",
      },
      { label: "Created", value: formatDate(account.createdAt) },
    ];
  } else if (module === "settings") {
    const setting = await prisma.systemSetting.findUnique({
      where: { key: recordId },
      select: { key: true, value: true, updatedAt: true },
    });
    if (!setting) notFound();
    title = setting.key.replaceAll("_", " ");
    recordType = "System setting";
    fields = [
      { label: "Setting key", value: setting.key },
      { label: "Value", value: setting.value || "Not configured" },
      { label: "Last updated", value: formatDate(setting.updatedAt) },
    ];
  } else {
    const event = await prisma.adminAuditEvent.findUnique({
      where: { id: recordId },
      select: {
        id: true,
        publicId: true,
        action: true,
        resourceType: true,
        resourceId: true,
        actorName: true,
        details: true,
        ipAddress: true,
        userAgent: true,
        createdAt: true,
      },
    });
    if (!event) notFound();
    title = event.action.replaceAll("_", " ");
    recordType = "Audit event";
    recordPublicId = event.publicId;
    fields = [
      { label: "Event ID", value: event.publicId },
      { label: "Actor", value: event.actorName ?? "Not recorded" },
      { label: "Resource", value: `${event.resourceType}${event.resourceId ? ` · ${event.resourceId}` : ""}` },
      { label: "Details", value: event.details ? JSON.stringify(event.details, null, 2) : "Not provided" },
      { label: "IP address", value: event.ipAddress ?? "Not recorded" },
      { label: "Device", value: event.userAgent ?? "Not recorded" },
      { label: "Time", value: formatDate(event.createdAt) },
    ];
  }

  return (
    <AdminShell
      active={module === "transactions" ? "payments" : module as "customers" | "payments" | "messages" | "staff" | "settings" | "audit"}
      currentSubsection="all"
      adminName={admin.name}
      breadcrumb={`ILS Admin / ${recordType}`}
      title={`${recordType} Record`}
    >
      <div className="mx-auto max-w-5xl">
        <Link
          className="inline-flex rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
          href={`/admin/${module}`}
        >
          Back to {recordType.toLowerCase()}s
        </Link>
        <AdminRecordHeader
          recordId={recordPublicId}
          recordType={recordType}
          status={status}
          statusClass="bg-blue-50 text-blue-800"
          title={title}
        />
        <article className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
          <dl className="grid gap-x-6 gap-y-5 sm:grid-cols-2">
            {fields.map((field) => (
              <div className={field.value.includes("\n") ? "sm:col-span-2" : ""} key={field.label}>
                <dt className="text-xs font-medium text-slate-500">{field.label}</dt>
                <dd className="mt-1 whitespace-pre-wrap break-words text-sm font-semibold text-slate-800">
                  {field.value}
                </dd>
              </div>
            ))}
          </dl>
        </article>
        {module === "messages" && supportStatus ? (
          supportAttachments.length ? (
            <article className="mt-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="text-base font-bold text-slate-900">Attachments</h2>
              <ul className="mt-3 space-y-2">
                {supportAttachments.map((attachment) => (
                  <li
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 text-sm"
                    key={attachment.id}
                  >
                    <span className="min-w-0 break-all text-slate-700">
                      {attachment.fileName}
                      <span className="ml-2 text-xs text-slate-500">
                        {Math.ceil(attachment.size / 1024)} KB
                      </span>
                    </span>
                    <Link
                      className="shrink-0 font-semibold text-[#1768ac] hover:underline"
                      href={`/api/admin/messages/${encodeURIComponent(recordId)}/attachments/${encodeURIComponent(attachment.id)}`}
                    >
                      Download
                    </Link>
                  </li>
                ))}
              </ul>
            </article>
          ) : null
        ) : null}
        {module === "messages" && supportStatus ? (
          <article className="mt-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-base font-bold text-slate-900">
              Manage conversation
            </h2>
            <div className="mt-4">
              <SupportThreadActions
                assignedAdminId={supportAssignedAdminId}
                initialStatus={supportStatus}
                supportStaff={supportStaff}
                threadId={recordId}
              />
            </div>
          </article>
        ) : null}
        <RecordPdfActions
          fields={fields}
          publicPath={`/admin/${module}/${encodeURIComponent(recordId)}`}
          recordId={recordPublicId}
          recordType={recordType}
          title={title}
        />
      </div>
    </AdminShell>
  );
}

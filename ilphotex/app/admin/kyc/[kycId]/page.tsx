import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getAdminSession } from "@/lib/admin-auth";
import { getPrisma } from "@/lib/prisma";
import AdminShell from "../../admin-shell";
import AdminRecordHeader from "../../admin-record-header";
import RecordPdfActions from "../../record-pdf-actions";
import KycReviewActions from "../../kyc-review-actions";
import KycControlActions from "../../kyc-control-actions";
import { hasAdminPermission } from "@/lib/admin-permissions";

type Props = { params: Promise<{ kycId: string }> };

const statusLabels: Record<string, string> = {
  PENDING: "Pending review",
  VERIFIED: "Verified",
  REJECTED: "Rejected",
  BLOCKED: "Blocked",
};

const statusColors: Record<string, string> = {
  PENDING: "bg-amber-50 text-amber-800",
  VERIFIED: "bg-emerald-50 text-emerald-800",
  REJECTED: "bg-red-50 text-red-700",
  BLOCKED: "bg-slate-100 text-slate-700",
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

export default async function KycRecordPage({ params }: Props) {
  const admin = await getAdminSession();
  if (!admin) redirect("/admin/login");
  if (!(await hasAdminPermission(admin.id, "kyc.review"))) notFound();
  const { kycId } = await params;
  const kyc = await getPrisma().kycRecord.findUnique({
    where: { id: kycId },
    include: {
      marketplaceUser: {
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          role: true,
          isActive: true,
          country: true,
          province: true,
          district: true,
          sector: true,
          cell: true,
          village: true,
        },
      },
      agent: {
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          isActive: true,
          country: true,
          province: true,
          district: true,
          sector: true,
          cell: true,
          village: true,
        },
      },
      reviewedByAdmin: { select: { name: true } },
      documents: {
        orderBy: { createdAt: "desc" },
        select: { id: true, fileName: true, mimeType: true, size: true, createdAt: true },
      },
    },
  });
  if (!kyc) notFound();

  const ownerName =
    kyc.legalName ??
    kyc.marketplaceUser?.name ??
    kyc.agent?.name ??
    "Identity record";
  const ownerContact =
    [
      kyc.marketplaceUser?.email ?? kyc.agent?.email,
      kyc.marketplaceUser?.phone ?? kyc.agent?.phone,
    ]
      .filter(Boolean)
      .join(" · ") || "No contact details";
  const ownerIsActive = kyc.marketplaceUser?.isActive ?? kyc.agent?.isActive;
  const ownerLocation = [
    kyc.marketplaceUser?.village ?? kyc.agent?.village,
    kyc.marketplaceUser?.cell ?? kyc.agent?.cell,
    kyc.marketplaceUser?.sector ?? kyc.agent?.sector,
    kyc.marketplaceUser?.district ?? kyc.agent?.district,
    kyc.marketplaceUser?.province ?? kyc.agent?.province,
    kyc.marketplaceUser?.country ?? kyc.agent?.country,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <AdminShell
      active="kyc"
      currentSubsection="all"
      adminName={admin.name}
      breadcrumb="ILS Admin / KYC Management"
      title="Identity Verification Record"
    >
      <div className="mx-auto max-w-5xl">
        <Link
          className="inline-flex rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
          href="/admin/kyc"
        >
          Back to KYC records
        </Link>
        <AdminRecordHeader
          recordId={kyc.publicId}
          recordType="Restricted KYC"
          status={statusLabels[kyc.status]}
          statusClass={statusColors[kyc.status]}
          title={ownerName}
        />

        <div className="mt-6 grid gap-5 lg:grid-cols-[1fr_320px]">
          <div className="space-y-5">
            <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <h2 className="text-base font-bold text-slate-900">
                Identity record
              </h2>
              <dl className="mt-4 grid gap-4 sm:grid-cols-2">
                {[
                  ["Account type", kyc.agent ? "Agent" : kyc.marketplaceUser?.role ?? "Not linked"],
                  ["Email or phone", ownerContact],
                  [
                    "Account status",
                    ownerIsActive === undefined
                      ? "Not linked"
                      : ownerIsActive
                        ? "Active"
                        : "Inactive",
                  ],
                  ["Account location", ownerLocation || "Not provided"],
                  ["Document type", kyc.documentType ?? "Not provided"],
                  ["Document number", kyc.documentNumber ?? "Not provided"],
                  ["Identity country", kyc.country ?? "Not provided"],
                  ["Submitted", formatDate(kyc.submittedAt)],
                  ["Reviewed", formatDate(kyc.reviewedAt)],
                  ["Reviewed by", kyc.reviewedByAdmin?.name ?? "Not reviewed"],
                ].map(([label, value]) => (
                  <div key={label}>
                    <dt className="text-xs font-medium text-slate-500">{label}</dt>
                    <dd className="mt-1 break-words text-sm font-semibold text-slate-800">
                      {value}
                    </dd>
                  </div>
                ))}
              </dl>
              {kyc.reviewerNotes ? (
                <p className="mt-5 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
                  {kyc.reviewerNotes}
                </p>
              ) : null}
            </article>

            <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <h2 className="text-base font-bold text-slate-900">
                Private identity documents
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Files are admin-only and are not included in downloadable PDFs.
              </p>
              {kyc.documents.length ? (
                <ul className="mt-4 divide-y divide-slate-100 rounded-xl border border-slate-200">
                  {kyc.documents.map((document) => (
                    <li
                      className="flex flex-wrap items-center justify-between gap-3 px-3 py-3"
                      key={document.id}
                    >
                      <div>
                        <p className="text-sm font-semibold text-slate-800">
                          {document.fileName}
                        </p>
                        <p className="text-xs text-slate-500">
                          {document.mimeType} · {(document.size / 1024 / 1024).toFixed(1)} MB
                        </p>
                      </div>
                      <a
                        className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-[#1768ac] hover:bg-blue-50"
                        href={`/api/admin/kyc/${encodeURIComponent(kyc.id)}/documents/${encodeURIComponent(document.id)}`}
                      >
                        Download securely
                      </a>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-3 text-sm text-slate-500">
                  No identity files have been submitted.
                </p>
              )}
            </article>
          </div>

          <div className="space-y-5">
            <article className="h-fit rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="text-base font-bold text-slate-900">Review KYC</h2>
              <div className="mt-4">
                <KycReviewActions kycId={kyc.id} status={kyc.status} />
              </div>
            </article>
            <article className="h-fit rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="text-base font-bold text-slate-900">KYC Control</h2>
              <div className="mt-4">
                <KycControlActions kycId={kyc.id} status={kyc.status} />
              </div>
            </article>
          </div>
        </div>

        <RecordPdfActions
          fields={[
            { label: "Review status", value: statusLabels[kyc.status] },
            { label: "Document type", value: kyc.documentType ?? "Not provided" },
            { label: "Submitted", value: formatDate(kyc.submittedAt) },
            { label: "Reviewed", value: formatDate(kyc.reviewedAt) },
            { label: "Private files", value: `${kyc.documents.length} file(s), excluded from this export` },
          ]}
          publicPath={`/admin/kyc/${encodeURIComponent(kyc.id)}`}
          recordId={kyc.publicId}
          recordType="KYC Review"
          title="Restricted identity review"
        />
      </div>
    </AdminShell>
  );
}

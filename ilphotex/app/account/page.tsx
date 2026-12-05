import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getAdminSession } from "@/lib/admin-auth";
import { getPublicAccountSession } from "@/lib/account-auth";
import { getPrisma } from "@/lib/prisma";
import AccountLogoutButton from "./logout-button";
import KycUploadForm from "./kyc-upload-form";
import CustomerDashboard from "./customer-dashboard";
import { resolveCustomerSection } from "./customer-navigation";

type AccountPageProps = {
  searchParams: Promise<{
    section?: string | string[];
    q?: string | string[];
    status?: string | string[];
    page?: string | string[];
  }>;
};

async function AccountHome({ searchParams }: AccountPageProps) {
  const params = await searchParams;
  const admin = await getAdminSession();
  if (admin) {
    redirect("/admin");
  }

  const account = await getPublicAccountSession();
  if (!account) {
    redirect("/admin/login");
  }
  if (account.type === "seller" && account.sellerStatus === "APPROVED") {
    redirect("/seller");
  }
  if (account.type === "customer") {
    const rawQuery = Array.isArray(params.q) ? params.q[0] : params.q;
    const rawStatus = Array.isArray(params.status) ? params.status[0] : params.status;
    const rawPage = Array.isArray(params.page) ? params.page[0] : params.page;
    const requestedPage = Number(rawPage ?? "1");
    return (
      <CustomerDashboard
        customer={account}
        section={resolveCustomerSection(params.section)}
        searchQuery={rawQuery ?? ""}
        statusFilter={rawStatus ?? ""}
        page={
          Number.isInteger(requestedPage) && requestedPage > 0 && requestedPage <= 10000
            ? requestedPage
            : 1
        }
      />
    );
  }
  const prisma = getPrisma();
  const kyc = await (account.type === "agent"
    ? prisma.kycRecord.findUnique({
        where: { agentId: account.id },
        select: {
          id: true,
          status: true,
          documents: {
            orderBy: { createdAt: "desc" },
            select: { id: true, fileName: true, size: true },
          },
        },
      })
    : prisma.kycRecord.findUnique({
        where: { marketplaceUserId: account.id },
        select: {
          id: true,
          status: true,
          documents: {
            orderBy: { createdAt: "desc" },
            select: { id: true, fileName: true, size: true },
          },
        },
      }));

  return (
    <main className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
          <Link href="/" className="flex items-center gap-3">
            <Image
              src="/ils-rwanda-logo.png"
              alt="ILS Rwanda House Land"
              width={1152}
              height={768}
              className="h-12 w-[72px] rounded bg-white object-contain"
            />
            <span className="hidden text-sm font-bold text-slate-800 sm:inline">
              Rwanda House Land
            </span>
          </Link>
          <AccountLogoutButton />
        </div>
      </header>
      <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <p className="text-sm font-semibold text-[#1768ac]">
            {account.type === "agent"
              ? "Agent account"
              : account.type === "seller"
                ? "Seller account"
                : "Customer account"}
          </p>
          <h1 className="mt-2 text-2xl font-bold text-slate-900">
            Welcome, {account.name}
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            {account.email ?? account.phone}
          </p>
          {account.type === "agent" ? (
            <p className="mt-4 inline-flex rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">
              {account.status === "PENDING"
                ? "Agent application waiting for review"
                : account.status === "SHORTLISTED"
                  ? "Agent application shortlisted for final review"
                  : account.status === "APPROVED"
                    ? "Agent account approved"
                    : account.status === "REJECTED"
                      ? "Agent application not approved"
                      : "Agent account suspended"}
            </p>
          ) : null}
          {account.type === "seller" ? (
            <p className="mt-4 inline-flex rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">
              {account.sellerStatus === "APPROVED"
                ? "Seller account approved"
                : account.sellerStatus === "REJECTED"
                  ? "Seller application not approved"
                  : account.sellerStatus === "SUSPENDED"
                    ? "Seller account suspended"
                    : "Seller account pending approval"}
            </p>
          ) : null}
          <section className="mt-6 border-t border-slate-100 pt-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Identity verification
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  Status: {kyc?.status.replaceAll("_", " ") ?? "PENDING"}
                </p>
              </div>
              <span className="text-sm text-slate-500">
                {kyc?.documents.length ?? 0} file(s) submitted
              </span>
            </div>
            <KycUploadForm
              includeDocumentNumber={account.type === "agent"}
              isLocked={kyc?.status === "VERIFIED" || kyc?.status === "BLOCKED"}
            />
          </section>
        </div>
      </section>
    </main>
  );
}

export default function AccountPage(props: AccountPageProps) {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500">
          Loading account…
        </main>
      }
    >
      <AccountHome searchParams={props.searchParams} />
    </Suspense>
  );
}

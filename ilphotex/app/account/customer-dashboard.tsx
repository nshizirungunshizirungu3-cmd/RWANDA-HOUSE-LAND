import Image from "next/image";
import Link from "next/link";
import { cookies } from "next/headers";
import type { ReactNode } from "react";
import type { Prisma } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/prisma";
import { getCustomerSupportDashboardThreads } from "@/lib/support-message-view";
import { hashSessionToken } from "@/lib/admin-auth";
import { MARKETPLACE_SESSION_COOKIE } from "@/lib/account-auth";
import safeImageUrl from "@/lib/safe-image-url";
import AccountLogoutButton from "./logout-button";
import {
  getCustomerSectionLabel,
} from "./customer-navigation";
import CustomerSidebar from "./customer-sidebar";
import AdminStatCard from "@/app/admin/admin-stat-card";
import {
  AdminDonutChart,
  AdminGroupedBarChart,
} from "@/app/admin/admin-charts";
import KycUploadForm from "./kyc-upload-form";
import CustomerProfileForm from "./customer-profile-form";
import CustomerPasswordForm from "./customer-password-form";
import CustomerNotificationPreferencesForm, {
  defaultCustomerNotificationPreferences,
  type CustomerNotificationPreferences,
} from "./customer-notification-preferences-form";
import {
  ClearCustomerHistoryButton,
  CustomerProfilePhotoForm,
  RevokeOtherCustomerSessionsButton,
} from "./customer-account-controls";
import CustomerListingCard, {
  type CustomerListingCardData,
} from "./customer-listing-card";

type CustomerIdentity = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
};

type CustomerListingRecord = {
  id: string;
  title: string;
  category: string | null;
  listingType: string | null;
  price: { toString(): string } | null;
  location: string | null;
  imageUrls: string[];
  media: { id: string }[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function getNotificationPreferences(value: unknown): CustomerNotificationPreferences {
  const stored = isRecord(value) ? value : {};
  return {
    listingUpdates: typeof stored.listingUpdates === "boolean"
      ? stored.listingUpdates
      : defaultCustomerNotificationPreferences.listingUpdates,
    inquiryUpdates: typeof stored.inquiryUpdates === "boolean"
      ? stored.inquiryUpdates
      : defaultCustomerNotificationPreferences.inquiryUpdates,
    messageUpdates: typeof stored.messageUpdates === "boolean"
      ? stored.messageUpdates
      : defaultCustomerNotificationPreferences.messageUpdates,
    dealUpdates: typeof stored.dealUpdates === "boolean"
      ? stored.dealUpdates
      : defaultCustomerNotificationPreferences.dealUpdates,
    accountUpdates: typeof stored.accountUpdates === "boolean"
      ? stored.accountUpdates
      : defaultCustomerNotificationPreferences.accountUpdates,
  };
}

function toListingCardData(listing: CustomerListingRecord): CustomerListingCardData {
  const uploadedPhoto = listing.media[0]
    ? `/api/listings/${encodeURIComponent(listing.id)}/media/${encodeURIComponent(listing.media[0].id)}`
    : null;
  return {
    id: listing.id,
    title: listing.title,
    category: listing.category,
    listingType: listing.listingType,
    price: listing.price?.toString() ?? null,
    location: listing.location,
    imageUrl: uploadedPhoto ?? listing.imageUrls.map(safeImageUrl).find((url): url is string => url !== null) ?? null,
  };
}

function formatDate(value: Date) {
  return new Intl.DateTimeFormat("en-RW", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Africa/Kigali",
  }).format(value);
}

function formatMoney(value: { toString(): string }) {
  const amount = Number(value.toString());
  return `RWF ${new Intl.NumberFormat("en-RW", {
    maximumFractionDigits: 0,
  }).format(Number.isFinite(amount) ? amount : 0)}`;
}

function statusBadgeClass(status: string) {
  if (status === "COMPLETED" || status === "CLOSED" || status === "RESOLVED") {
    return "bg-emerald-50 text-emerald-800";
  }
  if (status === "CANCELLED" || status === "FAILED" || status === "REJECTED") {
    return "bg-rose-50 text-rose-800";
  }
  if (status === "PENDING" || status === "OPEN") {
    return "bg-amber-50 text-amber-800";
  }
  return "bg-sky-50 text-sky-800";
}

function sectionHref(section: string) {
  return section === "overview" ? "/account" : `/account?section=${section}`;
}

const customerSectionDescriptions: Record<string, string> = {
  overview: "Find a property, connect with ILS, and follow your activity.",
  "browse-overview": "Explore approved listings by category and listing type.",
  "browse-all": "Search every approved property available on ILS.",
  "browse-houses": "Browse approved houses available for sale or rent.",
  "browse-land": "Browse approved land and plots available for sale or rent.",
  "browse-cars": "Browse approved cars available for purchase or rent.",
  "browse-other": "Browse approved listings outside the house, land, and car categories.",
  "browse-sale": "View approved listings available for purchase.",
  "browse-rent": "View approved listings available for rental.",
  "interests-overview": "Track inquiries, saved listings, and recently viewed properties.",
  inquiries: "Review your inquiries, assigned Agent, status, and ILS conversation.",
  saved: "Return quickly to approved listings you chose to save.",
  "recently-viewed": "See approved listings you opened while signed in.",
  "deals-overview": "Review purchases and rentals recorded for your account.",
  "purchase-history": "Search and open the purchase transactions recorded by ILS.",
  "rental-history": "Search and open rental transactions recorded by ILS.",
  "active-rentals": "View rental transactions whose listings remain marked as RENTED.",
  "completed-deals": "View purchase and rental deals marked completed.",
  "cancelled-deals": "Review deals that were cancelled or not completed.",
  "messages-overview": "Review Agent and ILS support conversations linked to your account.",
  "agent-messages": "Continue conversations with the Agent assigned to your listings or inquiries.",
  "support-messages": "Continue conversations with ILS Support.",
  conversations: "Review the full history of your ILS conversations.",
  "notifications-overview": "A summary of listing, inquiry, message, deal, and account updates.",
  "notifications-all": "Review all updates generated from your account records.",
  "notifications-listings": "Updates for approved listings you saved.",
  "notifications-inquiries": "Status and assignment updates for your inquiries.",
  "notifications-messages": "Replies and updates from your ILS conversations.",
  "notifications-deals": "Updates for purchase and deal records.",
  "notifications-rentals": "Updates for rental transaction records.",
  "notifications-account": "Profile and identity-verification updates.",
  "profile-overview": "Review your saved profile and account verification status.",
  "profile-personal": "Update the name and contact details used by your ILS account.",
  "profile-kyc": "Submit identity documents and review verification status.",
  "profile-location": "Update the address and location linked to your account.",
  "profile-photo": "Upload or replace your private profile photo.",
  "profile-account": "Review account identity and registration information.",
  "settings-overview": "Review saved preferences and account security options.",
  "settings-account": "Review the contact details used for account settings.",
  "settings-password": "Change the password used to sign in.",
  "settings-security": "Review available account security controls.",
  "settings-sessions": "Review and revoke sessions signed in to your account.",
  "settings-notifications": "Choose which account update categories you want to receive.",
  "settings-privacy": "Understand and control customer data stored for your account.",
};

function pageHref(section: string, page: number, query = "", status = "") {
  const params = new URLSearchParams({ section, page: String(page) });
  if (query) params.set("q", query);
  if (status) params.set("status", status);
  return `/account?${params.toString()}`;
}

function CustomerPagination({
  section,
  page,
  total,
  pageSize,
  query = "",
  status = "",
}: {
  section: string;
  page: number;
  total: number;
  pageSize: number;
  query?: string;
  status?: string;
}) {
  const pages = Math.ceil(total / pageSize);
  if (pages <= 1) return null;
  return (
    <nav aria-label={`${getCustomerSectionLabel(section)} pages`} className="mt-5 flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3">
      {page > 1 ? (
        <Link className="rounded-lg border border-sky-200 px-3 py-2 text-xs font-semibold text-sky-800 hover:bg-sky-50" href={pageHref(section, page - 1, query, status)}>Previous</Link>
      ) : <span />}
      <span className="text-xs text-slate-500">{page} / {pages}</span>
      {page < pages ? (
        <Link className="rounded-lg border border-sky-200 px-3 py-2 text-xs font-semibold text-sky-800 hover:bg-sky-50" href={pageHref(section, page + 1, query, status)}>Next</Link>
      ) : <span />}
    </nav>
  );
}

function CustomerOverviewTable({
  title,
  description,
  headers,
  rows,
  emptyMessage,
}: {
  title: string;
  description: string;
  headers: string[];
  rows: { id: string; cells: ReactNode[]; viewHref: string }[];
  emptyMessage: string;
}) {
  return (
    <article className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-100 px-5 py-4">
        <h2 className="text-base font-bold text-slate-900">{title}</h2>
        <p className="mt-1 text-xs text-slate-500">{description}</p>
      </div>
      {rows.length ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-left text-xs">
            <thead className="bg-[#1d5683] text-[10px] font-semibold uppercase tracking-wide text-white">
              <tr className="divide-x divide-white/20">
                <th className="w-10 px-3 py-2.5 text-center">#</th>
                {headers.map((header) => (
                  <th className="px-3 py-2.5" key={header}>{header}</th>
                ))}
                <th className="w-24 px-3 py-2.5 text-center">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {rows.map((row, rowIndex) => (
                <tr className="divide-x divide-slate-200 odd:bg-white even:bg-slate-50 hover:bg-sky-50/70" key={row.id}>
                  <td className="w-10 px-3 py-2 text-center text-[10px] tabular-nums text-slate-500">{rowIndex + 1}</td>
                  {row.cells.map((cell, index) => (
                    <td className="px-3 py-2 text-[11px] leading-4 text-slate-700" key={`${row.id}-${index}`}>
                      {cell}
                    </td>
                  ))}
                  <td className="px-2 py-2 text-center">
                    <Link
                      aria-label={`View full details for record ${row.id}`}
                      className="inline-flex items-center gap-1 rounded-md border border-sky-200 bg-white px-2 py-1 text-[10px] font-semibold text-sky-800 shadow-sm transition hover:border-sky-300 hover:bg-sky-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                      href={row.viewHref}
                    >
                      <svg aria-hidden="true" className="size-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 12s3.5-6.25 9.75-6.25S21.75 12 21.75 12 18.25 18.25 12 18.25 2.25 12 2.25 12Z" />
                        <circle cx="12" cy="12" r="2.5" />
                      </svg>
                      View
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="px-5 py-8 text-center text-sm text-slate-500">{emptyMessage}</p>
      )}
    </article>
  );
}

function CustomerListingGrid({
  listings,
  savedIds,
}: {
  listings: CustomerListingRecord[];
  savedIds: ReadonlySet<string>;
}) {
  if (!listings.length) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-12 text-center">
        <h2 className="text-base font-bold text-slate-800">No listings found</h2>
        <p className="mt-1 text-sm text-slate-500">Try another search or browse a different category.</p>
      </div>
    );
  }
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {listings.map((listing) => (
        <CustomerListingCard
          key={listing.id}
          listing={toListingCardData(listing)}
          saved={savedIds.has(listing.id)}
        />
      ))}
    </div>
  );
}

export default async function CustomerDashboard({
  customer,
  section,
  searchQuery,
  statusFilter,
  page,
}: {
  customer: CustomerIdentity;
  section: string;
  searchQuery: string;
  statusFilter: string;
  page: number;
}) {
  const prisma = getPrisma();
  const [
    branding,
    profile,
    kyc,
    inquiries,
    inquiryStatusCounts,
    transactions,
    transactionTypeCounts,
    threads,
    recommendedListings,
    savedListingsCount,
    recentlyViewedCount,
    activeRentalsCount,
  ] = await Promise.all([
    prisma.systemSetting.findMany({
      where: { key: { in: ["ils_name", "brand_logo_url"] } },
      select: { key: true, value: true },
    }),
    prisma.marketplaceUser.findUnique({
      where: { id: customer.id },
      select: {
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
        updatedAt: true,
        profilePhotoMimeType: true,
        notificationPreferences: true,
      },
    }),
    prisma.kycRecord.findUnique({
      where: { marketplaceUserId: customer.id },
      select: {
        id: true,
        status: true,
        legalName: true,
        documentType: true,
        submittedAt: true,
        reviewedAt: true,
        updatedAt: true,
        documents: {
          orderBy: { createdAt: "desc" },
          select: { id: true, fileName: true, size: true },
        },
      },
    }),
    prisma.customerInquiry.findMany({
      where: { customerId: customer.id },
      orderBy: { updatedAt: "desc" },
      take: 8,
      select: {
        id: true,
        publicId: true,
        message: true,
        status: true,
        createdAt: true,
        updatedAt: true,
        assignedAgent: { select: { name: true } },
        listing: {
          select: { id: true, title: true, category: true, listingType: true, price: true },
        },
      },
    }),
    prisma.customerInquiry.groupBy({
      by: ["status"],
      where: { customerId: customer.id },
      _count: { _all: true },
    }),
    prisma.propertyTransaction.findMany({
      where: { customerId: customer.id },
      orderBy: { createdAt: "desc" },
      take: 12,
      select: {
        id: true,
        publicId: true,
        transactionType: true,
        amount: true,
        status: true,
        createdAt: true,
        updatedAt: true,
        completedAt: true,
        listing: { select: { id: true, title: true } },
      },
    }),
    prisma.propertyTransaction.groupBy({
      by: ["transactionType"],
      where: { customerId: customer.id, status: "COMPLETED" },
      _count: { _all: true },
    }),
    getCustomerSupportDashboardThreads(customer.id),
    prisma.listing.findMany({
      where: { status: "APPROVED" },
      orderBy: [{ viewCount: "desc" }, { createdAt: "desc" }],
      take: 4,
      select: {
        id: true,
        publicId: true,
        title: true,
        category: true,
        listingType: true,
        price: true,
        location: true,
        imageUrls: true,
        media: {
          where: { kind: "PHOTO" },
          orderBy: { createdAt: "asc" },
          take: 1,
          select: { id: true },
        },
      },
    }),
    prisma.customerSavedListing.count({
      where: { customerId: customer.id, listing: { status: "APPROVED" } },
    }),
    prisma.customerRecentlyViewedListing.count({
      where: { customerId: customer.id, listing: { status: "APPROVED" } },
    }),
    prisma.propertyTransaction.count({
      where: {
        customerId: customer.id,
        status: "COMPLETED",
        transactionType: "RENT",
        listing: { is: { status: "RENTED" } },
      },
    }),
  ]);
  let approvedListingTotal = 0;
  let approvedCategoryCounts: {
    category: string | null;
    _count: { _all: number };
  }[] = [];
  let approvedListingTypeCounts: {
    listingType: string | null;
    _count: { _all: number };
  }[] = [];
  if (section === "browse-overview") {
    const [total, categories, listingTypes] = await Promise.all([
      prisma.listing.count({ where: { status: "APPROVED" } }),
      prisma.listing.groupBy({
        by: ["category"],
        where: { status: "APPROVED" },
        _count: { _all: true },
      }),
      prisma.listing.groupBy({
        by: ["listingType"],
        where: { status: "APPROVED" },
        _count: { _all: true },
      }),
    ]);
    approvedListingTotal = total;
    approvedCategoryCounts = categories;
    approvedListingTypeCounts = listingTypes;
  }
  let dealStatusCounts: {
    status: string;
    transactionType: string;
    _count: { _all: number };
  }[] = [];
  if (section === "deals-overview") {
    const groupedTransactions = await prisma.propertyTransaction.groupBy({
      by: ["status", "transactionType"],
      where: { customerId: customer.id },
      _count: { _all: true },
    });
    dealStatusCounts = groupedTransactions.map((entry) => ({
      status: entry.status,
      transactionType: entry.transactionType,
      _count: entry._count,
    }));
  }
  const sessionCookies = section === "settings-sessions" ? await cookies() : null;
  const rawSessionToken = sessionCookies?.get(MARKETPLACE_SESSION_COOKIE)?.value;
  const currentSessionHash =
    rawSessionToken && /^[\da-f]{64}$/i.test(rawSessionToken)
      ? hashSessionToken(rawSessionToken)
      : "";
  const customerSessions = section === "settings-sessions"
    ? await prisma.marketplaceUserSession.findMany({
        where: { userId: customer.id, expiresAt: { gt: new Date() } },
        orderBy: { createdAt: "desc" },
        select: { tokenHash: true, createdAt: true, expiresAt: true },
      })
    : [];
  const profileValues = {
    name: profile?.name ?? customer.name,
    email: profile?.email ?? customer.email ?? "",
    phone: profile?.phone ?? customer.phone ?? "",
    country: profile?.country ?? "",
    province: profile?.province ?? "",
    district: profile?.district ?? "",
    sector: profile?.sector ?? "",
    cell: profile?.cell ?? "",
    village: profile?.village ?? "",
  };
  const notificationPreferences = getNotificationPreferences(profile?.notificationPreferences);
  const browseCategoryBySection: Record<string, "HOUSE" | "LAND" | "CAR" | "OTHER"> = {
    "browse-houses": "HOUSE",
    "browse-land": "LAND",
    "browse-cars": "CAR",
    "browse-other": "OTHER",
  };
  const browseTypeBySection: Record<string, "SALE" | "RENT"> = {
    "browse-sale": "SALE",
    "browse-rent": "RENT",
  };
  const isBrowseSection =
    section.startsWith("browse-") && section !== "browse-overview";
  const normalizedQuery = searchQuery.trim().slice(0, 80);
  const inquiryStatuses = ["OPEN", "ASSIGNED", "CLOSED"] as const;
  const transactionStatuses = ["PENDING", "COMPLETED", "FAILED", "CANCELLED"] as const;
  const inquiryStatusFilter = inquiryStatuses.find((status) => status === statusFilter);
  const transactionStatusQuery =
    section === "purchase-history" || section === "rental-history"
      ? transactionStatuses.find((status) => status === statusFilter)
      : "";
  const browseWhere = {
    status: "APPROVED" as const,
    ...(browseCategoryBySection[section] ? { category: browseCategoryBySection[section] } : {}),
    ...(browseTypeBySection[section] ? { listingType: browseTypeBySection[section] } : {}),
    ...(normalizedQuery
      ? {
          OR: [
            { title: { contains: normalizedQuery, mode: "insensitive" as const } },
            { description: { contains: normalizedQuery, mode: "insensitive" as const } },
            { location: { contains: normalizedQuery, mode: "insensitive" as const } },
          ],
        }
      : {}),
  };
  const pageSize = 12;
  const [browseTotal, browseRecords] = isBrowseSection
    ? await Promise.all([
        prisma.listing.count({ where: browseWhere }),
        prisma.listing.findMany({
          where: browseWhere,
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          skip: (page - 1) * pageSize,
          take: pageSize,
          select: {
            id: true,
            publicId: true,
            title: true,
            category: true,
            listingType: true,
            price: true,
            location: true,
            imageUrls: true,
            media: {
              where: { kind: "PHOTO" },
              orderBy: { createdAt: "asc" },
              take: 1,
              select: { id: true },
            },
          },
        }),
      ])
    : [0, []];
  const browseListingIds = browseRecords.map((listing) => listing.id);
  const browseSavedRows = browseListingIds.length
    ? await prisma.customerSavedListing.findMany({
        where: { customerId: customer.id, listingId: { in: browseListingIds } },
        select: { listingId: true },
      })
    : [];
  const browseSavedIds = new Set(browseSavedRows.map((entry) => entry.listingId));
  const savedRecords = section === "saved"
    ? await prisma.customerSavedListing.findMany({
        where: { customerId: customer.id, listing: { status: "APPROVED" } },
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          listing: {
            select: {
              id: true,
              title: true,
              category: true,
              listingType: true,
              price: true,
              location: true,
              imageUrls: true,
              media: {
                where: { kind: "PHOTO" },
                orderBy: { createdAt: "asc" },
                take: 1,
                select: { id: true },
              },
            },
          },
        },
      })
    : [];
  const recentRecords = section === "recently-viewed"
    ? await prisma.customerRecentlyViewedListing.findMany({
        where: { customerId: customer.id, listing: { status: "APPROVED" } },
        orderBy: { lastViewedAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          lastViewedAt: true,
          listing: {
            select: {
              id: true,
              title: true,
              category: true,
              listingType: true,
              price: true,
              location: true,
              imageUrls: true,
              media: {
                where: { kind: "PHOTO" },
                orderBy: { createdAt: "asc" },
                take: 1,
                select: { id: true },
              },
            },
          },
        },
      })
    : [];
  const isInquirySection = section === "inquiries";
  const inquiryPageWhere = {
    customerId: customer.id,
    ...(inquiryStatusFilter ? { status: inquiryStatusFilter } : {}),
    ...(normalizedQuery
      ? {
          OR: [
            { publicId: { contains: normalizedQuery, mode: "insensitive" as const } },
            { message: { contains: normalizedQuery, mode: "insensitive" as const } },
            {
              listing: {
                is: {
                  title: { contains: normalizedQuery, mode: "insensitive" as const },
                },
              },
            },
          ],
        }
      : {}),
  };
  const inquiryPageSelect = {
    publicId: true,
    status: true,
    message: true,
    createdAt: true,
    updatedAt: true,
    assignedAgent: { select: { name: true } },
    listing: {
      select: {
        id: true,
        title: true,
        category: true,
        listingType: true,
        price: true,
      },
    },
  } satisfies Prisma.CustomerInquirySelect;
  type InquiryPageRecord = Prisma.CustomerInquiryGetPayload<{ select: typeof inquiryPageSelect }>;
  const [inquiryPageTotal, inquiryPageRecords]: [number, InquiryPageRecord[]] = isInquirySection
    ? await Promise.all([
        prisma.customerInquiry.count({ where: inquiryPageWhere }),
        prisma.customerInquiry.findMany({
          where: inquiryPageWhere,
          orderBy: { createdAt: "desc" },
          skip: (page - 1) * pageSize,
          take: pageSize,
          select: inquiryPageSelect,
        }),
      ])
    : [0, []];
  const isTransactionSection = [
    "purchase-history",
    "rental-history",
    "active-rentals",
    "completed-deals",
    "cancelled-deals",
  ].includes(section);
  const transactionTypeFilter =
    section === "purchase-history"
      ? "SALE" as const
      : section === "rental-history" || section === "active-rentals"
        ? "RENT" as const
        : undefined;
  const transactionStatusFilter =
    section === "completed-deals"
      ? "COMPLETED" as const
      : section === "cancelled-deals"
        ? "CANCELLED" as const
        : undefined;
  const activeRentalFilter =
    section === "active-rentals"
      ? { status: "COMPLETED" as const, listing: { is: { status: "RENTED" as const } } }
      : {};
  const transactionPageWhere = {
    customerId: customer.id,
    ...(transactionTypeFilter ? { transactionType: transactionTypeFilter } : {}),
    ...(transactionStatusFilter ? { status: transactionStatusFilter } : {}),
    ...activeRentalFilter,
    ...(transactionStatusQuery ? { status: transactionStatusQuery } : {}),
    ...(normalizedQuery
      ? {
          OR: [
            { publicId: { contains: normalizedQuery, mode: "insensitive" as const } },
            {
              listing: {
                is: {
                  title: { contains: normalizedQuery, mode: "insensitive" as const },
                },
              },
            },
          ],
        }
      : {}),
  };
  const transactionPageSelect = {
    publicId: true,
    transactionType: true,
    amount: true,
    status: true,
    createdAt: true,
    completedAt: true,
    listing: {
      select: {
        id: true,
        title: true,
        category: true,
        rentalPeriod: true,
        availableFrom: true,
        availableUntil: true,
      },
    },
    seller: { select: { name: true } },
    agent: { select: { name: true } },
  } satisfies Prisma.PropertyTransactionSelect;
  type TransactionPageRecord = Prisma.PropertyTransactionGetPayload<{ select: typeof transactionPageSelect }>;
  const [transactionPageTotal, transactionPageRecords]: [number, TransactionPageRecord[]] =
    isTransactionSection
    ? await Promise.all([
        prisma.propertyTransaction.count({ where: transactionPageWhere }),
        prisma.propertyTransaction.findMany({
          where: transactionPageWhere,
          orderBy: { createdAt: "desc" },
          skip: (page - 1) * pageSize,
          take: pageSize,
          select: transactionPageSelect,
        }),
      ])
    : [0, []];
  const listingUpdateRecords =
    section === "notifications-listings" ||
    section === "notifications-all" ||
    section === "notifications-overview"
      ? await prisma.customerSavedListing.findMany({
          where: { customerId: customer.id, listing: { status: "APPROVED" } },
          orderBy: { listing: { updatedAt: "desc" } },
          take: 50,
          select: {
            createdAt: true,
            listing: { select: { id: true, publicId: true, title: true, updatedAt: true } },
          },
        })
      : [];
  const savedRecentRows = recentRecords.length
    ? await prisma.customerSavedListing.findMany({
        where: {
          customerId: customer.id,
          listingId: { in: recentRecords.map((entry) => entry.listing.id) },
        },
        select: { listingId: true },
      })
    : [];
  const savedRecentIds = new Set(savedRecentRows.map((entry) => entry.listingId));
  const savedRecommendedRows = recommendedListings.length
    ? await prisma.customerSavedListing.findMany({
        where: {
          customerId: customer.id,
          listingId: { in: recommendedListings.map((listing) => listing.id) },
        },
        select: { listingId: true },
      })
    : [];
  const savedRecommendedIds = new Set(savedRecommendedRows.map((entry) => entry.listingId));
  const settings = new Map(branding.map(({ key, value }) => [key, value]));
  const siteName = settings.get("ils_name")?.trim() || "ILS Rwanda House Land";
  const logoPath = settings.get("brand_logo_url")?.trim() || "/ils-rwanda-logo.png";
  const inquiryCounts = new Map(
    inquiryStatusCounts.map((entry) => [entry.status, entry._count._all]),
  );
  const transactionCounts = new Map(
    transactionTypeCounts.map((entry) => [entry.transactionType, entry._count._all]),
  );
  const pendingResponses = threads.filter(
    (thread) => thread.messages[0]?.authorType === "CUSTOMER",
  ).length;
  const completedSales = transactionCounts.get("SALE") ?? 0;
  const completedRentals = transactionCounts.get("RENT") ?? 0;
  const totalDeals = dealStatusCounts.reduce(
    (total, entry) => total + entry._count._all,
    0,
  );
  const browseCategoryCounts = new Map(
    approvedCategoryCounts.map((entry) => [entry.category ?? "OTHER", entry._count._all]),
  );
  const browseListingTypeCounts = new Map(
    approvedListingTypeCounts.map((entry) => [entry.listingType ?? "OTHER", entry._count._all]),
  );
  const profileFieldValues = [
    profileValues.name,
    profileValues.email,
    profileValues.phone,
    profileValues.country,
    profileValues.province,
    profileValues.district,
    profileValues.sector,
    profileValues.cell,
    profileValues.village,
  ];
  const completedProfileFields = profileFieldValues.filter((value) => value.trim()).length;
  const missingProfileFields = profileFieldValues.length - completedProfileFields;
  const activityStart = new Date();
  activityStart.setDate(1);
  activityStart.setHours(0, 0, 0, 0);
  activityStart.setMonth(activityStart.getMonth() - 5);
  const activityMonths = Array.from({ length: 6 }, (_, index) => {
    const date = new Date(activityStart);
    date.setMonth(date.getMonth() + index);
    return {
      date,
      label: new Intl.DateTimeFormat("en", { month: "short" }).format(date),
    };
  });
  const activityChartItems = section === "overview" ? await Promise.all(
    activityMonths.map(async ({ date, label }) => {
      const nextMonth = new Date(date);
      nextMonth.setMonth(nextMonth.getMonth() + 1);
      const [inquiryCount, transactionCount] = await Promise.all([
        prisma.customerInquiry.count({
          where: {
            customerId: customer.id,
            createdAt: { gte: date, lt: nextMonth },
          },
        }),
        prisma.propertyTransaction.count({
          where: {
            customerId: customer.id,
            createdAt: { gte: date, lt: nextMonth },
          },
        }),
      ]);
      return { label, values: [inquiryCount, transactionCount] };
    }),
  ) : [];
  const recentActivities = [
    ...inquiries.map((inquiry) => ({
      id: `inquiry-${inquiry.id}`,
      title: "Inquiry submitted",
      description: inquiry.listing?.title ?? inquiry.message,
      date: inquiry.updatedAt,
      href: sectionHref("inquiries"),
    })),
    ...threads.flatMap((thread) => {
      const latest = thread.messages[0];
      return latest && latest.authorType !== "CUSTOMER"
        ? [{
            id: `message-${thread.id}`,
            title: "New conversation reply",
            description: thread.subject,
            date: latest.createdAt,
            href: "/account/messages",
          }]
        : [];
    }),
    ...transactions.map((transaction) => ({
      id: `deal-${transaction.id}`,
      title: `${transaction.transactionType === "SALE" ? "Purchase" : "Rental"} update`,
      description: transaction.listing.title,
      date: transaction.completedAt ?? transaction.createdAt,
      href: sectionHref(transaction.transactionType === "SALE" ? "purchase-history" : "rental-history"),
    })),
  ]
    .sort((left, right) => right.date.getTime() - left.date.getTime())
    .slice(0, 6);
  const browseOverviewContent = section === "browse-overview" ? (
    <section className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <AdminStatCard icon="home" label="Approved Listings" tone="blue" value={approvedListingTotal} />
        <AdminStatCard icon="check" label="For Sale" tone="green" value={browseListingTypeCounts.get("SALE") ?? 0} />
        <AdminStatCard icon="clock" label="For Rent" tone="yellow" value={browseListingTypeCounts.get("RENT") ?? 0} />
        <AdminStatCard icon="agent" label="Popular Picks" tone="violet" value={recommendedListings.length} />
      </div>
      <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="mb-5">
          <h2 className="text-base font-bold text-slate-900">Listings by Category</h2>
          <p className="mt-1 text-xs text-slate-500">Approved property types available to browse.</p>
        </div>
        <AdminDonutChart
          centerLabel="Listings"
          slices={[
            { label: "Houses", count: browseCategoryCounts.get("HOUSE") ?? 0, color: "#0ea5e9" },
            { label: "Land", count: browseCategoryCounts.get("LAND") ?? 0, color: "#10b981" },
            { label: "Cars", count: browseCategoryCounts.get("CAR") ?? 0, color: "#8b5cf6" },
            { label: "Other", count: browseCategoryCounts.get("OTHER") ?? 0, color: "#f59e0b" },
          ]}
        />
      </article>
      <CustomerOverviewTable
        description="A selection of popular approved listings."
        emptyMessage="No approved listings are available right now."
        headers={["Listing", "Category", "Type", "Price", "Location"]}
        rows={recommendedListings.map((listing) => ({
          id: listing.id,
          viewHref: `/account/records/listing/${encodeURIComponent(listing.publicId)}`,
          cells: [
            <Link className="font-semibold text-sky-800 hover:underline" href={`/property/${encodeURIComponent(listing.id)}`} key="listing">
              {listing.title}
            </Link>,
            listing.category ?? "Other",
            listing.listingType === "RENT" ? "Rent" : listing.listingType === "SALE" ? "Sale" : "—",
            listing.price ? formatMoney(listing.price) : "Contact for price",
            listing.location ?? "—",
          ],
        }))}
        title="Popular Listings"
      />
      <Link className="inline-flex rounded-lg bg-[#073b70] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0b4d8c]" href={sectionHref("browse-all")}>
        Browse all listings
      </Link>
    </section>
  ) : null;
  const listingSectionContent = isBrowseSection ? (
    <section className="space-y-5">
      <form action="/account" className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-end" method="get">
        <input name="section" type="hidden" value={section} />
        <label className="min-w-0 flex-1 text-xs font-semibold text-slate-600">
          Search approved listings
          <input
            className="mt-1.5 h-11 w-full rounded-lg border border-slate-300 px-3 text-sm font-normal text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-sky-500 focus:ring-4 focus:ring-sky-100"
            defaultValue={normalizedQuery}
            maxLength={80}
            name="q"
            placeholder="Search by title or location"
          />
        </label>
        <button className="h-11 rounded-lg bg-[#073b70] px-5 text-sm font-semibold text-white transition hover:bg-[#0b4d8c]" type="submit">Search</button>
        {normalizedQuery ? (
          <Link className="inline-flex h-11 items-center justify-center rounded-lg border border-amber-200 bg-amber-50 px-4 text-sm font-semibold text-amber-900 transition hover:bg-amber-100" href={sectionHref(section)}>Clear</Link>
        ) : null}
      </form>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-slate-600">
          <span className="font-semibold text-slate-900">{browseTotal.toLocaleString()}</span> approved listing{browseTotal === 1 ? "" : "s"}
          {normalizedQuery ? ` matching "${normalizedQuery}"` : ""}
        </p>
        <p className="text-xs text-slate-500">Page {page} of {Math.max(1, Math.ceil(browseTotal / pageSize))}</p>
      </div>
      <CustomerListingGrid listings={browseRecords} savedIds={browseSavedIds} />
      <CustomerPagination
        page={page}
        pageSize={pageSize}
        query={normalizedQuery}
        section={section}
        total={browseTotal}
      />
    </section>
  ) : section === "saved" ? (
    <section>
      <p className="mb-4 text-sm text-slate-500">Listings you saved are private to your customer account.</p>
      {savedRecords.length ? (
        <CustomerListingGrid
          listings={savedRecords.map((record) => record.listing)}
          savedIds={new Set(savedRecords.map((record) => record.listing.id))}
        />
      ) : (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-12 text-center">
          <h2 className="text-base font-bold text-slate-800">No saved listings yet</h2>
          <p className="mt-1 text-sm text-slate-500">Save a listing with the heart button to find it here later.</p>
          <Link className="mt-4 inline-flex rounded-lg bg-[#073b70] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0b4d8c]" href={sectionHref("browse-all")}>Browse listings</Link>
        </div>
      )}
      <CustomerPagination page={page} pageSize={pageSize} section={section} total={savedListingsCount} />
    </section>
  ) : section === "recently-viewed" ? (
    <section>
      <p className="mb-4 text-sm text-slate-500">Approved listings you recently opened while signed in.</p>
      {recentRecords.length ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {recentRecords.map(({ listing, lastViewedAt }) => (
            <div className="space-y-2" key={listing.id}>
              <p className="text-xs font-medium text-slate-500">Last viewed {formatDate(lastViewedAt)}</p>
              <CustomerListingCard
                listing={toListingCardData(listing)}
                saved={savedRecentIds.has(listing.id)}
              />
            </div>
          ))}
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-12 text-center">
          <h2 className="text-base font-bold text-slate-800">No recent listings</h2>
          <p className="mt-1 text-sm text-slate-500">Listings you open while signed in will appear here.</p>
          <Link className="mt-4 inline-flex rounded-lg bg-[#073b70] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0b4d8c]" href={sectionHref("browse-all")}>Browse listings</Link>
        </div>
      )}
      <CustomerPagination page={page} pageSize={pageSize} section={section} total={recentlyViewedCount} />
    </section>
  ) : null;
  const inquirySectionContent = section === "inquiries" ? (
    <section className="space-y-4">
      <form action="/account" className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-end" method="get">
        <input name="section" type="hidden" value={section} />
        <label className="min-w-0 flex-1 text-xs font-semibold text-slate-600">
          Search inquiries
          <input className="mt-1.5 h-11 w-full rounded-lg border border-slate-300 px-3 text-sm font-normal text-slate-800 outline-none focus:border-sky-500 focus:ring-4 focus:ring-sky-100" defaultValue={normalizedQuery} maxLength={80} name="q" placeholder="Inquiry ID, message, or listing" />
        </label>
        <label className="text-xs font-semibold text-slate-600">
          Status
          <select className="mt-1.5 h-11 min-w-36 rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal text-slate-800 outline-none focus:border-sky-500 focus:ring-4 focus:ring-sky-100" defaultValue={inquiryStatusFilter} name="status">
            <option value="">All statuses</option>
            {inquiryStatuses.map((status) => <option key={status} value={status}>{status.replaceAll("_", " ")}</option>)}
          </select>
        </label>
        <button className="h-11 rounded-lg bg-[#073b70] px-5 text-sm font-semibold text-white hover:bg-[#0b4d8c]" type="submit">Apply</button>
        {normalizedQuery || inquiryStatusFilter ? (
          <Link className="inline-flex h-11 items-center justify-center rounded-lg border border-amber-200 bg-amber-50 px-4 text-sm font-semibold text-amber-900 hover:bg-amber-100" href={sectionHref(section)}>Clear</Link>
        ) : null}
      </form>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <p className="text-sm text-slate-500">{inquiryPageTotal.toLocaleString()} inquiry record{inquiryPageTotal === 1 ? "" : "s"}</p>
        <Link className="rounded-lg bg-[#073b70] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#0b4d8c]" href={sectionHref("browse-all")}>Find a listing</Link>
      </div>
      {inquiryPageRecords.length ? (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
          <table className="w-full min-w-[880px] border-collapse text-left text-sm">
            <thead className="bg-sky-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
              <tr>
                <th className="px-4 py-3">Inquiry ID</th>
                <th className="px-4 py-3">Listing</th>
                <th className="px-4 py-3">Category / Type</th>
                <th className="px-4 py-3">Agent</th>
                <th className="px-4 py-3">Inquiry date</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {inquiryPageRecords.map((inquiry) => (
                <tr className="hover:bg-slate-50/70" key={inquiry.publicId}>
                  <td className="px-4 py-3 text-xs font-semibold text-slate-600">{inquiry.publicId}</td>
                  <td className="px-4 py-3">
                    {inquiry.listing ? (
                      <Link className="font-semibold text-sky-800 hover:underline" href={`/property/${encodeURIComponent(inquiry.listing.id)}`}>{inquiry.listing.title}</Link>
                    ) : <span className="text-slate-600">General inquiry</span>}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">{inquiry.listing?.category ?? "—"} · {inquiry.listing?.listingType === "RENT" ? "Rent" : inquiry.listing?.listingType === "SALE" ? "Sale" : "—"}</td>
                  <td className="px-4 py-3 text-xs text-slate-600">{inquiry.assignedAgent?.name ?? "Awaiting assignment"}</td>
                  <td className="px-4 py-3 text-xs text-slate-600">{formatDate(inquiry.createdAt)}</td>
                  <td className="px-4 py-3"><span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${statusBadgeClass(inquiry.status)}`}>{inquiry.status.replaceAll("_", " ")}</span></td>
                  <td className="px-4 py-3">
                    <Link className="rounded-lg border border-sky-200 px-3 py-1.5 text-xs font-semibold text-sky-800 hover:bg-sky-50" href={`/account/records/inquiry/${encodeURIComponent(inquiry.publicId)}`}>View</Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-12 text-center">
          <h2 className="text-base font-bold text-slate-800">No inquiries yet</h2>
          <p className="mt-1 text-sm text-slate-500">Contact ILS from any approved listing to track your inquiry here.</p>
        </div>
      )}
      <CustomerPagination page={page} pageSize={pageSize} query={normalizedQuery} status={inquiryStatusFilter} section={section} total={inquiryPageTotal} />
    </section>
  ) : null;
  const totalInquiries = inquiryStatusCounts.reduce(
    (total, entry) => total + entry._count._all,
    0,
  );
  const interestsOverviewContent = section === "interests-overview" ? (
    <section className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <AdminStatCard icon="users" label="All Inquiries" tone="blue" value={totalInquiries} />
        <AdminStatCard icon="clock" label="Open / Assigned" tone="yellow" value={(inquiryCounts.get("OPEN") ?? 0) + (inquiryCounts.get("ASSIGNED") ?? 0)} />
        <AdminStatCard icon="agent" label="Saved Listings" tone="violet" value={savedListingsCount} />
        <AdminStatCard icon="home" label="Recently Viewed" tone="green" value={recentlyViewedCount} />
      </div>
      <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="mb-5">
          <h2 className="text-base font-bold text-slate-900">Inquiry Status</h2>
          <p className="mt-1 text-xs text-slate-500">A summary of inquiries linked to your account.</p>
        </div>
        <AdminDonutChart
          centerLabel="Inquiries"
          slices={[
            { label: "Open", count: inquiryCounts.get("OPEN") ?? 0, color: "#0ea5e9" },
            { label: "Assigned", count: inquiryCounts.get("ASSIGNED") ?? 0, color: "#8b5cf6" },
            { label: "Closed", count: inquiryCounts.get("CLOSED") ?? 0, color: "#10b981" },
          ]}
        />
      </article>
      <CustomerOverviewTable
        description="Your most recent listing inquiries."
        emptyMessage="No inquiries have been recorded for your account."
        headers={["Inquiry", "Listing", "Agent", "Date", "Status"]}
        rows={inquiries.map((inquiry) => ({
          id: inquiry.id,
          viewHref: `/account/records/inquiry/${encodeURIComponent(inquiry.publicId)}`,
          cells: [
            <Link className="font-semibold text-sky-800 hover:underline" href={`/account/records/inquiry/${encodeURIComponent(inquiry.publicId)}`} key="inquiry">
              {inquiry.publicId}
            </Link>,
            inquiry.listing?.title ?? "General inquiry",
            inquiry.assignedAgent?.name ?? "Awaiting assignment",
            formatDate(inquiry.createdAt),
            <span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${statusBadgeClass(inquiry.status)}`} key="status">
              {inquiry.status.replaceAll("_", " ")}
            </span>,
          ],
        }))}
        title="Recent Inquiries"
      />
      <div className="flex flex-wrap gap-2">
        <Link className="rounded-lg bg-[#073b70] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0b4d8c]" href={sectionHref("inquiries")}>View all inquiries</Link>
        <Link className="rounded-lg border border-sky-200 bg-white px-4 py-2.5 text-sm font-semibold text-sky-800 hover:bg-sky-50" href={sectionHref("saved")}>Saved listings</Link>
      </div>
    </section>
  ) : null;
  const transactionSectionContent = isTransactionSection ? (
    <section className="space-y-4">
      {section === "active-rentals" ? (
        <>
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-sm text-emerald-950">
            <h2 className="font-bold">Active rental records</h2>
            <p className="mt-1 text-xs leading-5 text-emerald-900">
              These are completed rental transactions whose listing remains marked RENTED. End dates will appear once rental dates are recorded by ILS.
            </p>
          </div>
          <form action="/account" className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-end" method="get">
            <input name="section" type="hidden" value={section} />
            <label className="min-w-0 flex-1 text-xs font-semibold text-slate-600">
              Search active rentals
              <input className="mt-1.5 h-11 w-full rounded-lg border border-slate-300 px-3 text-sm font-normal text-slate-800 outline-none focus:border-sky-500 focus:ring-4 focus:ring-sky-100" defaultValue={normalizedQuery} maxLength={80} name="q" placeholder="Record ID or listing" />
            </label>
            <button className="h-11 rounded-lg bg-[#073b70] px-5 text-sm font-semibold text-white hover:bg-[#0b4d8c]" type="submit">Search</button>
            {normalizedQuery ? (
              <Link className="inline-flex h-11 items-center justify-center rounded-lg border border-amber-200 bg-amber-50 px-4 text-sm font-semibold text-amber-900 hover:bg-amber-100" href={sectionHref(section)}>Clear</Link>
            ) : null}
          </form>
        </>
      ) : section === "purchase-history" || section === "rental-history" ? (
        <form action="/account" className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-end" method="get">
          <input name="section" type="hidden" value={section} />
          <label className="min-w-0 flex-1 text-xs font-semibold text-slate-600">
            Search transactions
            <input className="mt-1.5 h-11 w-full rounded-lg border border-slate-300 px-3 text-sm font-normal text-slate-800 outline-none focus:border-sky-500 focus:ring-4 focus:ring-sky-100" defaultValue={normalizedQuery} maxLength={80} name="q" placeholder="Record ID or listing" />
          </label>
          <label className="text-xs font-semibold text-slate-600">
            Status
            <select className="mt-1.5 h-11 min-w-36 rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal text-slate-800 outline-none focus:border-sky-500 focus:ring-4 focus:ring-sky-100" defaultValue={transactionStatusQuery} name="status">
              <option value="">All statuses</option>
              {transactionStatuses.map((status) => <option key={status} value={status}>{status.replaceAll("_", " ")}</option>)}
            </select>
          </label>
          <button className="h-11 rounded-lg bg-[#073b70] px-5 text-sm font-semibold text-white hover:bg-[#0b4d8c]" type="submit">Apply</button>
          {normalizedQuery || transactionStatusQuery ? (
            <Link className="inline-flex h-11 items-center justify-center rounded-lg border border-amber-200 bg-amber-50 px-4 text-sm font-semibold text-amber-900 hover:bg-amber-100" href={sectionHref(section)}>Clear</Link>
          ) : null}
        </form>
      ) : null}
      <p className="text-sm text-slate-500">{transactionPageTotal.toLocaleString()} transaction record{transactionPageTotal === 1 ? "" : "s"} · values shown are records saved by ILS.</p>
      {transactionPageRecords.length ? (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
          <table className="w-full min-w-[900px] border-collapse text-left text-sm">
            <thead className="bg-sky-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
              <tr>
                <th className="px-4 py-3">Record ID</th>
                <th className="px-4 py-3">Listing</th>
                <th className="px-4 py-3">Seller / Agent</th>
                <th className="px-4 py-3">Amount</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {transactionPageRecords.map((transaction) => (
                <tr className="hover:bg-slate-50/70" key={transaction.publicId}>
                  <td className="px-4 py-3 text-xs font-semibold text-slate-600">{transaction.publicId}</td>
                  <td className="px-4 py-3">
                    <Link className="font-semibold text-sky-800 hover:underline" href={`/property/${encodeURIComponent(transaction.listing.id)}`}>{transaction.listing.title}</Link>
                    <span className="mt-0.5 block text-[11px] text-slate-500">{transaction.listing.category ?? "Property"} · {transaction.transactionType === "RENT" ? "Rental" : "Purchase"}</span>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">{transaction.seller?.name ?? "—"}<span className="block text-slate-400">{transaction.agent?.name ?? "No Agent recorded"}</span></td>
                  <td className="px-4 py-3 text-xs font-semibold text-slate-800">{formatMoney(transaction.amount)}</td>
                  <td className="px-4 py-3 text-xs text-slate-600">{formatDate(transaction.completedAt ?? transaction.createdAt)}</td>
                  <td className="px-4 py-3"><span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${statusBadgeClass(transaction.status)}`}>{transaction.status.replaceAll("_", " ")}</span></td>
                  <td className="px-4 py-3"><Link className="rounded-lg border border-sky-200 px-3 py-1.5 text-xs font-semibold text-sky-800 hover:bg-sky-50" href={`/account/records/transaction/${encodeURIComponent(transaction.publicId)}`}>View</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-12 text-center">
          <h2 className="text-base font-bold text-slate-800">No records in this section</h2>
          <p className="mt-1 text-sm text-slate-500">
            {section === "active-rentals"
              ? "There are no completed rentals with a listing that is currently marked RENTED."
              : "Completed purchase and rental details will appear here when ILS records them."}
          </p>
        </div>
      )}
      <CustomerPagination page={page} pageSize={pageSize} query={normalizedQuery} status={transactionStatusQuery} section={section} total={transactionPageTotal} />
    </section>
  ) : null;
  const purchaseDealsCount = dealStatusCounts
    .filter((entry) => entry.transactionType === "SALE")
    .reduce((total, entry) => total + entry._count._all, 0);
  const rentalDealsCount = dealStatusCounts
    .filter((entry) => entry.transactionType === "RENT")
    .reduce((total, entry) => total + entry._count._all, 0);
  const completedDealsCount = dealStatusCounts
    .filter((entry) => entry.status === "COMPLETED")
    .reduce((total, entry) => total + entry._count._all, 0);
  const pendingDealsCount = dealStatusCounts
    .filter((entry) => entry.status === "PENDING")
    .reduce((total, entry) => total + entry._count._all, 0);
  const dealsOverviewContent = section === "deals-overview" ? (
    <section className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <AdminStatCard icon="home" label="All Records" tone="blue" value={totalDeals} />
        <AdminStatCard icon="check" label="Completed" tone="green" value={completedDealsCount} />
        <AdminStatCard icon="clock" label="Pending" tone="yellow" value={pendingDealsCount} />
        <AdminStatCard icon="agent" label="Active Rentals" tone="violet" value={activeRentalsCount} />
      </div>
      <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="mb-5">
          <h2 className="text-base font-bold text-slate-900">Purchases and Rentals</h2>
          <p className="mt-1 text-xs text-slate-500">Transaction records currently linked to your account.</p>
        </div>
        <AdminDonutChart
          centerLabel="Records"
          slices={[
            { label: "Purchases", count: purchaseDealsCount, color: "#0ea5e9" },
            { label: "Rentals", count: rentalDealsCount, color: "#10b981" },
          ]}
        />
      </article>
      <CustomerOverviewTable
        description="The latest transaction records saved by ILS."
        emptyMessage="No purchase or rental records are available yet."
        headers={["Record", "Listing", "Type", "Amount", "Date", "Status"]}
        rows={transactions.map((transaction) => ({
          id: transaction.id,
          viewHref: `/account/records/transaction/${encodeURIComponent(transaction.publicId)}`,
          cells: [
            <Link className="font-semibold text-sky-800 hover:underline" href={`/account/records/transaction/${encodeURIComponent(transaction.publicId)}`} key="record">
              {transaction.publicId}
            </Link>,
            transaction.listing.title,
            transaction.transactionType === "RENT" ? "Rental" : "Purchase",
            formatMoney(transaction.amount),
            formatDate(transaction.completedAt ?? transaction.createdAt),
            <span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${statusBadgeClass(transaction.status)}`} key="status">
              {transaction.status.replaceAll("_", " ")}
            </span>,
          ],
        }))}
        title="Recent Transactions"
      />
      <div className="flex flex-wrap gap-2">
        <Link className="rounded-lg bg-[#073b70] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0b4d8c]" href={sectionHref("purchase-history")}>Purchase history</Link>
        <Link className="rounded-lg border border-sky-200 bg-white px-4 py-2.5 text-sm font-semibold text-sky-800 hover:bg-sky-50" href={sectionHref("rental-history")}>Rental history</Link>
      </div>
    </section>
  ) : null;
  const openConversationCount = threads.filter((thread) => thread.status === "OPEN").length;
  const inProgressConversationCount = threads.filter((thread) => thread.status === "IN_PROGRESS").length;
  const messagesOverviewContent = section === "messages-overview" ? (
    <section className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <AdminStatCard icon="users" label="Conversations" tone="blue" value={threads.length} />
        <AdminStatCard icon="clock" label="Open" tone="yellow" value={openConversationCount} />
        <AdminStatCard icon="agent" label="In Progress" tone="violet" value={inProgressConversationCount} />
        <AdminStatCard icon="check" label="Awaiting Support Reply" tone="green" value={pendingResponses} />
      </div>
      <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="mb-5">
          <h2 className="text-base font-bold text-slate-900">Conversation Status</h2>
          <p className="mt-1 text-xs text-slate-500">Status of Customer support conversations.</p>
        </div>
        <AdminDonutChart
          centerLabel="Chats"
          slices={[
            { label: "Open", count: openConversationCount, color: "#0ea5e9" },
            { label: "In Progress", count: inProgressConversationCount, color: "#8b5cf6" },
          ]}
        />
      </article>
      <CustomerOverviewTable
        description="The latest support conversations and replies."
        emptyMessage="No support conversations have been started yet."
        headers={["Subject", "Latest Message", "Updated", "Status"]}
        rows={threads.slice(0, 10).map((thread) => ({
          id: thread.id,
          viewHref: `/account/records/conversation/${encodeURIComponent(thread.publicId)}`,
          cells: [
            <Link className="font-semibold text-sky-800 hover:underline" href="/account/messages" key="subject">
              {thread.subject}
            </Link>,
            thread.messages[0]?.body || "No messages yet",
            formatDate(thread.updatedAt),
            <span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${statusBadgeClass(thread.status)}`} key="status">
              {thread.status.replaceAll("_", " ")}
            </span>,
          ],
        }))}
        title="Recent Conversations"
      />
      <div className="flex flex-wrap gap-2">
        <Link className="rounded-lg bg-[#073b70] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0b4d8c]" href="/account/messages">Open message center</Link>
        <Link className="rounded-lg border border-sky-200 bg-white px-4 py-2.5 text-sm font-semibold text-sky-800 hover:bg-sky-50" href="/whatsapp">Open WhatsApp</Link>
      </div>
    </section>
  ) : null;
  const messageSectionContent = [
    "agent-messages",
    "support-messages",
    "conversations",
  ].includes(section) ? (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sky-100 bg-sky-50 px-4 py-3">
        <p className="text-sm text-sky-950">Messages and replies stay inside your ILS account.</p>
        <div className="flex flex-wrap gap-2">
          <Link className="rounded-lg bg-sky-700 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-800" href="/account/messages">Open message center</Link>
          <Link className="rounded-lg border border-sky-300 bg-white px-4 py-2 text-xs font-semibold text-sky-800 hover:bg-sky-100" href="/whatsapp">Open WhatsApp inbox</Link>
        </div>
      </div>
      {threads.filter((thread) => {
        const hasAgent = Boolean(thread.agentId || thread.listing?.assignedAgentId);
        if (section === "agent-messages") return hasAgent;
        if (section === "support-messages") return !hasAgent;
        return true;
      }).length ? (
        <div className="grid gap-3">
          {threads.filter((thread) => {
            const hasAgent = Boolean(thread.agentId || thread.listing?.assignedAgentId);
            if (section === "agent-messages") return hasAgent;
            if (section === "support-messages") return !hasAgent;
            return true;
          }).map((thread) => (
            <article className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm" key={thread.id}>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="truncate text-sm font-bold text-slate-900">{thread.subject}</h2>
                  <span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${statusBadgeClass(thread.status)}`}>{thread.status.replaceAll("_", " ")}</span>
                </div>
                <p className="mt-1 truncate text-xs text-slate-500">{thread.messages[0]?.body || "No messages yet"}</p>
                <p className="mt-1 text-[11px] text-slate-400">Updated {formatDate(thread.updatedAt)}</p>
              </div>
              <Link
                className="rounded-lg border border-sky-200 px-3 py-2 text-xs font-semibold text-sky-800 hover:bg-sky-50"
                href={`/account/records/conversation/${encodeURIComponent(thread.publicId)}`}
              >
                View
              </Link>
            </article>
          ))}
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-12 text-center">
          <h2 className="text-base font-bold text-slate-800">No conversations in this section</h2>
          <p className="mt-1 text-sm text-slate-500">Start from a listing or contact ILS Support to begin a conversation.</p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <Link className="rounded-lg bg-[#073b70] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0b4d8c]" href={sectionHref("browse-all")}>Browse listings</Link>
            <Link className="rounded-lg border border-sky-200 px-4 py-2 text-xs font-semibold text-sky-800 hover:bg-sky-50" href="/support">Get ILS Support</Link>
          </div>
        </div>
      )}
    </section>
  ) : null;
  const notificationItems = [
    ...listingUpdateRecords
      .filter((record) => record.listing.updatedAt > record.createdAt)
      .map((record) => ({
        id: `listing-${record.listing.id}`,
        kind: "listings",
        title: "Saved listing updated",
        description: record.listing.title,
        date: record.listing.updatedAt,
        href: `/property/${encodeURIComponent(record.listing.id)}`,
        recordHref: `/account/records/listing/${encodeURIComponent(record.listing.publicId)}`,
      })),
    ...inquiries.map((inquiry) => ({
      id: `inquiry-${inquiry.id}`,
      kind: "inquiries",
      title: `Inquiry ${inquiry.status.toLowerCase()}`,
      description: inquiry.listing?.title ?? inquiry.message,
      date: inquiry.updatedAt,
      href: `/account/records/inquiry/${encodeURIComponent(inquiry.publicId)}`,
      recordHref: `/account/records/inquiry/${encodeURIComponent(inquiry.publicId)}`,
    })),
    ...threads.flatMap((thread) => {
      const latest = thread.messages[0];
      return latest && latest.authorType !== "CUSTOMER"
        ? [{
            id: `message-${thread.id}`,
            kind: "messages",
            title: "New conversation reply",
            description: thread.subject,
            date: latest.createdAt,
            href: "/account/messages",
            recordHref: `/account/records/conversation/${encodeURIComponent(thread.publicId)}`,
          }]
        : [];
    }),
    ...transactions.map((transaction) => ({
      id: `deal-${transaction.id}`,
      kind: transaction.transactionType === "RENT" ? "rentals" : "deals",
      title: `${transaction.transactionType === "RENT" ? "Rental" : "Purchase"} ${transaction.status.toLowerCase()}`,
      description: transaction.listing.title,
      date: transaction.updatedAt,
      href: `/account/records/transaction/${encodeURIComponent(transaction.publicId)}`,
      recordHref: `/account/records/transaction/${encodeURIComponent(transaction.publicId)}`,
    })),
    ...(profile && profile.updatedAt > profile.createdAt
      ? [{
          id: "profile-update",
          kind: "account",
          title: "Account profile updated",
          description: "Your customer profile information changed.",
          date: profile.updatedAt,
          href: sectionHref("profile-personal"),
          recordHref: "/account/records/profile/overview",
        }]
      : []),
    ...(kyc
      ? [{
          id: `kyc-${kyc.id}`,
          kind: "account",
          title: `Identity verification ${kyc.status.toLowerCase()}`,
          description: `${kyc.documents.length} document(s) on file`,
          date: kyc.updatedAt,
          href: sectionHref("profile-kyc"),
          recordHref: `/account/records/kyc/${encodeURIComponent(kyc.id)}`,
        }]
      : []),
  ].sort((left, right) => right.date.getTime() - left.date.getTime());
  const notificationKindBySection: Record<string, string> = {
    "notifications-listings": "listings",
    "notifications-inquiries": "inquiries",
    "notifications-messages": "messages",
    "notifications-deals": "deals",
    "notifications-rentals": "rentals",
    "notifications-account": "account",
  };
  const filteredNotifications =
    section === "notifications-all"
      ? notificationItems
      : notificationItems.filter((item) => item.kind === notificationKindBySection[section]);
  const notificationsOverviewContent = section === "notifications-overview" ? (
    <section className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <AdminStatCard icon="users" label="Recent Updates" tone="blue" value={notificationItems.length} />
        <AdminStatCard icon="home" label="Listing Updates" tone="green" value={notificationItems.filter((item) => item.kind === "listings").length} />
        <AdminStatCard icon="agent" label="Message Replies" tone="violet" value={notificationItems.filter((item) => item.kind === "messages").length} />
        <AdminStatCard icon="clock" label="Inquiry Updates" tone="yellow" value={notificationItems.filter((item) => item.kind === "inquiries").length} />
      </div>
      <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="mb-5">
          <h2 className="text-base font-bold text-slate-900">Updates by Category</h2>
          <p className="mt-1 text-xs text-slate-500">Updates derived from records linked to your account.</p>
        </div>
        <AdminDonutChart
          centerLabel="Updates"
          slices={[
            { label: "Listings", count: notificationItems.filter((item) => item.kind === "listings").length, color: "#0ea5e9" },
            { label: "Inquiries", count: notificationItems.filter((item) => item.kind === "inquiries").length, color: "#8b5cf6" },
            { label: "Messages", count: notificationItems.filter((item) => item.kind === "messages").length, color: "#f59e0b" },
            { label: "Deals", count: notificationItems.filter((item) => item.kind === "deals" || item.kind === "rentals").length, color: "#10b981" },
            { label: "Account", count: notificationItems.filter((item) => item.kind === "account").length, color: "#64748b" },
          ]}
        />
      </article>
      <CustomerOverviewTable
        description="The latest updates assembled from your account records."
        emptyMessage="No account updates have been recorded yet."
        headers={["Update", "Details", "Date"]}
        rows={notificationItems.slice(0, 10).map((notification) => ({
          id: notification.id,
          viewHref: notification.recordHref,
          cells: [
            <Link className="font-semibold text-sky-800 hover:underline" href={notification.href} key="update">
              {notification.title}
            </Link>,
            notification.description,
            formatDate(notification.date),
          ],
        }))}
        title="Recent Updates"
      />
      <Link className="inline-flex rounded-lg bg-[#073b70] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0b4d8c]" href={sectionHref("notifications-all")}>
        View all updates
      </Link>
    </section>
  ) : null;
  const notificationSectionContent = section.startsWith("notifications-") ? (
    <section>
      <div className="mb-4 rounded-xl border border-sky-100 bg-sky-50 px-4 py-3 text-xs leading-5 text-sky-950">
        Updates below are built from records in your account. The system does not currently store read/unread notification status.
      </div>
      {filteredNotifications.length ? (
        <ul className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          {filteredNotifications.slice((page - 1) * pageSize, page * pageSize).map((notification) => (
            <li className="flex items-start gap-3 border-b border-slate-100 px-4 py-4 last:border-b-0 sm:px-5" key={notification.id}>
              <span aria-hidden="true" className={`mt-1.5 size-2 shrink-0 rounded-full ${notification.kind === "messages" ? "bg-violet-500" : notification.kind === "deals" || notification.kind === "rentals" ? "bg-emerald-500" : "bg-sky-500"}`} />
              <div className="min-w-0 flex-1">
                <Link className="text-sm font-semibold text-slate-800 hover:text-sky-700" href={notification.href}>{notification.title}</Link>
                <p className="mt-1 break-words text-xs text-slate-500">{notification.description}</p>
              </div>
              <time className="shrink-0 text-[11px] text-slate-400" dateTime={notification.date.toISOString()}>{formatDate(notification.date)}</time>
              <Link
                className="shrink-0 rounded-lg border border-sky-200 px-3 py-1.5 text-xs font-semibold text-sky-800 hover:bg-sky-50"
                href={notification.recordHref}
              >
                View
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-12 text-center">
          <h2 className="text-base font-bold text-slate-800">No updates here yet</h2>
          <p className="mt-1 text-sm text-slate-500">New account activity will appear here when it is recorded.</p>
        </div>
      )}
      <CustomerPagination page={page} pageSize={pageSize} section={section} total={filteredNotifications.length} />
    </section>
  ) : null;
  const profileSectionContent = section.startsWith("profile-") ? (
    section === "profile-overview" ? (
      <section className="space-y-5">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <AdminStatCard icon="users" label="Profile Fields" tone="blue" value={`${completedProfileFields} / ${profileFieldValues.length}`} />
          <AdminStatCard icon="check" label="Account Status" tone={profile?.isActive ? "green" : "yellow"} value={profile?.isActive ? "Active" : "Inactive"} />
          <AdminStatCard icon="agent" label="Identity Verification" tone={kyc?.status === "VERIFIED" ? "green" : "yellow"} value={kyc?.status.replaceAll("_", " ") ?? "Not started"} />
          <AdminStatCard icon="home" label="Documents on File" tone="violet" value={kyc?.documents.length ?? 0} />
        </div>
        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="mb-5">
            <h2 className="text-base font-bold text-slate-900">Profile Completion</h2>
            <p className="mt-1 text-xs text-slate-500">Based on contact and location details saved in your profile.</p>
          </div>
          <AdminDonutChart
            centerLabel="Fields"
            slices={[
              { label: "Completed", count: completedProfileFields, color: "#10b981" },
              { label: "Missing", count: missingProfileFields, color: "#f59e0b" },
            ]}
          />
        </article>
        <CustomerOverviewTable
          description="Your saved customer profile and verification details."
          emptyMessage="Profile information is not available."
          headers={["Information", "Value", "Status"]}
          rows={[
            { id: "customer-id", viewHref: "/account/records/profile/overview", cells: ["Customer ID", profile?.publicId ?? "Not recorded", profile?.publicId ? "Available" : "Missing"] },
            { id: "name", viewHref: "/account/records/profile/overview", cells: ["Full name", profileValues.name, profileValues.name ? "Complete" : "Missing"] },
            { id: "contact", viewHref: "/account/records/profile/overview", cells: ["Email / Phone", [profileValues.email, profileValues.phone].filter(Boolean).join(" · ") || "Not provided", profileValues.email || profileValues.phone ? "Available" : "Missing"] },
            { id: "location", viewHref: "/account/records/profile/overview", cells: ["Location", [profileValues.village, profileValues.cell, profileValues.sector, profileValues.district, profileValues.province, profileValues.country].filter(Boolean).join(", ") || "Not provided", profileValues.district ? "Available" : "Incomplete"] },
            { id: "kyc", viewHref: kyc ? `/account/records/kyc/${encodeURIComponent(kyc.id)}` : "/account/records/profile/overview", cells: ["KYC status", kyc?.status.replaceAll("_", " ") ?? "Not started", kyc?.documents.length ? `${kyc.documents.length} document(s)` : "No documents"] },
          ]}
          title="Profile Details"
        />
        <div className="flex flex-wrap gap-2">
          <Link className="rounded-lg bg-[#073b70] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0b4d8c]" href={sectionHref("profile-personal")}>Edit personal information</Link>
          <Link className="rounded-lg border border-sky-200 bg-white px-4 py-2.5 text-sm font-semibold text-sky-800 hover:bg-sky-50" href={sectionHref("profile-kyc")}>View KYC</Link>
        </div>
      </section>
    ) : section === "profile-personal" ? (
      <CustomerProfileForm mode="personal" values={profileValues} />
    ) : section === "profile-location" ? (
      <CustomerProfileForm mode="location" values={profileValues} />
    ) : section === "profile-photo" ? (
      <CustomerProfilePhotoForm hasPhoto={Boolean(profile?.profilePhotoMimeType)} />
    ) : section === "profile-kyc" ? (
      <section className="space-y-4">
        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">Identity Verification</h2>
              <p className="mt-1 text-sm text-slate-600">Status: {kyc?.status.replaceAll("_", " ") ?? "PENDING"}</p>
              <p className="mt-1 text-xs text-slate-500">{kyc?.legalName ? `Verified name: ${kyc.legalName}` : "Submit identity documents if verification is requested."}</p>
            </div>
            <span className={`rounded-full px-3 py-1.5 text-xs font-semibold ${statusBadgeClass(kyc?.status ?? "PENDING")}`}>{kyc?.status.replaceAll("_", " ") ?? "PENDING"}</span>
          </div>
          {kyc?.documents.length ? (
            <ul className="mt-4 divide-y divide-slate-100 rounded-xl border border-slate-100">
              {kyc.documents.map((document) => (
                <li className="flex items-center justify-between gap-3 px-3 py-2.5 text-xs" key={document.id}>
                  <span className="min-w-0 truncate font-medium text-slate-700">{document.fileName}</span>
                  <span className="shrink-0 text-slate-500">{(document.size / (1024 * 1024)).toFixed(2)} MB</span>
                </li>
              ))}
            </ul>
          ) : <p className="mt-4 text-xs text-slate-500">No identity documents submitted.</p>}
          {kyc?.reviewedAt ? <p className="mt-3 text-xs text-slate-500">Last reviewed {formatDate(kyc.reviewedAt)}</p> : null}
          <KycUploadForm isLocked={kyc?.status === "VERIFIED" || kyc?.status === "BLOCKED"} />
        </article>
      </section>
    ) : (
      <section className="max-w-3xl rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <h2 className="text-base font-bold text-slate-900">Account Information</h2>
        <dl className="mt-3 grid gap-x-8 sm:grid-cols-2">
          {[
            ["Customer ID", profile?.publicId ?? "Not recorded"],
            ["Account status", profile?.isActive ? "Active" : "Inactive"],
            ["Created", formatDate(profile?.createdAt ?? new Date())],
            ["Last updated", formatDate(profile?.updatedAt ?? new Date())],
          ].map(([label, value]) => (
            <div className="border-b border-slate-100 py-3" key={label}>
              <dt className="text-xs font-semibold text-slate-500">{label}</dt>
              <dd className="mt-1 break-all text-sm text-slate-800">{value}</dd>
            </div>
          ))}
        </dl>
      </section>
    )
  ) : null;
  const preferenceRows = [
    ["Listing updates", notificationPreferences.listingUpdates],
    ["Inquiry updates", notificationPreferences.inquiryUpdates],
    ["Message updates", notificationPreferences.messageUpdates],
    ["Deal updates", notificationPreferences.dealUpdates],
    ["Account updates", notificationPreferences.accountUpdates],
  ] as const;
  const enabledPreferenceCount = preferenceRows.filter(([, enabled]) => enabled).length;
  const settingsSectionContent = section.startsWith("settings-") ? (
    section === "settings-overview" ? (
      <section className="space-y-5">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <AdminStatCard icon="check" label="Enabled Preferences" tone="green" value={`${enabledPreferenceCount} / ${preferenceRows.length}`} />
          <AdminStatCard icon="users" label="Contact Methods" tone="blue" value={`${Number(Boolean(profileValues.email)) + Number(Boolean(profileValues.phone))} / 2`} />
          <AdminStatCard icon="clock" label="Session Controls" tone="violet" value="Available" />
          <AdminStatCard icon="agent" label="Two-Factor Auth" tone="yellow" value="Unavailable" />
        </div>
        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="mb-5">
            <h2 className="text-base font-bold text-slate-900">Notification Preferences</h2>
            <p className="mt-1 text-xs text-slate-500">Current preferences saved for your account.</p>
          </div>
          <AdminDonutChart
            centerLabel="Options"
            slices={[
              { label: "Enabled", count: enabledPreferenceCount, color: "#10b981" },
              { label: "Disabled", count: preferenceRows.length - enabledPreferenceCount, color: "#f59e0b" },
            ]}
          />
        </article>
        <CustomerOverviewTable
          description="Manage these preferences in Settings → Notification Preferences."
          emptyMessage="No account preferences are available."
          headers={["Preference", "Saved value", "Manage"]}
          rows={[
            ...preferenceRows.map(([label, enabled]) => ({
              id: label,
              viewHref: `/account/records/preference/${encodeURIComponent(label.toLowerCase().replaceAll(" ", "-"))}`,
              cells: [
                label,
                <span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${enabled ? "bg-emerald-50 text-emerald-800" : "bg-slate-100 text-slate-600"}`} key="value">
                  {enabled ? "Enabled" : "Disabled"}
                </span>,
                <Link className="font-semibold text-sky-800 hover:underline" href={sectionHref("settings-notifications")} key="action">Edit</Link>,
              ],
            })),
            {
              id: "two-factor",
              viewHref: "/account/records/preference/two-factor",
              cells: ["Two-factor authentication", "Not currently available", <Link className="font-semibold text-sky-800 hover:underline" href={sectionHref("settings-security")} key="action">Details</Link>],
            },
            {
              id: "privacy",
              viewHref: "/account/records/preference/privacy",
              cells: ["Customer data privacy", "Account-scoped records", <Link className="font-semibold text-sky-800 hover:underline" href={sectionHref("settings-privacy")} key="action">Details</Link>],
            },
          ]}
          title="Account Settings Summary"
        />
        <div className="flex flex-wrap gap-2">
          <Link className="rounded-lg bg-[#073b70] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0b4d8c]" href={sectionHref("settings-password")}>Change password</Link>
          <Link className="rounded-lg border border-sky-200 bg-white px-4 py-2.5 text-sm font-semibold text-sky-800 hover:bg-sky-50" href={sectionHref("settings-sessions")}>Manage sessions</Link>
        </div>
      </section>
    ) : section === "settings-account" ? (
      <section className="max-w-3xl rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <h2 className="text-base font-bold text-slate-900">Account Settings</h2>
        <p className="mt-2 text-sm text-slate-600">Update the contact details used for your ILS account.</p>
        <dl className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl bg-slate-50 p-4"><dt className="text-xs text-slate-500">Email</dt><dd className="mt-1 break-all text-sm font-semibold text-slate-800">{profileValues.email || "Not provided"}</dd></div>
          <div className="rounded-xl bg-slate-50 p-4"><dt className="text-xs text-slate-500">Phone</dt><dd className="mt-1 text-sm font-semibold text-slate-800">{profileValues.phone || "Not provided"}</dd></div>
        </dl>
        <Link className="mt-4 inline-flex rounded-lg bg-[#073b70] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0b4d8c]" href={sectionHref("profile-personal")}>Edit personal information</Link>
      </section>
    ) : section === "settings-password" ? (
      <CustomerPasswordForm />
    ) : section === "settings-security" ? (
      <section className="max-w-3xl rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <h2 className="text-base font-bold text-slate-900">Security</h2>
        <p className="mt-2 text-sm leading-6 text-slate-600">Customer two-factor authentication is not currently available. You can protect your account by using a strong unique password and signing out sessions you no longer recognize.</p>
        <Link className="mt-4 inline-flex rounded-lg bg-[#073b70] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0b4d8c]" href={sectionHref("settings-password")}>Change password</Link>
      </section>
    ) : section === "settings-sessions" ? (
      <section className="max-w-3xl rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <h2 className="text-base font-bold text-slate-900">Login Sessions</h2>
        <p className="mt-1 text-xs text-slate-500">Active sessions for your account. Device details are not stored.</p>
        <ul className="mt-4 divide-y divide-slate-100 rounded-xl border border-slate-100">
          {customerSessions.map((session) => (
            <li className="flex flex-wrap items-center justify-between gap-3 px-4 py-3" key={session.tokenHash}>
              <div>
                <p className="text-sm font-semibold text-slate-800">{session.tokenHash === currentSessionHash ? "This session" : "Other session"}</p>
                <p className="mt-1 text-xs text-slate-500">Started {formatDate(session.createdAt)} · Expires {formatDate(session.expiresAt)}</p>
              </div>
              {session.tokenHash === currentSessionHash ? <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-semibold text-emerald-800">Current</span> : null}
            </li>
          ))}
          {!customerSessions.length ? <li className="px-4 py-5 text-sm text-slate-500">No active sessions found.</li> : null}
        </ul>
        <div className="mt-4"><RevokeOtherCustomerSessionsButton /></div>
      </section>
    ) : section === "settings-notifications" ? (
      <CustomerNotificationPreferencesForm initialPreferences={notificationPreferences} />
    ) : (
      <section className="max-w-3xl rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <h2 className="text-base font-bold text-slate-900">Privacy Settings</h2>
        <p className="mt-2 text-sm leading-6 text-slate-600">Your saved listings, inquiries, messages, and transaction records are scoped to your account. Other Customers cannot access them.</p>
        <div className="mt-5 border-t border-slate-100 pt-4">
          <p className="mb-3 text-sm font-semibold text-slate-800">Recently viewed activity</p>
          <p className="mb-3 text-xs text-slate-500">Clear this history at any time. It does not remove saved listings or inquiries.</p>
          <ClearCustomerHistoryButton />
        </div>
      </section>
    )
  ) : null;

  return (
    <div className="min-h-screen bg-[#f7f9fc] text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 shadow-sm backdrop-blur">
        <div className="mx-auto flex max-w-[1600px] items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
          <Link className="flex min-w-0 items-center gap-3" href="/account">
            <Image
              alt={`${siteName} logo`}
              className="size-10 shrink-0 rounded-lg bg-white object-contain"
              height={40}
              src={logoPath}
              unoptimized
              width={40}
            />
            <span className="hidden min-w-0 sm:block">
              <span className="block truncate text-sm font-bold text-[#092f57]">{siteName}</span>
              <span className="block text-xs text-slate-500">Customer Dashboard</span>
            </span>
          </Link>
          <div className="flex items-center gap-3">
            <div className="hidden text-right sm:block">
              <p className="max-w-48 truncate text-sm font-semibold text-slate-800">{customer.name}</p>
              <p className="text-xs text-slate-500">Customer</p>
            </div>
            <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-full bg-sky-100 text-sm font-bold text-sky-800">
              {customer.name.trim().slice(0, 1).toUpperCase()}
            </span>
            <AccountLogoutButton />
          </div>
        </div>
      </header>

      <div className="flex min-h-screen w-full flex-col lg:flex-row">
        <CustomerSidebar customerName={customer.name} section={section} />

        <main className="min-w-0 flex-1 px-3 py-4 sm:px-6 sm:py-6 lg:px-8">
          <div className="mx-auto w-full max-w-[1600px]">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.12em] text-sky-700">Customer account</p>
              <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-[#092f57] sm:text-3xl">
                {section === "overview" ? `Welcome back, ${customer.name}` : getCustomerSectionLabel(section)}
              </h1>
              <p className="mt-1 text-sm text-slate-500">
                {section === "overview"
                  ? "Find a property, connect with ILS, and follow your activity."
                  : customerSectionDescriptions[section] ?? "Your account information and activity, in one place."}
              </p>
            </div>
            {section === "overview" ? (
              <Link className="rounded-lg bg-[#073b70] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#0b4d8c]" href={sectionHref("browse-all")}>
                Browse listings
              </Link>
            ) : null}
          </div>

          {section === "overview" ? (
            <div className="space-y-5">
              <section aria-label="Customer summary" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <AdminStatCard icon="users" label="My Inquiries" tone="blue" value={inquiryStatusCounts.reduce((sum, entry) => sum + entry._count._all, 0)} />
                <AdminStatCard icon="clock" label="Active Inquiries" tone="yellow" value={(inquiryCounts.get("OPEN") ?? 0) + (inquiryCounts.get("ASSIGNED") ?? 0)} />
                <AdminStatCard icon="check" label="Pending Responses" tone="violet" value={pendingResponses} />
                <AdminStatCard icon="home" label="Completed Purchases" tone="green" value={completedSales} />
                <AdminStatCard icon="home" label="Completed Rentals" tone="blue" value={completedRentals} />
                <AdminStatCard icon="clock" label="Active Rentals" tone="yellow" value={activeRentalsCount} />
                <AdminStatCard icon="agent" label="Saved Listings" tone="violet" value={savedListingsCount} />
                <AdminStatCard icon="home" label="Recently Viewed" tone="green" value={recentlyViewedCount} />
              </section>

              <section className="grid gap-5 xl:grid-cols-2">
                <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
                  <div className="mb-5">
                    <h2 className="text-base font-bold text-slate-900">Inquiries Overview</h2>
                    <p className="mt-1 text-xs text-slate-500">Status of your listing inquiries</p>
                  </div>
                  <AdminDonutChart
                    centerLabel="Inquiries"
                    slices={[
                      { label: "Open", count: inquiryCounts.get("OPEN") ?? 0, color: "#0ea5e9" },
                      { label: "Assigned", count: inquiryCounts.get("ASSIGNED") ?? 0, color: "#8b5cf6" },
                      { label: "Closed", count: inquiryCounts.get("CLOSED") ?? 0, color: "#10b981" },
                    ]}
                  />
                </article>
                <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
                  <div className="mb-5">
                    <h2 className="text-base font-bold text-slate-900">Purchases vs Rentals</h2>
                    <p className="mt-1 text-xs text-slate-500">Completed transactions recorded for your account</p>
                  </div>
                  <AdminDonutChart
                    centerLabel="Deals"
                    slices={[
                      { label: "Purchases", count: completedSales, color: "#0ea5e9" },
                      { label: "Rentals", count: completedRentals, color: "#10b981" },
                    ]}
                  />
                </article>
                <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:col-span-2 sm:p-6">
                  <div className="mb-5">
                    <h2 className="text-base font-bold text-slate-900">Monthly Activity</h2>
                    <p className="mt-1 text-xs text-slate-500">Your inquiries and recorded transactions over the last six months</p>
                  </div>
                  <AdminGroupedBarChart
                    items={activityChartItems}
                    series={[
                      { label: "Inquiries", color: "#0ea5e9" },
                      { label: "Transactions", color: "#10b981" },
                    ]}
                  />
                </article>
              </section>

              <section className="grid gap-5 xl:grid-cols-[1.2fr_1fr]">
                <article className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                  <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
                    <div>
                      <h2 className="text-base font-bold text-slate-900">Recent Activity</h2>
                      <p className="mt-1 text-xs text-slate-500">Updates connected to your account</p>
                    </div>
                  </div>
                  {recentActivities.length ? (
                    <ul className="divide-y divide-slate-100">
                      {recentActivities.map((activity) => (
                        <li className="flex items-start gap-3 px-5 py-3.5" key={activity.id}>
                          <span aria-hidden="true" className="mt-1.5 size-2 shrink-0 rounded-full bg-sky-500" />
                          <div className="min-w-0 flex-1">
                            <Link className="text-sm font-semibold text-slate-800 hover:text-sky-700" href={activity.href}>{activity.title}</Link>
                            <p className="mt-0.5 truncate text-xs text-slate-500">{activity.description}</p>
                          </div>
                          <time className="shrink-0 text-[11px] text-slate-400" dateTime={activity.date.toISOString()}>{formatDate(activity.date)}</time>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="px-5 py-8 text-center text-sm text-slate-500">Your account activity will appear here.</p>
                  )}
                </article>

                <article className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                  <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
                    <div>
                      <h2 className="text-base font-bold text-slate-900">My Recent Inquiries</h2>
                      <p className="mt-1 text-xs text-slate-500">The latest listings you contacted ILS about</p>
                    </div>
                    <Link className="shrink-0 text-xs font-semibold text-sky-700 hover:underline" href={sectionHref("inquiries")}>View all</Link>
                  </div>
                  {inquiries.length ? (
                    <ul className="divide-y divide-slate-100">
                      {inquiries.slice(0, 5).map((inquiry) => (
                        <li className="flex items-start justify-between gap-3 px-5 py-3.5" key={inquiry.id}>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-slate-800">{inquiry.listing?.title ?? "General inquiry"}</p>
                            <p className="mt-1 text-xs text-slate-500">{inquiry.assignedAgent?.name ? `Agent: ${inquiry.assignedAgent.name}` : "Waiting for assignment"} · {formatDate(inquiry.createdAt)}</p>
                          </div>
                          <span className="shrink-0 rounded-full bg-sky-50 px-2.5 py-1 text-[10px] font-semibold text-sky-800">{inquiry.status.replaceAll("_", " ")}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <div className="px-5 py-8 text-center">
                      <p className="text-sm text-slate-500">You have not sent a listing inquiry yet.</p>
                      <Link className="mt-3 inline-flex rounded-lg bg-sky-600 px-3 py-2 text-xs font-semibold text-white hover:bg-sky-700" href={sectionHref("browse-all")}>Explore listings</Link>
                    </div>
                  )}
                </article>
              </section>

              <section>
                <div className="mb-3 flex items-end justify-between gap-3">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">Recommended Listings</h2>
                    <p className="mt-1 text-xs text-slate-500">Recently popular approved listings</p>
                  </div>
                  <Link className="text-xs font-semibold text-sky-700 hover:underline" href={sectionHref("browse-all")}>Browse all</Link>
                </div>
                {recommendedListings.length ? (
                  <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                    {recommendedListings.map((listing) => (
                      <CustomerListingCard
                        key={listing.id}
                        listing={toListingCardData(listing)}
                        saved={savedRecommendedIds.has(listing.id)}
                      />
                    ))}
                  </div>
                ) : (
                  <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-8 text-center text-sm text-slate-500">No approved listings are available right now.</div>
                )}
              </section>

              <div className="grid gap-3 sm:grid-cols-2">
                <Link className="rounded-xl border border-sky-200 bg-white p-4 text-sm font-semibold text-sky-800 shadow-sm transition hover:bg-sky-50" href="/account/messages">
                  Open Customer Messages
                  <span className="mt-1 block text-xs font-normal text-slate-500">Continue a conversation with your Agent or ILS Support.</span>
                </Link>
                <Link className="rounded-xl border border-sky-200 bg-white p-4 text-sm font-semibold text-sky-800 shadow-sm transition hover:bg-sky-50" href="/whatsapp">
                  Open WhatsApp Messages
                  <span className="mt-1 block text-xs font-normal text-slate-500">Message your configured support contact inside ILS.</span>
                </Link>
              </div>
            </div>
          ) : browseOverviewContent ? (
            browseOverviewContent
          ) : interestsOverviewContent ? (
            interestsOverviewContent
          ) : dealsOverviewContent ? (
            dealsOverviewContent
          ) : messagesOverviewContent ? (
            messagesOverviewContent
          ) : notificationsOverviewContent ? (
            notificationsOverviewContent
          ) : listingSectionContent ? (
            listingSectionContent
          ) : inquirySectionContent ? (
            inquirySectionContent
          ) : transactionSectionContent ? (
            transactionSectionContent
          ) : messageSectionContent ? (
            messageSectionContent
          ) : notificationSectionContent ? (
            notificationSectionContent
          ) : profileSectionContent ? (
            profileSectionContent
          ) : settingsSectionContent ? (
            settingsSectionContent
          ) : (
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
              <h2 className="text-lg font-bold text-slate-900">{getCustomerSectionLabel(section)}</h2>
              <p className="mt-2 text-sm text-slate-600">
                This customer area is being connected to your account records. No sample or unverified records are shown.
              </p>
            </section>
          )}
          </div>
        </main>
      </div>

      <footer className="mt-8 bg-[#092f57] px-5 py-4 text-center text-xs text-blue-100/80">
        {siteName} · Customer Panel
      </footer>
    </div>
  );
}

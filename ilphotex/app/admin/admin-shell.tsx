import Image from "next/image";
import type { ReactNode } from "react";
import type { AdminActiveSection } from "./admin-navigation";
import AdminMobileMenu from "./admin-mobile-menu";
import AdminSidebar from "./admin-sidebar";
import LogoutButton from "./logout-button";
import { getPrisma } from "@/lib/prisma";

export default async function AdminShell({
  active,
  currentSubsection,
  adminName,
  title,
  breadcrumb,
  children,
}: {
  active: AdminActiveSection;
  currentSubsection?: string;
  adminName: string;
  title: string;
  breadcrumb: string;
  children: ReactNode;
}) {
  const branding = await getPrisma().systemSetting.findMany({
    where: {
      key: {
        in: [
          "brand_primary_color",
          "brand_accent_color",
          "brand_logo_url",
          "brand_favicon_url",
          "ils_name",
          "timezone",
          "date_format",
        ],
      },
    },
    select: { key: true, value: true },
  });
  const brandingValues = new Map(branding.map(({ key, value }) => [key, value]));
  const configuredPrimary = brandingValues.get("brand_primary_color") ?? "";
  const configuredAccent = brandingValues.get("brand_accent_color") ?? "";
  const primaryColor = /^#[\da-f]{6}$/i.test(configuredPrimary)
    ? configuredPrimary
    : "#2878a6";
  const accentColor = /^#[\da-f]{6}$/i.test(configuredAccent)
    ? configuredAccent
    : "#e7f0f9";
  const siteName = brandingValues.get("ils_name")?.trim() || "ILS Rwanda House Land";
  const logoPath = brandingValues.get("brand_logo_url") || "/ils-rwanda-logo.png";
  const faviconPath =
    brandingValues.get("brand_favicon_url") || "/ils-rwanda-logo.png";
  const requestedTimeZone = brandingValues.get("timezone") ?? "Africa/Kigali";
  let timeZone = "Africa/Kigali";
  try {
    new Intl.DateTimeFormat("en", { timeZone: requestedTimeZone });
    timeZone = requestedTimeZone;
  } catch {
    timeZone = "Africa/Kigali";
  }
  const dateFormat = brandingValues.get("date_format") ?? "DD/MM/YYYY";
  const dateParts = new Intl.DateTimeFormat("en", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  })
    .formatToParts(new Date())
    .reduce<Record<string, string>>((parts, part) => {
      if (part.type !== "literal") parts[part.type] = part.value;
      return parts;
    }, {});
  const adminDate =
    dateFormat === "MM/DD/YYYY"
      ? `${dateParts.month}/${dateParts.day}/${dateParts.year}`
      : dateFormat === "YYYY-MM-DD"
        ? `${dateParts.year}-${dateParts.month}-${dateParts.day}`
        : `${dateParts.day}/${dateParts.month}/${dateParts.year}`;
  const adminTime = new Intl.DateTimeFormat("en", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date());
  return (
    <>
      <title>{`${title} · ${siteName}`}</title>
      <link rel="icon" href={faviconPath} />
      <div className="flex min-h-screen bg-[#f7f9fc] text-slate-900">
        <AdminSidebar
          active={active}
          currentSubsection={currentSubsection}
          key={active}
        />

        <section className="flex min-h-screen min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 py-3.5 sm:px-7 lg:px-9">
          <div className="flex min-w-0 items-center gap-3">
            <AdminMobileMenu
              active={active}
              currentSubsection={currentSubsection}
              key={active}
              logoPath={logoPath}
              primaryColor={primaryColor}
              siteName={siteName}
            />
            <Image
              alt={`${siteName} logo`}
              className="size-9 shrink-0 rounded bg-white object-contain"
              height={36}
              src={logoPath}
              width={36}
            />
            <div className="min-w-0">
              <p className="text-xs font-medium text-slate-500">{breadcrumb}</p>
              <h1
                className="mt-0.5 truncate text-lg font-bold tracking-tight sm:text-xl"
                style={{ color: primaryColor }}
              >
                {title}
              </h1>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2.5 sm:gap-3">
            <div className="hidden text-right sm:block">
              <p className="max-w-40 truncate text-sm font-semibold text-slate-800">
                {adminName}
              </p>
              <p className="text-xs text-slate-500">Super Admin</p>
            </div>
            <span
              aria-hidden="true"
              className="flex size-9 items-center justify-center rounded-full text-sm font-bold"
              style={{ backgroundColor: accentColor, color: primaryColor }}
            >
              {adminName.trim().slice(0, 1).toUpperCase()}
            </span>
            <LogoutButton />
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-7 sm:py-8 lg:px-9">
          {children}
        </main>
        <footer
          className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 px-5 py-3.5 text-center text-xs text-white/80"
          style={{ backgroundColor: primaryColor }}
        >
          <span>{siteName} · Super Admin</span>
          <span aria-label="System date and time">
            {adminDate} · {adminTime} ({timeZone})
          </span>
        </footer>
      </section>
      </div>
    </>
  );
}

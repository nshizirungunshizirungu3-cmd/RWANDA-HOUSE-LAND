import Image from "next/image";
import type { ReactNode } from "react";
import AgentSidebar from "./agent-sidebar";
import type { AgentSection } from "./agent-navigation";
import AccountLogoutButton from "@/app/account/logout-button";
import { getPrisma } from "@/lib/prisma";

export default async function AgentShell({
  active,
  currentSubsection,
  agentName,
  title,
  children,
}: {
  active: AgentSection;
  currentSubsection: string;
  agentName: string;
  title: string;
  children: ReactNode;
}) {
  const settings = await getPrisma().systemSetting.findMany({
    where: { key: { in: ["ils_name", "brand_logo_url", "brand_primary_color"] } },
    select: { key: true, value: true },
  });
  const values = new Map(settings.map(({ key, value }) => [key, value]));
  const siteName = values.get("ils_name")?.trim() || "Rwanda House Land";
  const logoPath = values.get("brand_logo_url") || "/ils-rwanda-logo.png";
  const configuredColor = values.get("brand_primary_color") ?? "";
  const primaryColor = /^#[\da-f]{6}$/i.test(configuredColor)
    ? configuredColor
    : "#2878a6";

  return (
    <div className="flex min-h-screen bg-[#f7f9fc] text-slate-900">
      <AgentSidebar
        active={active}
        currentSubsection={currentSubsection}
        key={active}
        logoPath={logoPath}
        siteName={siteName}
      />
      <section className="flex min-h-screen min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3.5 sm:px-7 lg:px-9">
          <div className="flex min-w-0 items-center gap-3">
            <AgentSidebar
              active={active}
              currentSubsection={currentSubsection}
              key={`${active}-mobile`}
              logoPath={logoPath}
              mobileOnly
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
              <p className="truncate text-xs font-medium text-slate-500">
                ILS Agent Panel
              </p>
              <h1
                className="mt-0.5 truncate text-lg font-bold tracking-tight sm:text-xl"
                style={{ color: primaryColor }}
              >
                {title}
              </h1>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <div className="hidden text-right sm:block">
              <p className="max-w-40 truncate text-sm font-semibold text-slate-800">
                {agentName}
              </p>
              <p className="text-xs text-slate-500">Agent</p>
            </div>
            <span
              aria-hidden="true"
              className="flex size-9 items-center justify-center rounded-full bg-blue-50 text-sm font-bold text-[#1768ac]"
            >
              {agentName.trim().slice(0, 1).toUpperCase()}
            </span>
            <AccountLogoutButton />
          </div>
        </header>
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-7 sm:py-8 lg:px-9">
          {children}
        </main>
        <footer className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 bg-[#075d91] px-5 py-3.5 text-center text-xs text-white/85">
          {siteName} · Agent Panel · {new Date().toLocaleDateString("en-RW", { timeZone: "Africa/Kigali" })}
        </footer>
      </section>
    </div>
  );
}

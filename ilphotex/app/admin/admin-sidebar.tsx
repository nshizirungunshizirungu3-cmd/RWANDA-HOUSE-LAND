"use client";

import Image from "next/image";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import {
  adminSections,
  subNavigation,
  type AdminActiveSection,
} from "./admin-navigation";

const sectionIcons: Record<string, ReactNode> = {
  OV: (
    <>
      <path d="M4 19V5m0 14h17" />
      <path d="m7 15 4-4 3 2 5-6" />
    </>
  ),
  LI: (
    <>
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <path d="M14 2v6h6M8 13h8M8 17h8" />
    </>
  ),
  SE: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21a8 8 0 0 1 16 0" />
    </>
  ),
  AG: (
    <>
      <rect x="3" y="7" width="18" height="14" rx="2" />
      <path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 12h18" />
    </>
  ),
  CU: (
    <>
      <path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
      <circle cx="10" cy="7" r="4" />
      <path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
    </>
  ),
  KY: (
    <>
      <path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z" />
      <path d="m9 12 2 2 4-4" />
    </>
  ),
  PA: (
    <>
      <rect x="2" y="5" width="20" height="14" rx="2" />
      <path d="M2 10h20M6 15h4" />
    </>
  ),
  ME: (
    <>
      <path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5Z" />
    </>
  ),
  RE: (
    <>
      <path d="M4 19V5m0 14h17" />
      <path d="M8 16v-4m5 4V8m5 8V5" />
    </>
  ),
  ST: (
    <>
      <circle cx="9" cy="8" r="3" />
      <path d="M3 20v-1a6 6 0 0 1 12 0v1M16 5a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 5v1" />
    </>
  ),
  SY: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.7a8 8 0 0 1-1.7 1l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.7-1l-1.7.7-1.4-2.4 1.4-1.1A8 8 0 0 1 7 13l-1.8-.3V9.9L7 9.6a8 8 0 0 1 .8-1.7L6.4 6.5 7.8 4l1.7.7a8 8 0 0 1 1.7-1l.3-1.7h2.8l.3 1.7a8 8 0 0 1 1.7 1L18 4l1.4 2.5L18 7.6a8 8 0 0 1 .8 1.7l1.8.3v2.8l-1.8.3a8 8 0 0 1-.8 2.3Z" />
    </>
  ),
  AU: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </>
  ),
  MO: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M7 15v2m5-6v6m5-9v9M7 11l3-3 3 2 4-5" />
    </>
  ),
};

function SectionIcon({ short }: { short: string }) {
  return (
    <svg
      aria-hidden="true"
      className="size-[18px] shrink-0"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.8"
      viewBox="0 0 24 24"
    >
      {sectionIcons[short]}
    </svg>
  );
}

const subNavigationIcons: Record<string, ReactNode> = {
  overview: (
    <>
      <path d="M4 19V5m0 14h17" />
      <path d="m7 15 4-4 3 2 5-6" />
    </>
  ),
  all: (
    <>
      <circle cx="9" cy="8" r="3" />
      <path d="M3 20v-1a6 6 0 0 1 12 0v1m2-9a3 3 0 1 0 0-6m1 9a5 5 0 0 1 3 4v1" />
    </>
  ),
  registration: (
    <>
      <path d="M8 4h8l4 4v12H4V4h4Z" />
      <path d="M8 12h8m-8 4h8" />
    </>
  ),
  assignment: (
    <>
      <circle cx="7" cy="7" r="3" />
      <circle cx="17" cy="17" r="3" />
      <path d="M10 7h3a4 4 0 0 1 4 4v3" />
    </>
  ),
  listings: (
    <>
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <path d="M14 2v6h6M8 13h8M8 17h8" />
    </>
  ),
  payments: (
    <>
      <rect x="2" y="5" width="20" height="14" rx="2" />
      <path d="M2 10h20M6 15h4" />
    </>
  ),
  "all-info": (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21a8 8 0 0 1 16 0M18 5h4m-2-2v4" />
    </>
  ),
  messages: (
    <>
      <path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5Z" />
    </>
  ),
  support: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.5 9a2.5 2.5 0 1 1 4.7 1.2c-.7 1.2-2.2 1.4-2.2 3.3m0 3h.01" />
    </>
  ),
  location: (
    <>
      <path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z" />
      <circle cx="12" cy="10" r="2.5" />
    </>
  ),
  audit: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </>
  ),
};

function SubNavigationIcon({ id }: { id: string }) {
  return (
    <svg
      aria-hidden="true"
      className="size-3.5 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.6"
      viewBox="0 0 24 24"
    >
      {subNavigationIcons[id] ?? subNavigationIcons.all}
    </svg>
  );
}

export default function AdminSidebar({
  active,
  currentSubsection,
}: {
  active: AdminActiveSection;
  currentSubsection?: string;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [expandedSection, setExpandedSection] =
    useState<AdminActiveSection | null>(active);

  return (
    <aside
      className={`sticky top-0 hidden h-screen shrink-0 flex-col bg-[#075d91] text-white shadow-xl shadow-slate-900/10 transition-[width] duration-200 lg:flex ${
        collapsed ? "w-[78px]" : "w-[276px]"
      }`}
    >
      <Link
        aria-label="Rwanda House Land home"
        className={`flex h-20 shrink-0 items-center bg-[#edf0f0] ${
          collapsed ? "justify-center px-2" : "gap-3 px-5"
        }`}
        href="/"
      >
        <Image
          alt="ILS Rwanda House Land"
          className="h-12 w-[72px] shrink-0 rounded bg-white object-contain"
          height={768}
          priority
          src="/ils-rwanda-logo.png"
          width={1152}
        />
        {!collapsed ? (
          <span className="min-w-0 text-[#075d91]">
            <span className="block truncate text-sm font-bold">
              Rwanda House Land
            </span>
            <span className="mt-0.5 block text-[11px] font-medium text-slate-500">
              Super Admin
            </span>
          </span>
        ) : null}
      </Link>

      <div
        className={`flex shrink-0 items-center ${
          collapsed ? "justify-center px-2" : "justify-between px-4"
        } py-4`}
      >
        {!collapsed ? (
          <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-blue-100/65">
            Workspace
          </span>
        ) : null}
        <button
          aria-expanded={!collapsed}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className="flex size-8 items-center justify-center rounded-lg bg-white/10 text-lg text-white transition hover:bg-white/20 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/25"
          onClick={() => setCollapsed((value) => !value)}
          type="button"
        >
          <svg
            aria-hidden="true"
            className={`size-4 transition-transform ${
              collapsed ? "rotate-180" : ""
            }`}
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="2"
          >
            <path d="m14 7-5 5 5 5" />
            <path d="m20 7-5 5 5 5" />
          </svg>
        </button>
      </div>

      <nav
        aria-label="Admin navigation"
        className="flex-1 space-y-1 overflow-y-auto px-3 pb-4"
      >
        {adminSections.map((item) => {
          if (item.href) {
            const section: AdminActiveSection = item.id;
            const isActive = section === active;
            const isExpanded = expandedSection === section;

            return (
              <div key={item.label}>
                <div
                  className={`flex items-center rounded-lg transition ${
                    isActive ? "bg-[#2878a6]" : "hover:bg-white/10"
                  }`}
                >
                  <Link
                    aria-current={isActive ? "page" : undefined}
                    className={`flex min-w-0 flex-1 items-center gap-3 py-3 text-[13px] font-medium ${
                      collapsed ? "justify-center px-2" : "px-3"
                    }`}
                    href={item.href}
                    title={collapsed ? item.label : undefined}
                  >
                    <SectionIcon short={item.short} />
                    {!collapsed ? (
                      <span className="truncate">{item.label}</span>
                    ) : null}
                  </Link>
                  {!collapsed ? (
                    <button
                      aria-expanded={isExpanded}
                      aria-label={`${isExpanded ? "Collapse" : "Expand"} ${item.label} submenu`}
                      className="mr-2 flex size-7 shrink-0 items-center justify-center rounded-md text-blue-100/75 transition hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50"
                      onClick={() =>
                        setExpandedSection((current) =>
                          current === section ? null : section,
                        )
                      }
                      type="button"
                    >
                      <svg
                        aria-hidden="true"
                        className={`size-3.5 transition-transform ${
                          isExpanded ? "rotate-180" : ""
                        }`}
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="2"
                      >
                        <path d="m6 9 6 6 6-6" />
                      </svg>
                    </button>
                  ) : null}
                </div>
                {!collapsed && isExpanded ? (
                  <div className="ml-3 mt-1 border-l border-white/20 py-1 pl-3">
                    {subNavigation[section].map((subitem) => {
                      const isSubActive =
                        section === active &&
                        subitem.id === currentSubsection;
                      return (
                        <Link
                          aria-current={isSubActive ? "page" : undefined}
                          className={`flex items-center gap-2 rounded-md px-2.5 py-2 text-xs transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 ${
                            isSubActive
                              ? "bg-white/15 font-semibold text-white"
                              : "text-blue-50/85 hover:bg-white/10 hover:text-white"
                          }`}
                          href={subitem.href}
                          key={subitem.id}
                        >
                          <SubNavigationIcon id={subitem.id} />
                          <span className="truncate">{subitem.label}</span>
                        </Link>
                      );
                    })}
                  </div>
                ) : null}
              </div>
            );
          }

          return null;
        })}
        <Link
          className={`flex items-center gap-3 rounded-lg py-3 text-[13px] font-medium text-emerald-100 transition hover:bg-white/10 hover:text-white ${
            collapsed ? "justify-center px-2" : "px-3"
          }`}
          href="/whatsapp"
          title={collapsed ? "WhatsApp Messages" : undefined}
        >
          <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-white/10 text-[10px] font-bold">WA</span>
          {!collapsed ? <span className="truncate">WhatsApp Messages</span> : null}
        </Link>
        <Link className={`flex items-center gap-3 rounded-lg py-3 text-[13px] font-medium text-blue-50/85 transition hover:bg-white/10 hover:text-white ${collapsed ? "justify-center px-2" : "px-3"}`} href="/support" title={collapsed ? "Get Support" : undefined}>
          <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-white/10 text-[10px] font-bold">?</span>
          {!collapsed ? <span className="truncate">Get Support</span> : null}
        </Link>
      </nav>

      <div
        className={`shrink-0 border-t border-white/15 py-4 ${
          collapsed ? "px-2 text-center" : "px-5"
        }`}
      >
        <Link
          className="text-xs font-medium text-blue-50/80 transition hover:text-white"
          href="/"
          title={collapsed ? "Back to website" : undefined}
        >
          {collapsed ? "↗" : "Back to website"}
        </Link>
      </div>
    </aside>
  );
}

"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { customerNavigation } from "./customer-navigation";

const groupIcons: Record<string, ReactNode> = {
  overview: (
    <>
      <path d="M4 19V5m0 14h17" />
      <path d="m7 15 4-4 3 2 5-6" />
    </>
  ),
  browse: (
    <>
      <path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1Z" />
      <path d="M9 21v-8h6v8" />
    </>
  ),
  interests: (
    <>
      <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z" />
    </>
  ),
  deals: (
    <>
      <rect x="3" y="6" width="18" height="14" rx="2" />
      <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m-13 5h18m-11 0v2h4v-2" />
    </>
  ),
  messages: (
    <>
      <path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5Z" />
    </>
  ),
  notifications: (
    <>
      <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-8 12a2 2 0 0 0 4 0" />
    </>
  ),
  profile: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21a8 8 0 0 1 16 0" />
    </>
  ),
  settings: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.7a8 8 0 0 1-1.7 1l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.7-1l-1.7.7-1.4-2.4 1.4-1.1A8 8 0 0 1 7 13l-1.8-.3V9.9L7 9.6a8 8 0 0 1 .8-1.7L6.4 6.5 7.8 4l1.7.7a8 8 0 0 1 1.7-1l.3-1.7h2.8l.3 1.7a8 8 0 0 1 1.7 1L18 4l1.4 2.5L18 7.6a8 8 0 0 1 .8 1.7l1.8.3v2.8l-1.8.3a8 8 0 0 1-.8 2.3Z" />
    </>
  ),
};

function CustomerGroupIcon({ id }: { id: string }) {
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
      {groupIcons[id]}
    </svg>
  );
}

function CustomerLinks({
  section,
  collapsed = false,
}: {
  section: string;
  collapsed?: boolean;
}) {
  const activeGroup = customerNavigation.find((group) =>
    group.items.some((item) => item.id === section),
  );
  const [expandedGroup, setExpandedGroup] = useState<string | null>(
    activeGroup?.id ?? null,
  );

  return (
    <nav
      aria-label="Customer dashboard"
      className="min-h-0 flex-1 space-y-1 overflow-y-auto px-3 pb-4"
    >
      {customerNavigation.map((group) => {
        const isActive = group.items.some((item) => item.id === section);
        const isExpanded = expandedGroup === group.id;
        const mainItem = group.items[0];

        return (
          <div key={group.id}>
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
                href={mainItem.href}
                title={collapsed ? group.label : undefined}
              >
                <CustomerGroupIcon id={group.id} />
                {!collapsed ? (
                  <span className="truncate">{group.label}</span>
                ) : null}
              </Link>
              {!collapsed ? (
                <button
                  aria-expanded={isExpanded}
                  aria-label={`${isExpanded ? "Collapse" : "Expand"} ${group.label} menu`}
                  className="mr-2 flex size-7 shrink-0 items-center justify-center rounded-md text-blue-100/75 transition hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50"
                  onClick={() =>
                    setExpandedGroup((current) =>
                      current === group.id ? null : group.id,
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
                {group.items.map((item) => {
                  const isSubActive = item.id === section;
                  return (
                    <Link
                      aria-current={isSubActive ? "page" : undefined}
                      className={`block truncate rounded-md px-2.5 py-2 text-xs transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 ${
                        isSubActive
                          ? "bg-white/15 font-semibold text-white"
                          : "text-blue-50/85 hover:bg-white/10 hover:text-white"
                      }`}
                      href={item.href}
                      key={item.id}
                    >
                      {item.label}
                    </Link>
                  );
                })}
              </div>
            ) : null}
          </div>
        );
      })}
    </nav>
  );
}

export default function CustomerSidebar({
  customerName,
  section,
}: {
  customerName: string;
  section: string;
}) {
  const activeLabel =
    customerNavigation
      .flatMap((group) => group.items)
      .find((item) => item.id === section)?.label ?? "Overview";
  const [collapsed, setCollapsed] = useState(false);

  return (
    <>
      <div className="mx-3 mt-4 lg:hidden sm:mx-6">
        <details className="overflow-hidden rounded-xl bg-[#075d91] text-white shadow-xl shadow-slate-900/10">
          <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-sm font-semibold">
            <span className="flex min-w-0 items-center gap-2">
              <CustomerGroupIcon
                id={
                  customerNavigation.find((group) =>
                    group.items.some((item) => item.id === section),
                  )?.id ?? "overview"
                }
              />
              <span className="truncate">{activeLabel}</span>
            </span>
            <span className="text-xs text-blue-100">Workspace</span>
          </summary>
          <div className="max-h-[70vh] overflow-y-auto border-t border-white/15 pt-2">
            <CustomerLinks key={section} section={section} />
          </div>
        </details>
      </div>

      <aside
        className={`sticky top-0 hidden h-screen shrink-0 flex-col bg-[#075d91] text-white shadow-xl shadow-slate-900/10 transition-[width] duration-200 lg:flex ${
          collapsed ? "w-[78px]" : "w-[276px]"
        }`}
      >
        <div
          className={`flex shrink-0 items-center py-4 ${
            collapsed ? "justify-center px-2" : "justify-between px-4"
          }`}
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

        {!collapsed ? (
          <div className="shrink-0 px-5 pb-2 text-xs text-blue-100/75">
            {customerName}
          </div>
        ) : null}

        <CustomerLinks collapsed={collapsed} key={section} section={section} />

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
    </>
  );
}

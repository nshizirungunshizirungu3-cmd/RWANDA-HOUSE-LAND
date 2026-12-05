"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import {
  agentSections,
  agentSubNavigation,
  type AgentSection,
} from "./agent-navigation";

export default function AgentSidebar({
  active,
  currentSubsection,
  logoPath,
  siteName,
  mobileOnly = false,
}: {
  active: AgentSection;
  currentSubsection: string;
  logoPath: string;
  siteName: string;
  mobileOnly?: boolean;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [expanded, setExpanded] = useState<AgentSection | null>(active);
  const [mobileOpen, setMobileOpen] = useState(false);

  const sectionList = (mobile = false) => (
    <nav
      aria-label="Agent navigation"
      className="flex-1 space-y-1 overflow-y-auto px-3 pb-4"
    >
      {agentSections.map((item) => {
        const isActive = item.id === active;
        const isExpanded = expanded === item.id;
        return (
          <div key={item.id}>
            <div
              className={`flex items-center rounded-lg transition ${
                isActive ? "bg-[#2878a6]" : "hover:bg-white/10"
              }`}
            >
              <Link
                aria-current={isActive ? "page" : undefined}
                className={`flex min-w-0 flex-1 items-center gap-3 py-3 text-[13px] font-medium ${
                  !mobile && collapsed ? "justify-center px-2" : "px-3"
                }`}
                href={item.href}
                onClick={() => mobile && setMobileOpen(false)}
                title={!mobile && collapsed ? item.label : undefined}
              >
                <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-white/10 text-[10px] font-bold">
                  {item.short}
                </span>
                {mobile || !collapsed ? (
                  <span className="truncate">{item.label}</span>
                ) : null}
              </Link>
              {mobile || !collapsed ? (
                <button
                  aria-expanded={isExpanded}
                  aria-label={`${isExpanded ? "Collapse" : "Expand"} ${item.label} submenu`}
                  className="mr-2 flex size-7 shrink-0 items-center justify-center rounded-md text-blue-100/75 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50"
                  onClick={() =>
                    setExpanded((current) =>
                      current === item.id ? null : item.id,
                    )
                  }
                  type="button"
                >
                  <span aria-hidden="true">{isExpanded ? "−" : "+"}</span>
                </button>
              ) : null}
            </div>
            {(mobile || !collapsed) && isExpanded ? (
              <div className="ml-3 mt-1 border-l border-white/20 py-1 pl-3">
                {agentSubNavigation[item.id].map((subitem) => (
                  <Link
                    aria-current={
                      item.id === active && subitem.id === currentSubsection
                        ? "page"
                        : undefined
                    }
                    className={`block truncate rounded-md px-2.5 py-2 text-xs transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 ${
                      item.id === active && subitem.id === currentSubsection
                        ? "bg-white/15 font-semibold text-white"
                        : "text-blue-50/85 hover:bg-white/10 hover:text-white"
                    }`}
                    href={subitem.href}
                    key={subitem.id}
                    onClick={() => mobile && setMobileOpen(false)}
                  >
                    {subitem.label}
                  </Link>
                ))}
              </div>
            ) : null}
          </div>
        );
      })}
      <Link
        className={`flex items-center gap-3 rounded-lg py-3 text-[13px] font-medium text-emerald-100 transition hover:bg-white/10 hover:text-white ${
          !mobile && collapsed ? "justify-center px-2" : "px-3"
        }`}
        href="/whatsapp"
        onClick={() => mobile && setMobileOpen(false)}
        title={!mobile && collapsed ? "WhatsApp Messages" : undefined}
      >
        <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-white/10 text-[10px] font-bold">WA</span>
        {mobile || !collapsed ? <span className="truncate">WhatsApp Messages</span> : null}
      </Link>
      <Link
        className={`flex items-center gap-3 rounded-lg py-3 text-[13px] font-medium text-blue-50/85 transition hover:bg-white/10 hover:text-white ${
          !mobile && collapsed ? "justify-center px-2" : "px-3"
        }`}
        href="/support"
        onClick={() => mobile && setMobileOpen(false)}
        title={!mobile && collapsed ? "Get Support" : undefined}
      >
        <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-white/10 text-[10px] font-bold">?</span>
        {mobile || !collapsed ? <span className="truncate">Get Support</span> : null}
      </Link>
    </nav>
  );

  return (
    <>
      {mobileOnly ? (
        <>
          <button
            aria-expanded={mobileOpen}
            aria-label={mobileOpen ? "Close navigation" : "Open navigation"}
            className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 lg:hidden"
            onClick={() => setMobileOpen((value) => !value)}
            type="button"
          >
            {mobileOpen ? "×" : "☰"}
          </button>
          {mobileOpen ? (
            <div className="fixed inset-0 z-50 lg:hidden">
              <button
                aria-label="Close navigation"
                className="absolute inset-0 bg-slate-950/50"
                onClick={() => setMobileOpen(false)}
                type="button"
              />
              <aside className="absolute inset-y-0 left-0 flex w-80 max-w-[86vw] flex-col bg-[#075d91] text-white shadow-2xl">
                <div className="flex h-20 items-center gap-3 bg-[#edf0f0] px-4">
                  <Image
                    alt={`${siteName} logo`}
                    className="h-12 w-[72px] rounded bg-white object-contain"
                    height={768}
                    src={logoPath}
                    width={1152}
                  />
                  <span className="min-w-0 truncate text-sm font-bold text-[#075d91]">
                    {siteName} Agent
                  </span>
                </div>
                {sectionList(true)}
              </aside>
            </div>
          ) : null}
        </>
      ) : null}
      {!mobileOnly ? (
        <aside
          className={`sticky top-0 hidden h-screen shrink-0 flex-col bg-[#075d91] text-white shadow-xl transition-[width] duration-200 lg:flex ${
            collapsed ? "w-[78px]" : "w-[276px]"
          }`}
        >
          <Link
            aria-label={`${siteName} home`}
            className={`flex h-20 shrink-0 items-center bg-[#edf0f0] ${
              collapsed ? "justify-center px-2" : "gap-3 px-5"
            }`}
            href="/"
          >
            <Image
              alt={`${siteName} logo`}
              className="h-12 w-[72px] shrink-0 rounded bg-white object-contain"
              height={768}
              priority
              src={logoPath}
              width={1152}
            />
            {!collapsed ? (
              <span className="min-w-0 text-[#075d91]">
                <span className="block truncate text-sm font-bold">{siteName}</span>
                <span className="mt-0.5 block text-[11px] font-medium text-slate-500">
                  Agent Panel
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
              className="flex size-8 items-center justify-center rounded-lg bg-white/10 text-lg hover:bg-white/20"
              onClick={() => setCollapsed((value) => !value)}
              type="button"
            >
              {collapsed ? "›" : "‹"}
            </button>
          </div>
          {sectionList()}
          <div className="shrink-0 border-t border-white/15 px-5 py-4">
            <Link className="text-xs font-medium text-blue-50/80 hover:text-white" href="/">
              Back to website
            </Link>
          </div>
        </aside>
      ) : null}
    </>
  );
}

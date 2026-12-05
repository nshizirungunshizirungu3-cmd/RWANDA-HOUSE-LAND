"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  adminSections,
  subNavigation,
  type AdminActiveSection,
} from "./admin-navigation";

export default function AdminMobileMenu({
  active,
  currentSubsection,
  primaryColor = "#2878a6",
  siteName = "ILS Rwanda House Land",
  logoPath = "/ils-rwanda-logo.png",
}: {
  active: AdminActiveSection;
  currentSubsection?: string;
  primaryColor?: string;
  siteName?: string;
  logoPath?: string;
}) {
  const [open, setOpen] = useState(false);
  const [expandedSection, setExpandedSection] =
    useState<AdminActiveSection | null>(active);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!open) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
        return;
      }
      if (event.key !== "Tab") return;

      const focusableElements =
        drawerRef.current?.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled])',
        );
      if (!focusableElements?.length) return;

      const first = focusableElements[0];
      const last = focusableElements[focusableElements.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  function closeMenu() {
    setOpen(false);
    triggerRef.current?.focus();
  }

  return (
    <>
      <button
        aria-controls="admin-mobile-sidebar"
        aria-expanded={open}
        aria-label={open ? "Close navigation menu" : "Open navigation menu"}
        className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 shadow-sm transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-100 lg:hidden"
        onClick={() => setOpen(true)}
        ref={triggerRef}
        type="button"
      >
        <svg
          aria-hidden="true"
          className="size-5"
          fill="none"
          stroke="currentColor"
          strokeLinecap="round"
          strokeWidth="2"
          viewBox="0 0 24 24"
        >
          <path d="M4 6h16M4 12h16M4 18h16" />
        </svg>
      </button>

      {open ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            aria-label="Close navigation menu"
            className="absolute inset-0 bg-slate-950/50 backdrop-blur-[1px]"
            onClick={closeMenu}
            tabIndex={-1}
            type="button"
          />
          <aside
            aria-label="Super Admin navigation"
            aria-modal="true"
            className="absolute inset-y-0 left-0 flex w-80 max-w-[86vw] flex-col bg-[#075d91] text-white shadow-2xl"
            id="admin-mobile-sidebar"
            ref={drawerRef}
            role="dialog"
          >
            <div className="flex h-20 shrink-0 items-center justify-between gap-3 bg-[#edf0f0] px-4">
              <Link
                aria-label={`${siteName} home`}
                className="flex min-w-0 items-center gap-3"
                href="/"
                onClick={() => setOpen(false)}
              >
                <Image
                  alt=""
                  className="h-12 w-[72px] shrink-0 rounded bg-white object-contain"
                  height={768}
                  src={logoPath}
                  width={1152}
                />
                <span className="min-w-0 text-[#075d91]">
                  <span className="block truncate text-sm font-bold">
                    {siteName}
                  </span>
                  <span className="mt-0.5 block text-[11px] font-medium text-slate-500">
                    Super Admin
                  </span>
                </span>
              </Link>
              <button
                aria-label="Close navigation menu"
                className="flex size-9 shrink-0 items-center justify-center rounded-lg text-slate-600 transition hover:bg-slate-200 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-100"
                onClick={closeMenu}
                ref={closeRef}
                type="button"
              >
                <svg
                  aria-hidden="true"
                  className="size-5"
                  fill="none"
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeWidth="2"
                  viewBox="0 0 24 24"
                >
                  <path d="m18 6-12 12M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="shrink-0 px-5 py-4 text-[10px] font-bold uppercase tracking-[0.16em] text-blue-100/65">
              Workspace
            </div>
            <nav
              aria-label="Admin navigation"
              className="flex-1 space-y-1 overflow-y-auto px-3 pb-4"
            >
              {adminSections.map((item) => {
                const isActive = item.id === active;
                const isExpanded = expandedSection === item.id;

                return (
                  <div key={item.id}>
                    <div
                      className={`flex items-center rounded-lg transition ${
                        isActive ? "bg-[#2878a6]" : "hover:bg-white/10"
                      }`}
                      style={
                        isActive ? { backgroundColor: primaryColor } : undefined
                      }
                    >
                      <Link
                        aria-current={isActive ? "page" : undefined}
                        className="flex min-w-0 flex-1 items-center gap-3 px-3 py-3 text-[13px] font-medium"
                        href={item.href}
                        onClick={() => setOpen(false)}
                      >
                        <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-white/10 text-[10px] font-bold">
                          {item.short}
                        </span>
                        <span className="truncate">{item.label}</span>
                      </Link>
                      <button
                        aria-expanded={isExpanded}
                        aria-label={`${isExpanded ? "Collapse" : "Expand"} ${item.label} submenu`}
                        className="mr-2 flex size-8 shrink-0 items-center justify-center rounded-md text-blue-100/75 transition hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50"
                        onClick={() =>
                          setExpandedSection((current) =>
                            current === item.id ? null : item.id,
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
                          stroke="currentColor"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth="2"
                          viewBox="0 0 24 24"
                        >
                          <path d="m6 9 6 6 6-6" />
                        </svg>
                      </button>
                    </div>
                    {isExpanded ? (
                      <div className="ml-3 mt-1 border-l border-white/20 py-1 pl-3">
                        {subNavigation[item.id].map((subitem) => {
                          const isSubActive =
                            item.id === active &&
                            subitem.id === currentSubsection;
                          return (
                            <Link
                              aria-current={isSubActive ? "page" : undefined}
                              className={`block truncate rounded-md px-2.5 py-2 text-xs transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 ${
                                isSubActive
                                  ? "bg-white/15 font-semibold text-white"
                                  : "text-blue-50/85 hover:bg-white/10 hover:text-white"
                              }`}
                              href={subitem.href}
                              key={subitem.id}
                              onClick={() => setOpen(false)}
                            >
                              {subitem.label}
                            </Link>
                          );
                        })}
                      </div>
                    ) : null}
                  </div>
                );
              })}
              <Link
                className="flex items-center gap-3 rounded-lg px-3 py-3 text-[13px] font-medium text-emerald-100 transition hover:bg-white/10 hover:text-white"
                href="/whatsapp"
                onClick={() => setOpen(false)}
              >
                <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-white/10 text-[10px] font-bold">WA</span>
                <span>WhatsApp Messages</span>
              </Link>
              <Link
                className="flex items-center gap-3 rounded-lg px-3 py-3 text-[13px] font-medium text-blue-50/85 transition hover:bg-white/10 hover:text-white"
                href="/support"
                onClick={() => setOpen(false)}
              >
                <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-white/10 text-[10px] font-bold">?</span>
                <span>Get Support</span>
              </Link>
            </nav>
            <div className="shrink-0 border-t border-white/15 px-5 py-4">
              <Link
                className="text-xs font-medium text-blue-50/80 transition hover:text-white"
                href="/"
                onClick={() => setOpen(false)}
              >
                Back to website
              </Link>
            </div>
          </aside>
        </div>
      ) : null}
    </>
  );
}

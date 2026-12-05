import type { ReactNode } from "react";

export type AdminStatIcon = "home" | "check" | "users" | "agent" | "clock";
export type AdminStatTone = "blue" | "green" | "violet" | "yellow";

const toneStyles: Record<AdminStatTone, { accent: string; badge: string }> = {
  blue: { accent: "border-t-sky-500", badge: "bg-sky-50 text-sky-700" },
  green: {
    accent: "border-t-emerald-500",
    badge: "bg-emerald-50 text-emerald-700",
  },
  violet: {
    accent: "border-t-violet-500",
    badge: "bg-violet-50 text-violet-700",
  },
  yellow: {
    accent: "border-t-amber-500",
    badge: "bg-amber-50 text-amber-700",
  },
};

function StatIcon({ name }: { name: AdminStatIcon }) {
  const paths: Record<AdminStatIcon, ReactNode> = {
    home: (
      <>
        <path d="m3 10 9-7 9 7" />
        <path d="M5 9v12h14V9M9 21v-7h6v7" />
      </>
    ),
    check: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="m8 12 2.5 2.5L16 9" />
      </>
    ),
    users: (
      <>
        <path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
        <circle cx="10" cy="7" r="4" />
        <path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
      </>
    ),
    agent: (
      <>
        <rect x="3" y="7" width="18" height="14" rx="2" />
        <path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 12h18M10 12v2h4v-2" />
      </>
    ),
    clock: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </>
    ),
  };

  return (
    <svg
      aria-hidden="true"
      className="size-5"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.8"
      viewBox="0 0 24 24"
    >
      {paths[name]}
    </svg>
  );
}

export default function AdminStatCard({
  label,
  value,
  icon,
  tone = "blue",
}: {
  label: string;
  value: number | string;
  icon: AdminStatIcon;
  tone?: AdminStatTone;
}) {
  return (
    <article
      className={`rounded-2xl border border-slate-200 border-t-4 bg-white p-5 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:shadow-md ${toneStyles[tone].accent}`}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-semibold text-slate-500">{label}</p>
        <span
          className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${toneStyles[tone].badge}`}
        >
          <StatIcon name={icon} />
        </span>
      </div>
      <p
        className={`mt-5 font-bold tracking-tight text-slate-900 ${
          typeof value === "number" ? "text-3xl" : "text-xl"
        }`}
      >
        {typeof value === "number" ? value.toLocaleString() : value}
      </p>
    </article>
  );
}

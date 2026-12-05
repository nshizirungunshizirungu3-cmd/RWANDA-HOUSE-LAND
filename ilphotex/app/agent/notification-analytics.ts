import type { DonutSlice } from "@/app/admin/admin-charts";

export type AgentNotificationKind =
  | "new-assignment"
  | "new-inquiry"
  | "listing-approval"
  | "listing-rejection"
  | "listing-updates"
  | "deal-updates"
  | "commission-updates"
  | "support-replies";

export type AgentNotification = {
  id: string;
  kind: AgentNotificationKind;
  title: string;
  detail: string;
  date: Date;
  href: string;
};

const notificationTypes: {
  kind: AgentNotificationKind;
  label: string;
  color: string;
}[] = [
  { kind: "new-assignment", label: "Seller assignments", color: "#1768ac" },
  { kind: "new-inquiry", label: "Customer inquiries", color: "#10b981" },
  { kind: "listing-approval", label: "Listing approvals", color: "#8b5cf6" },
  { kind: "listing-rejection", label: "Listing rejections", color: "#ef4444" },
  { kind: "listing-updates", label: "Other listing updates", color: "#64748b" },
  { kind: "deal-updates", label: "Deal updates", color: "#f59e0b" },
  { kind: "commission-updates", label: "Commission updates", color: "#0ea5e9" },
  { kind: "support-replies", label: "Support replies", color: "#d946ef" },
];

export type AgentNotificationAnalytics = {
  totalCount: number;
  categoryCounts: { kind: AgentNotificationKind; count: number }[];
  categorySlices: DonutSlice[];
  monthlyItems: { label: string; value: number; color: string }[];
};

export function getAgentNotificationAnalytics(
  notifications: AgentNotification[],
): AgentNotificationAnalytics {
  const categoryCounts = notificationTypes.map(({ kind }) => ({
    kind,
    count: notifications.filter((item) => item.kind === kind).length,
  }));
  const countByKind = new Map(
    categoryCounts.map((item) => [item.kind, item.count]),
  );
  const now = new Date();
  const monthFormatter = new Intl.DateTimeFormat("en-RW", {
    month: "short",
    year: "2-digit",
    timeZone: "Africa/Kigali",
  });
  const monthRanges = Array.from({ length: 6 }, (_, index) => {
    const start = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5 + index, 1),
    );
    return {
      start,
      end: new Date(
        Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1),
      ),
      label: monthFormatter.format(start),
    };
  });

  return {
    totalCount: notifications.length,
    categoryCounts,
    categorySlices: notificationTypes
      .map(({ kind, label, color }) => ({
        label,
        count: countByKind.get(kind) ?? 0,
        color,
      }))
      .filter((slice) => slice.count > 0),
    monthlyItems: monthRanges.map(({ start, end, label }) => ({
      label,
      value: notifications.filter(
        (item) => item.date >= start && item.date < end,
      ).length,
      color: "#1768ac",
    })),
  };
}

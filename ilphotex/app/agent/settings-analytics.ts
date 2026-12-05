import type { DonutSlice } from "@/app/admin/admin-charts";

export type AgentNotificationPreferenceKey =
  | "assignments"
  | "inquiries"
  | "listings"
  | "deals"
  | "commissions"
  | "support";

export type AgentSettingsAnalytics = {
  activeSessionCount: number;
  twoFactorEnabled: boolean;
  enabledPreferenceCount: number;
  totalPreferenceCount: number;
  completedLocationFieldCount: number;
  totalLocationFieldCount: number;
  charts: {
    twoFactorSlices: DonutSlice[];
    preferenceSlices: DonutSlice[];
    sessionItems: { label: string; value: number; color: string }[];
  };
};

export function getAgentSettingsAnalytics({
  sessions,
  twoFactorEnabled,
  notificationPreferences,
  locationFields,
}: {
  sessions: { isCurrent: boolean }[];
  twoFactorEnabled: boolean;
  notificationPreferences: Partial<
    Record<AgentNotificationPreferenceKey, boolean>
  >;
  locationFields: (string | null)[];
}): AgentSettingsAnalytics {
  const preferenceKeys: AgentNotificationPreferenceKey[] = [
    "assignments",
    "inquiries",
    "listings",
    "deals",
    "commissions",
    "support",
  ];
  const enabledPreferenceCount = preferenceKeys.filter(
    (key) => notificationPreferences[key] !== false,
  ).length;
  const currentSessionCount = sessions.filter(
    (session) => session.isCurrent,
  ).length;
  const totalSessionCount = sessions.length;
  const enabledColor = "#10b981";
  const disabledColor = "#f59e0b";

  return {
    activeSessionCount: totalSessionCount,
    twoFactorEnabled,
    enabledPreferenceCount,
    totalPreferenceCount: preferenceKeys.length,
    completedLocationFieldCount: locationFields.filter((value) =>
      Boolean(value?.trim()),
    ).length,
    totalLocationFieldCount: locationFields.length,
    charts: {
      twoFactorSlices: [
        {
          label: twoFactorEnabled ? "Enabled" : "Disabled",
          count: 1,
          color: twoFactorEnabled ? enabledColor : disabledColor,
        },
      ],
      preferenceSlices: [
        {
          label: "Enabled",
          count: enabledPreferenceCount,
          color: enabledColor,
        },
        {
          label: "Disabled",
          count: preferenceKeys.length - enabledPreferenceCount,
          color: disabledColor,
        },
      ],
      sessionItems: [
        {
          label: "Current",
          value: currentSessionCount,
          color: "#1768ac",
        },
        {
          label: "Other active",
          value: totalSessionCount - currentSessionCount,
          color: "#8b5cf6",
        },
      ],
    },
  };
}

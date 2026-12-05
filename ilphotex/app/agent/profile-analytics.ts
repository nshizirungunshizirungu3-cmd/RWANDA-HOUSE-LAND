import type { DonutSlice } from "@/app/admin/admin-charts";

type AgentProfileAnalyticsInput = {
  name: string | null;
  email: string | null;
  phone: string | null;
  country: string | null;
  province: string | null;
  district: string | null;
  sector: string | null;
  cell: string | null;
  village: string | null;
  profilePhotoUrl: string | null;
  kycStatus: string | null;
};

function isProvided(value: string | null) {
  return Boolean(value?.trim());
}

export type AgentProfileAnalytics = {
  completedFieldCount: number;
  totalFieldCount: number;
  completedSectionCount: number;
  totalSectionCount: number;
  accountStatus: string;
  kycStatus: string;
  photoStatus: string;
  charts: {
    sectionCompletionItems: {
      label: string;
      values: number[];
    }[];
    verificationSlices: DonutSlice[];
    completionSeries: { label: string; color: string }[];
  };
};

export function getAgentProfileAnalytics(
  profile: AgentProfileAnalyticsInput,
  accountStatus: string,
): AgentProfileAnalytics {
  const sections = [
    {
      label: "Personal",
      values: [profile.name, profile.email],
    },
    {
      label: "Contact",
      values: [profile.phone],
    },
    {
      label: "Location",
      values: [
        profile.country,
        profile.province,
        profile.district,
        profile.sector,
        profile.cell,
        profile.village,
      ],
    },
    {
      label: "Photo",
      values: [profile.profilePhotoUrl],
    },
  ];
  const sectionCounts = sections.map((section) => {
    const completed = section.values.filter(isProvided).length;
    return {
      label: section.label,
      values: [completed, section.values.length - completed],
      isComplete: completed === section.values.length,
    };
  });
  const completedFieldCount = sectionCounts.reduce(
    (sum, section) => sum + section.values[0],
    0,
  );
  const completedSectionCount = sectionCounts.filter(
    (section) => section.isComplete,
  ).length;
  const kycStatus = profile.kycStatus ?? "NOT_SUBMITTED";
  const verificationColors: Record<string, string> = {
    VERIFIED: "#10b981",
    PENDING: "#f59e0b",
    REJECTED: "#ef4444",
    BLOCKED: "#64748b",
    NOT_SUBMITTED: "#94a3b8",
  };

  return {
    completedFieldCount,
    totalFieldCount: sectionCounts.reduce(
      (sum, section) => sum + section.values.reduce((total, value) => total + value, 0),
      0,
    ),
    completedSectionCount,
    totalSectionCount: sections.length,
    accountStatus,
    kycStatus,
    photoStatus: isProvided(profile.profilePhotoUrl) ? "Uploaded" : "Not set",
    charts: {
      sectionCompletionItems: sectionCounts.map(({ label, values }) => ({
        label,
        values,
      })),
      verificationSlices: [
        {
          label: kycStatus.replaceAll("_", " "),
          count: 1,
          color: verificationColors[kycStatus] ?? "#64748b",
        },
      ],
      completionSeries: [
        { label: "Complete", color: "#10b981" },
        { label: "Missing", color: "#f59e0b" },
      ],
    },
  };
}

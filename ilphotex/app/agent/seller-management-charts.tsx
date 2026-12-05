import {
  AdminBarChart,
  AdminDonutChart,
  type DonutSlice,
} from "@/app/admin/admin-charts";
import type { AgentSellerAnalytics } from "./seller-analytics";

type ChartPanel =
  | { kind: "donut"; title: string; label: string; slices: DonutSlice[] }
  | {
      kind: "bar";
      title: string;
      items: { label: string; value: number; color: string }[];
    };

function panelsForSection(
  section: string,
  charts: AgentSellerAnalytics["charts"],
): ChartPanel[] {
  if (section === "seller-listings") {
    return [
      {
        kind: "donut",
        title: "Listing status",
        label: "listings",
        slices: charts.listingStatusSlices,
      },
      {
        kind: "donut",
        title: "Listings by type",
        label: "listings",
        slices: charts.listingTypeSlices,
      },
      {
        kind: "donut",
        title: "Listings by category",
        label: "listings",
        slices: charts.listingCategorySlices,
      },
      { kind: "bar", title: "New listings by month", items: charts.monthlyListingItems },
    ];
  }
  if (section === "seller-requests") {
    return [
      {
        kind: "donut",
        title: "Request status",
        label: "requests",
        slices: charts.requestStatusSlices,
      },
      {
        kind: "bar",
        title: "Sellers by province",
        items: charts.sellerProvinceItems,
      },
      {
        kind: "donut",
        title: "Listing status",
        label: "listings",
        slices: charts.listingStatusSlices,
      },
    ];
  }
  if (section === "seller-follow-ups") {
    return [
      {
        kind: "donut",
        title: "Follow-up status",
        label: "follow-ups",
        slices: charts.followUpSlices,
      },
      {
        kind: "bar",
        title: "Sellers by province",
        items: charts.sellerProvinceItems,
      },
    ];
  }
  if (section === "seller-history") {
    return [
      {
        kind: "donut",
        title: "Assignment status",
        label: "assignments",
        slices: charts.assignmentSlices,
      },
      {
        kind: "bar",
        title: "Sellers by province",
        items: charts.sellerProvinceItems,
      },
      {
        kind: "donut",
        title: "Listing status",
        label: "listings",
        slices: charts.listingStatusSlices,
      },
    ];
  }
  return [
    {
      kind: "bar",
      title: "Sellers by province",
      items: charts.sellerProvinceItems,
    },
    {
      kind: "donut",
      title: "Assignment status",
      label: "assignments",
      slices: charts.assignmentSlices,
    },
    {
      kind: "donut",
      title: "Listing status",
      label: "listings",
      slices: charts.listingStatusSlices,
    },
  ];
}

function hasChartData(panel: ChartPanel) {
  return panel.kind === "donut"
    ? panel.slices.some((slice) => slice.count > 0)
    : panel.items.some((item) => item.value > 0);
}

export default function SellerManagementCharts({
  section,
  charts,
}: {
  section: string;
  charts: AgentSellerAnalytics["charts"];
}) {
  const panels = panelsForSection(section, charts);

  return (
    <section
      aria-label="Seller management charts"
      className="mb-6 grid gap-5 lg:grid-cols-2"
    >
      {panels.map((panel) => (
        <article
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
          key={panel.title}
        >
          <h3 className="text-base font-bold text-slate-900">{panel.title}</h3>
          <div className="mt-5">
            {hasChartData(panel) ? (
              panel.kind === "donut" ? (
                <AdminDonutChart
                  centerLabel={panel.label}
                  slices={panel.slices}
                />
              ) : (
                <AdminBarChart items={panel.items} />
              )
            ) : (
              <p className="rounded-xl bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">
                No data yet.
              </p>
            )}
          </div>
        </article>
      ))}
    </section>
  );
}

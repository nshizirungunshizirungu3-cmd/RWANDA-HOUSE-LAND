import {
  AdminBarChart,
  AdminDonutChart,
} from "@/app/admin/admin-charts";
import {
  getAgentDealChartSlices,
  type AgentDealAnalytics,
} from "./deal-analytics";

export default function AgentDealCharts({
  analytics,
}: {
  analytics: AgentDealAnalytics;
}) {
  const { statusSlices, typeSlices } = getAgentDealChartSlices(analytics);
  const donutPanels = [
    { title: "Deal status", label: "deals", slices: statusSlices },
    { title: "Sales and rentals", label: "deals", slices: typeSlices },
    {
      title: "Commission status",
      label: "commissions",
      slices: analytics.commissionStatusSlices,
    },
  ];

  return (
    <section
      aria-label="Deals and transactions charts"
      className="mb-6 grid gap-5 lg:grid-cols-2"
    >
      {donutPanels.map((panel) => (
        <article
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
          key={panel.title}
        >
          <h3 className="text-base font-bold text-slate-900">{panel.title}</h3>
          <div className="mt-5">
            {panel.slices.some((slice) => slice.count > 0) ? (
              <AdminDonutChart
                centerLabel={panel.label}
                slices={panel.slices}
              />
            ) : (
              <p className="rounded-xl bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">
                No data yet.
              </p>
            )}
          </div>
        </article>
      ))}
      <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 lg:col-span-2">
        <h3 className="text-base font-bold text-slate-900">
          Deals by month
        </h3>
        <div className="mt-5">
          {analytics.monthlyDealItems.some((item) => item.value > 0) ? (
            <AdminBarChart items={analytics.monthlyDealItems} />
          ) : (
            <p className="rounded-xl bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">
              No data yet.
            </p>
          )}
        </div>
      </article>
    </section>
  );
}

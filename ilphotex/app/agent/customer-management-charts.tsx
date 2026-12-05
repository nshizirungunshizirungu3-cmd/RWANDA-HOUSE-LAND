import {
  AdminBarChart,
  AdminDonutChart,
} from "@/app/admin/admin-charts";
import type { AgentCustomerAnalytics } from "./customer-analytics";

export default function CustomerManagementCharts({
  charts,
}: {
  charts: AgentCustomerAnalytics["charts"];
}) {
  const donutPanels = [
    { title: "Inquiry status", label: "inquiries", slices: charts.inquiryStatusSlices },
    { title: "Follow-up status", label: "follow-ups", slices: charts.followUpSlices },
    { title: "Interested listings by type", label: "listings", slices: charts.listingTypeSlices },
    { title: "Interested listings by category", label: "listings", slices: charts.listingCategorySlices },
  ];

  return (
    <section
      aria-label="Customer management charts"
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
          Inquiries by month
        </h3>
        <div className="mt-5">
          {charts.monthlyInquiryItems.some((item) => item.value > 0) ? (
            <AdminBarChart items={charts.monthlyInquiryItems} />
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

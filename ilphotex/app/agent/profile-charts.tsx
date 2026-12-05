import {
  AdminDonutChart,
  AdminGroupedBarChart,
} from "@/app/admin/admin-charts";
import type { AgentProfileAnalytics } from "./profile-analytics";

export default function AgentProfileCharts({
  analytics,
}: {
  analytics: AgentProfileAnalytics;
}) {
  return (
    <section
      aria-label="Profile charts"
      className="mb-6 grid gap-5 lg:grid-cols-2"
    >
      <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <h3 className="text-base font-bold text-slate-900">
          Profile fields by section
        </h3>
        <div className="mt-5">
          <AdminGroupedBarChart
            items={analytics.charts.sectionCompletionItems}
            series={analytics.charts.completionSeries}
          />
        </div>
      </article>
      <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <h3 className="text-base font-bold text-slate-900">
          Identity verification
        </h3>
        <div className="mt-5">
          <AdminDonutChart
            centerLabel="KYC"
            slices={analytics.charts.verificationSlices}
          />
        </div>
      </article>
    </section>
  );
}

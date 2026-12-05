import {
  AdminBarChart,
  AdminDonutChart,
} from "@/app/admin/admin-charts";
import type { AgentMessageAnalytics } from "./message-analytics";

export default function AgentMessageCharts({
  analytics,
}: {
  analytics: AgentMessageAnalytics;
}) {
  const panels = [
    { title: "Conversation status", label: "conversations", slices: analytics.charts.statusSlices },
    { title: "Messages by participant", label: "messages", slices: analytics.charts.authorSlices },
  ];

  return (
    <section
      aria-label="Messages and support charts"
      className="mb-6 grid gap-5 lg:grid-cols-2"
    >
      {panels.map((panel) => (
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
      <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:col-span-2 sm:p-6">
        <h3 className="text-base font-bold text-slate-900">
          Conversations by month
        </h3>
        <div className="mt-5">
          {analytics.charts.monthlyThreadItems.some(
            (item) => item.value > 0,
          ) ? (
            <AdminBarChart items={analytics.charts.monthlyThreadItems} />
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

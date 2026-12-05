import {
  AdminBarChart,
  AdminDonutChart,
} from "@/app/admin/admin-charts";
import type { AgentNotificationAnalytics } from "./notification-analytics";

export default function AgentNotificationCharts({
  analytics,
}: {
  analytics: AgentNotificationAnalytics;
}) {
  return (
    <section
      aria-label="Notification charts"
      className="mb-6 grid gap-5 lg:grid-cols-2"
    >
      <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <h3 className="text-base font-bold text-slate-900">
          Notifications by type
        </h3>
        <div className="mt-5">
          {analytics.categorySlices.length ? (
            <AdminDonutChart
              centerLabel="updates"
              slices={analytics.categorySlices}
            />
          ) : (
            <p className="rounded-xl bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">
              No notifications yet.
            </p>
          )}
        </div>
      </article>
      <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <h3 className="text-base font-bold text-slate-900">
          Recent notifications by month
        </h3>
        <div className="mt-5">
          {analytics.monthlyItems.some((item) => item.value > 0) ? (
            <AdminBarChart items={analytics.monthlyItems} />
          ) : (
            <p className="rounded-xl bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">
              No recent activity.
            </p>
          )}
        </div>
      </article>
    </section>
  );
}

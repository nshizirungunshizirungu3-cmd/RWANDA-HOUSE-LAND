import {
  AdminBarChart,
  AdminDonutChart,
} from "@/app/admin/admin-charts";
import type { AgentSettingsAnalytics } from "./settings-analytics";

export default function AgentSettingsCharts({
  analytics,
}: {
  analytics: AgentSettingsAnalytics;
}) {
  return (
    <section
      aria-label="Settings charts"
      className="mb-6 grid gap-5 lg:grid-cols-2"
    >
      <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <h3 className="text-base font-bold text-slate-900">
          Two-factor security
        </h3>
        <div className="mt-5">
          <AdminDonutChart
            centerLabel="2FA"
            slices={analytics.charts.twoFactorSlices}
          />
        </div>
      </article>
      <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <h3 className="text-base font-bold text-slate-900">
          Notification preferences
        </h3>
        <div className="mt-5">
          <AdminDonutChart
            centerLabel="preferences"
            slices={analytics.charts.preferenceSlices}
          />
        </div>
      </article>
      <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:col-span-2 sm:p-6">
        <h3 className="text-base font-bold text-slate-900">
          Active login sessions
        </h3>
        <div className="mt-5">
          {analytics.activeSessionCount ? (
            <AdminBarChart items={analytics.charts.sessionItems} />
          ) : (
            <p className="rounded-xl bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">
              No active sessions.
            </p>
          )}
        </div>
      </article>
    </section>
  );
}

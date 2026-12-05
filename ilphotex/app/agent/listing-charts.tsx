import {
  AdminBarChart,
  AdminDonutChart,
} from "@/app/admin/admin-charts";
import type { AgentListingChartsData } from "./listing-analytics";

export default function AgentListingCharts({
  charts,
}: {
  charts: AgentListingChartsData;
}) {
  return (
    <section
      aria-label="Listing management charts"
      className="mt-6 grid gap-5 lg:grid-cols-2"
    >
      <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <h3 className="text-base font-bold text-slate-900">Listing status</h3>
        <div className="mt-5">
          {charts.statusSlices.length ? (
            <AdminDonutChart centerLabel="listings" slices={charts.statusSlices} />
          ) : (
            <p className="rounded-xl bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">
              No listings yet.
            </p>
          )}
        </div>
      </article>
      <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <h3 className="text-base font-bold text-slate-900">Listings by type</h3>
        <div className="mt-5">
          {charts.typeSlices.some((slice) => slice.count > 0) ? (
            <AdminDonutChart centerLabel="listings" slices={charts.typeSlices} />
          ) : (
            <p className="rounded-xl bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">
              No type data yet.
            </p>
          )}
        </div>
      </article>
      <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <h3 className="text-base font-bold text-slate-900">
          Listings by category
        </h3>
        <div className="mt-5">
          {charts.categorySlices.length ? (
            <AdminDonutChart
              centerLabel="listings"
              slices={charts.categorySlices}
            />
          ) : (
            <p className="rounded-xl bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">
              No category data yet.
            </p>
          )}
        </div>
      </article>
      <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <h3 className="text-base font-bold text-slate-900">
          New listings by month
        </h3>
        <div className="mt-5">
          <AdminBarChart items={charts.monthlyItems} />
        </div>
      </article>
    </section>
  );
}

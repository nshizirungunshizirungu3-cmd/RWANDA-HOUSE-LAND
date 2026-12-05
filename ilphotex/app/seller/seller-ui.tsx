import Link from "next/link";
import SellerListingDeleteButton from "./seller-listing-delete-button";

export type SellerTableRow = {
  key: string;
  recordId: string;
  name: string;
  href: string;
  values: string[];
  editHref?: string;
  deleteListingId?: string;
};

function ViewIcon() {
  return (
    <svg aria-hidden="true" className="size-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8">
      <path d="M2.5 12s3.2-6 9.5-6 9.5 6 9.5 6-3.2 6-9.5 6-9.5-6-9.5-6Z" />
      <circle cx="12" cy="12" r="2.5" />
    </svg>
  );
}

export function SellerDataTable({
  columns,
  rows,
}: {
  columns: string[];
  rows: SellerTableRow[];
}) {
  if (!rows.length) {
    return (
      <p className="rounded-xl border border-dashed border-slate-300 bg-white px-5 py-10 text-center text-sm text-slate-500">
        No records match this view.
      </p>
    );
  }

  return (
    <>
      <div className="grid gap-3 lg:hidden">
        {rows.map((row) => (
          <article className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm" key={row.key}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="break-words text-sm font-bold text-slate-800">{row.name}</h3>
                <span className="mt-1 block font-mono text-[10px] text-slate-400">{row.recordId}</span>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <Link aria-label={`View ${row.name}`} className="inline-flex size-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 shadow-sm hover:border-[#1768ac] hover:bg-blue-50 hover:text-[#1768ac]" href={row.href} title="View record">
                  <ViewIcon />
                </Link>
                {row.editHref ? <Link className="rounded-lg border border-slate-200 px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50" href={row.editHref}>Edit</Link> : null}
                {row.deleteListingId ? <SellerListingDeleteButton listingId={row.deleteListingId} /> : null}
              </div>
            </div>
            <dl className="mt-3 grid gap-3 text-xs sm:grid-cols-2">
              {columns.map((column, index) => (
                <div key={column}>
                  <dt className="font-medium text-slate-500">{column}</dt>
                  <dd className="mt-0.5 break-words text-slate-700">{row.values[index] || "—"}</dd>
                </div>
              ))}
            </dl>
          </article>
        ))}
      </div>
      <div className="hidden overflow-x-auto rounded-xl border border-slate-200 bg-white lg:block">
        <table className="w-full min-w-[880px] text-left">
          <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-[0.08em] text-slate-500">
            <tr>
              <th className="px-4 py-3">Record</th>
              {columns.map((column) => <th className="px-4 py-3" key={column}>{column}</th>)}
              <th className="px-4 py-3">Actions</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr className="border-t border-slate-100 hover:bg-blue-50/40" key={row.key}>
                <td className="max-w-[260px] px-4 py-3">
                  <span className="block truncate text-sm font-semibold text-slate-800">{row.name}</span>
                  <span className="font-mono text-[10px] text-slate-400">{row.recordId}</span>
                </td>
                {columns.map((column, index) => <td className="max-w-[240px] break-words px-4 py-3 text-sm text-slate-600" key={column}>{row.values[index] || "—"}</td>)}
                <td className="px-4 py-3">
                  <div className="flex items-center gap-1">
                    <Link aria-label={`View ${row.name}`} className="inline-flex size-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 shadow-sm hover:border-[#1768ac] hover:bg-blue-50 hover:text-[#1768ac]" href={row.href} title="View record">
                      <ViewIcon />
                    </Link>
                    {row.editHref ? <Link className="rounded-lg border border-slate-200 px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50" href={row.editHref}>Edit</Link> : null}
                    {row.deleteListingId ? <SellerListingDeleteButton listingId={row.deleteListingId} /> : null}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

export function SellerSearchForm({
  query,
  section,
  status,
  placeholder,
}: {
  query: string;
  section: string;
  status?: string;
  placeholder?: string;
}) {
  return (
    <form action="" className="mb-5 flex flex-wrap items-center gap-2" method="get">
      <input name="section" type="hidden" value={section} />
      <label className="sr-only" htmlFor="seller-search">Search records</label>
      <input className="h-10 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none focus:border-[#1768ac] focus:ring-4 focus:ring-blue-100 sm:max-w-md" defaultValue={query} id="seller-search" maxLength={100} name="q" placeholder={placeholder ?? "Search your products"} type="search" />
      {status ? <input name="status" type="hidden" value={status} /> : null}
      <button className="h-10 rounded-lg bg-[#073b70] px-4 text-sm font-semibold text-white hover:bg-[#0b4d8c]" type="submit">Search</button>
    </form>
  );
}

export function SellerPagination({
  page,
  hasNext,
  section,
  query,
}: {
  page: number;
  hasNext: boolean;
  section: string;
  query: string;
}) {
  const href = (target: number) => {
    const params = new URLSearchParams({ section, page: String(target) });
    if (query) params.set("q", query);
    return `?${params.toString()}`;
  };
  return (
    <nav aria-label="Pagination" className="mt-4 flex flex-wrap justify-end gap-2">
      {page > 1 ? <Link className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50" href={href(page - 1)}>Previous</Link> : null}
      {hasNext ? <Link className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50" href={href(page + 1)}>Next</Link> : null}
    </nav>
  );
}

export function SellerSectionHeading({
  title,
  detail,
  action,
}: {
  title: string;
  detail?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 className="text-xl font-bold tracking-tight text-[#092f57]">{title}</h2>
        {detail ? <p className="mt-1 text-sm text-slate-500">{detail}</p> : null}
      </div>
      {action}
    </div>
  );
}

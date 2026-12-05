import Link from "next/link";

export type AgentDataRow = {
  id: string;
  href: string;
  name: string;
  values: string[];
};

export type AgentSearchFilter = {
  name: string;
  label: string;
  value: string;
  placeholder: string;
  options: { value: string; label: string }[];
};

export function AgentSearchForm({
  query,
  section,
  filters = [],
}: {
  query: string;
  section: string;
  filters?: AgentSearchFilter[];
}) {
  return (
    <form action="" className="mb-5 flex flex-wrap items-center gap-2" method="get">
      {section ? <input name="section" type="hidden" value={section} /> : null}
      <label className="sr-only" htmlFor="agent-search">
        Search records
      </label>
      <input
        className="h-10 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none focus:border-[#1768ac] focus:ring-4 focus:ring-blue-100 sm:max-w-md"
        defaultValue={query}
        id="agent-search"
        maxLength={100}
        name="q"
        placeholder="Search assigned records"
        type="search"
      />
      {filters.map((filter) => (
        <div className="min-w-[150px]" key={filter.name}>
          <label className="sr-only" htmlFor={`agent-filter-${filter.name}`}>
            {filter.label}
          </label>
          <select
            className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-700 outline-none focus:border-[#1768ac] focus:ring-4 focus:ring-blue-100"
            defaultValue={filter.value}
            id={`agent-filter-${filter.name}`}
            name={filter.name}
          >
            <option value="">{filter.placeholder}</option>
            {filter.options.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
      ))}
      <button
        className="h-10 rounded-lg bg-[#073b70] px-4 text-sm font-semibold text-white hover:bg-[#0b4d8c]"
        type="submit"
      >
        Search
      </button>
    </form>
  );
}

export function AgentDataTable({
  columns,
  rows,
}: {
  columns: string[];
  rows: AgentDataRow[];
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
          <article
            className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
            key={row.id}
          >
            <h3 className="break-words text-sm font-bold text-slate-800">
              {row.name}
            </h3>
            <dl className="mt-3 grid gap-3 text-xs sm:grid-cols-2">
              {columns.map((column, index) => (
                <div key={column}>
                  <dt className="font-medium text-slate-500">{column}</dt>
                  <dd className="mt-0.5 break-words text-slate-700">
                    {row.values[index] || "—"}
                  </dd>
                </div>
              ))}
            </dl>
            <div className="mt-3 flex justify-end border-t border-slate-100 pt-3">
              <Link
                aria-label={`View ${row.name}`}
                className="inline-flex size-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 shadow-sm hover:border-[#1768ac] hover:bg-blue-50 hover:text-[#1768ac]"
                href={row.href}
                title="View record"
              >
                <svg
                  aria-hidden="true"
                  className="size-4"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth="1.8"
                >
                  <path d="M2.5 12s3.2-6 9.5-6 9.5 6 9.5 6-3.2 6-9.5 6-9.5-6-9.5-6Z" />
                  <circle cx="12" cy="12" r="2.5" />
                </svg>
              </Link>
            </div>
          </article>
        ))}
      </div>
      <div className="hidden overflow-x-auto rounded-xl border border-slate-200 bg-white lg:block">
        <table className="admin-data-table w-full min-w-[880px] text-left">
          <thead className="text-xs font-bold uppercase tracking-[0.08em]">
            <tr>
              <th className="px-4 py-3">Record</th>
              {columns.map((column) => (
                <th className="px-4 py-3" key={column}>
                  {column}
                </th>
              ))}
              <th className="px-4 py-3">View</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr className="hover:bg-blue-50/40" key={row.id}>
                <td className="max-w-[260px] px-4 py-3">
                  <span className="block truncate text-sm font-semibold text-slate-800">
                    {row.name}
                  </span>
                  <span className="font-mono text-[10px] text-slate-400">
                    {row.id}
                  </span>
                </td>
                {columns.map((column, index) => (
                  <td
                    className="max-w-[240px] break-words px-4 py-3 text-sm text-slate-600"
                    key={column}
                  >
                    {row.values[index] || "—"}
                  </td>
                ))}
                <td className="px-4 py-3">
                  <Link
                    aria-label={`View ${row.name}`}
                    className="inline-flex size-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 shadow-sm hover:border-[#1768ac] hover:bg-blue-50 hover:text-[#1768ac]"
                    href={row.href}
                    title="View record"
                  >
                    <svg
                      aria-hidden="true"
                      className="size-4"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth="1.8"
                    >
                      <path d="M2.5 12s3.2-6 9.5-6 9.5 6 9.5 6-3.2 6-9.5 6-9.5-6-9.5-6Z" />
                      <circle cx="12" cy="12" r="2.5" />
                    </svg>
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

export function AgentPagination({
  page,
  hasNext,
  section,
  query,
  filters = [],
}: {
  page: number;
  hasNext: boolean;
  section: string;
  query: string;
  filters?: { name: string; value: string }[];
}) {
  const href = (target: number) => {
    const params = new URLSearchParams({ section, page: String(target) });
    if (query) params.set("q", query);
    for (const filter of filters) {
      if (filter.value) params.set(filter.name, filter.value);
    }
    return `?${params.toString()}`;
  };
  return (
    <nav
      aria-label="Pagination"
      className="mt-4 flex flex-wrap justify-end gap-2"
    >
      {page > 1 ? (
        <Link
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
          href={href(page - 1)}
        >
          Previous
        </Link>
      ) : null}
      {hasNext ? (
        <Link
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
          href={href(page + 1)}
        >
          Next
        </Link>
      ) : null}
    </nav>
  );
}

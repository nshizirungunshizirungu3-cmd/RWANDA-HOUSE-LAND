export type DonutSlice = {
  label: string;
  count: number;
  color: string;
};

function donutGradient(slices: DonutSlice[]) {
  const total = slices.reduce((sum, slice) => sum + slice.count, 0);
  if (total === 0) return "#e2e8f0";

  let start = 0;
  const stops = slices.map((slice) => {
    const end = start + (slice.count / total) * 100;
    const stop = `${slice.color} ${start}% ${end}%`;
    start = end;
    return stop;
  });
  return `conic-gradient(${stops.join(", ")})`;
}

export function AdminDonutChart({
  slices,
  centerLabel,
}: {
  slices: DonutSlice[];
  centerLabel: string;
}) {
  const total = slices.reduce((sum, slice) => sum + slice.count, 0);

  return (
    <div className="flex flex-col items-center gap-6 sm:flex-row sm:justify-center sm:gap-10">
      <div
        aria-label={`${centerLabel}: ${slices
          .map((slice) => `${slice.count} ${slice.label.toLowerCase()}`)
          .join(", ")}`}
        className="relative size-40 shrink-0 rounded-full shadow-inner"
        role="img"
        style={{ background: donutGradient(slices) }}
      >
        <div className="absolute inset-5 flex flex-col items-center justify-center rounded-full bg-white shadow-sm">
          <span className="text-3xl font-bold tracking-tight text-slate-900">
            {total.toLocaleString()}
          </span>
          <span className="max-w-24 truncate text-xs font-medium text-slate-500">
            {centerLabel}
          </span>
        </div>
      </div>
      <ul className="w-full space-y-3 sm:w-auto">
        {slices.map((slice) => (
          <li
            className="flex items-center justify-between gap-8"
            key={slice.label}
          >
            <span className="flex items-center gap-2 text-sm text-slate-600">
              <span
                aria-hidden="true"
                className="size-2.5 rounded-full"
                style={{ backgroundColor: slice.color }}
              />
              {slice.label}
            </span>
            <span className="text-sm font-semibold tabular-nums text-slate-900">
              {slice.count.toLocaleString()}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function AdminBarChart({
  items,
}: {
  items: { label: string; value: number; color: string }[];
}) {
  const maximum = Math.max(...items.map((item) => item.value), 1);

  return (
    <div
      aria-label={items
        .map((item) => `${item.label}: ${item.value}`)
        .join("; ")}
      className="grid h-[250px] gap-2 sm:gap-4"
      role="img"
      style={{
        gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))`,
      }}
    >
      {items.map((item) => {
        const height =
          item.value === 0 ? 0 : Math.max(5, (item.value / maximum) * 100);

        return (
          <div
            className="flex min-w-0 flex-col items-center justify-end gap-2"
            key={item.label}
          >
            <span className="text-xs font-bold tabular-nums text-slate-700">
              {item.value.toLocaleString()}
            </span>
            <div className="flex h-[170px] w-full items-end rounded-t-xl bg-slate-50 px-1 pt-1">
              <div
                className="w-full rounded-t-lg shadow-sm transition-[height] duration-500"
                style={{ backgroundColor: item.color, height: `${height}%` }}
              />
            </div>
            <span className="max-w-full text-center text-xs leading-4 text-slate-500">
              {item.label}
            </span>
          </div>
        );
      })}
    </div>
  );
}

export function AdminGroupedBarChart({
  items,
  series,
}: {
  items: { label: string; values: number[] }[];
  series: { label: string; color: string }[];
}) {
  const maximum = Math.max(
    ...items.flatMap((item) => item.values),
    1,
  );
  const ticks = Array.from({ length: 5 }, (_, index) =>
    Math.round(maximum * (1 - index / 4)),
  );

  return (
    <div
      aria-label={items
        .map(
          (item) =>
            `${item.label}: ${series
              .map(
                (entry, index) =>
                  `${entry.label} ${item.values[index] ?? 0}`,
              )
              .join(", ")}`,
        )
        .join("; ")}
      className="space-y-5"
      role="img"
    >
      <ul className="flex flex-wrap gap-x-5 gap-y-2">
        {series.map((entry) => (
          <li
            className="flex items-center gap-2 text-xs font-medium text-slate-600"
            key={entry.label}
          >
            <span
              aria-hidden="true"
              className="size-2.5 rounded-sm"
              style={{ backgroundColor: entry.color }}
            />
            {entry.label}
          </li>
        ))}
      </ul>

      <div className="grid grid-cols-[2rem_minmax(0,1fr)] gap-2">
        <div
          aria-hidden="true"
          className="flex h-[180px] flex-col justify-between pb-0.5 text-right text-[10px] tabular-nums text-slate-400"
        >
          {ticks.map((tick, index) => (
            <span key={`${index}-${tick}`}>{tick.toLocaleString()}</span>
          ))}
        </div>
        <div className="min-w-0">
          <div className="relative h-[180px]">
            <div
              aria-hidden="true"
              className="absolute inset-0 flex flex-col justify-between"
            >
              {ticks.map((tick, index) => (
                <span
                  className="border-t border-dashed border-slate-200"
                  key={`${index}-${tick}`}
                />
              ))}
            </div>
            <div
              className="relative grid h-full items-end gap-2 sm:gap-4"
              style={{
                gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))`,
              }}
            >
              {items.map((item) => (
                <div
                  className="flex h-full min-w-0 items-end justify-center gap-1"
                  key={item.label}
                >
                  {series.map((entry, index) => {
                    const value = item.values[index] ?? 0;
                    const height =
                      value === 0
                        ? 0
                        : Math.max(3, (value / maximum) * 100);

                    return (
                      <span
                        aria-hidden="true"
                        className="w-full max-w-5 rounded-t-sm transition-[height] duration-500"
                        key={entry.label}
                        style={{
                          backgroundColor: entry.color,
                          height: `${height}%`,
                        }}
                        title={`${item.label} · ${entry.label}: ${value.toLocaleString()}`}
                      />
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
          <div
            aria-hidden="true"
            className="mt-2 grid gap-2 sm:gap-4"
            style={{
              gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))`,
            }}
          >
            {items.map((item) => (
              <span
                className="truncate text-center text-[11px] font-medium text-slate-500"
                key={item.label}
              >
                {item.label}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function AdminLineChart({
  items,
}: {
  items: { label: string; value: number }[];
}) {
  if (!items.length) {
    return (
      <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">
        No revenue data for this period.
      </p>
    );
  }

  const width = 640;
  const height = 220;
  const left = 56;
  const right = 16;
  const top = 16;
  const bottom = 24;
  const maximum = Math.max(...items.map((item) => item.value), 1);
  const chartWidth = width - left - right;
  const chartHeight = height - top - bottom;
  const points = items.map((item, index) => {
    const x =
      left +
      (items.length === 1 ? chartWidth / 2 : (index / (items.length - 1)) * chartWidth);
    const y = top + chartHeight - (item.value / maximum) * chartHeight;
    return { ...item, x, y };
  });
  const ticks = Array.from({ length: 5 }, (_, index) => {
    const ratio = 1 - index / 4;
    return {
      value: Math.round(maximum * ratio),
      y: top + chartHeight * index / 4,
    };
  });

  return (
    <div
      aria-label={items
        .map((item) => `${item.label}: RWF ${item.value.toLocaleString("en-RW")}`)
        .join("; ")}
      className="space-y-2"
      role="img"
    >
      <svg
        aria-hidden="true"
        className="h-52 w-full"
        preserveAspectRatio="none"
        viewBox={`0 0 ${width} ${height}`}
      >
        {ticks.map((tick, index) => (
          <g key={`${index}-${tick.value}`}>
            <line
              stroke="#e2e8f0"
              strokeDasharray="4 4"
              x1={left}
              x2={width - right}
              y1={tick.y}
              y2={tick.y}
            />
            <text
              fill="#94a3b8"
              fontSize="10"
              textAnchor="end"
              x={left - 8}
              y={tick.y + 3}
            >
              {tick.value.toLocaleString("en-RW")}
            </text>
          </g>
        ))}
        {points.length > 1 ? (
          <polyline
            fill="none"
            points={points.map((point) => `${point.x},${point.y}`).join(" ")}
            stroke="#1768ac"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="3"
          />
        ) : null}
        {points.map((point) => (
          <circle
            cx={point.x}
            cy={point.y}
            fill="white"
            key={point.label}
            r="4"
            stroke="#1768ac"
            strokeWidth="3"
          >
            <title>
              {point.label}: RWF {point.value.toLocaleString("en-RW")}
            </title>
          </circle>
        ))}
      </svg>
      <div
        aria-hidden="true"
        className="grid gap-1"
        style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}
      >
        {items.map((item) => (
          <span
            className="truncate text-center text-[11px] font-medium text-slate-500"
            key={item.label}
          >
            {item.label}
          </span>
        ))}
      </div>
    </div>
  );
}

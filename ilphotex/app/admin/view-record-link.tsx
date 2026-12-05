import Link from "next/link";

export default function ViewRecordLink({
  href,
  label,
}: {
  href: string;
  label: string;
}) {
  return (
    <Link
      aria-label={`View ${label} details`}
      className="inline-flex size-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 shadow-sm transition hover:border-[#1768ac] hover:bg-blue-50 hover:text-[#1768ac] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-100"
      href={href}
      title={`View ${label}`}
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
  );
}

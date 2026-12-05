import Link from "next/link";

export default function EditRecordLink({
  href,
  label,
}: {
  href: string;
  label: string;
}) {
  return (
    <Link
      aria-label={`Edit ${label}`}
      className="inline-flex size-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 shadow-sm transition hover:border-[#1768ac] hover:bg-blue-50 hover:text-[#1768ac] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-100"
      href={href}
      title={`Edit ${label}`}
    >
      <svg
        aria-hidden="true"
        className="size-4"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.8"
      >
        <path d="M12 20h9" />
        <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z" />
      </svg>
    </Link>
  );
}

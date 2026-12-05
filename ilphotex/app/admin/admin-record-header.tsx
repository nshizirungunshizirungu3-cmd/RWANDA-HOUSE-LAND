import Image from "next/image";

export default function AdminRecordHeader({
  recordType,
  title,
  recordId,
  status,
  statusClass,
}: {
  recordType: string;
  title: string;
  recordId: string;
  status: string;
  statusClass: string;
}) {
  return (
    <header className="mt-4 overflow-hidden rounded-2xl bg-gradient-to-r from-[#092f57] to-[#1768ac] p-5 text-white shadow-md sm:p-6">
      <div className="flex flex-wrap items-center gap-4">
        <span className="flex size-14 shrink-0 items-center justify-center rounded-xl bg-white p-2 shadow-sm">
          <Image
            alt="ILS Rwanda House Land"
            className="h-full w-full object-contain"
            height={768}
            src="/ils-rwanda-logo.png"
            width={1152}
          />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-blue-100">
            Rwanda House Land · {recordType}
          </p>
          <h1 className="mt-1 break-words text-xl font-bold tracking-tight sm:text-2xl">
            {title}
          </h1>
          <p className="mt-1 break-all text-xs text-blue-100/80">
            ID: {recordId}
          </p>
        </div>
        <span
          className={`rounded-full px-3 py-1.5 text-xs font-bold ${statusClass}`}
        >
          {status}
        </span>
      </div>
    </header>
  );
}

import Image from "next/image";
import Link from "next/link";

type Agent = {
  id: string;
  name: string;
  province: string | null;
  district: string | null;
  approvedListings: number;
  hasProfilePhoto: boolean;
};

type AgentCardProps = {
  agent: Agent;
  labels: {
    verified: string;
    viewProfile: string;
    propertySingular: string;
    propertiesPlural: string;
  };
};

export default function AgentCard({ agent, labels }: AgentCardProps) {
  const initials = agent.name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0] ?? "")
    .join("")
    .toUpperCase();
  const location = [agent.district, agent.province].filter(Boolean).join(", ");
  const photoUrl = `/api/agents/${encodeURIComponent(agent.id)}/photo`;

  return (
    <article className="flex h-full flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm transition duration-200 hover:-translate-y-1 hover:shadow-lg">
      <div className="relative h-12 shrink-0 bg-gradient-to-r from-[#073b70] via-[#1768ac] to-[#073b70]">
        <div className="absolute -bottom-8 left-1/2 flex size-[68px] -translate-x-1/2 items-center justify-center overflow-hidden rounded-full border-4 border-white bg-gradient-to-br from-[#1768ac] to-[#073b70] text-xl font-extrabold text-white shadow-md">
          {agent.hasProfilePhoto ? (
            <Image
              alt={agent.name}
              className="object-cover"
              fill
              sizes="68px"
              src={photoUrl}
              unoptimized
            />
          ) : (
            initials
          )}
        </div>
      </div>
      <div className="flex flex-1 flex-col items-center px-3 pb-3 pt-10 text-center">
        <h3 className="line-clamp-2 min-h-10 w-full text-sm font-bold leading-5 text-slate-900">
          {agent.name}
        </h3>
        <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-[#6b9f08]">
          <svg aria-hidden="true" className="size-3.5" fill="currentColor" viewBox="0 0 20 20">
            <path d="M10 1.7 12.2 4l3.2-.2.8 3.1 2.7 1.8-1.2 3 1.2 3-2.7 1.8-.8 3.1-3.2-.2L10 21.7l-2.2-2.3-3.2.2-.8-3.1L1.1 14.7l1.2-3-1.2-3 2.7-1.8.8-3.1 3.2.2L10 1.7Zm-1.1 12.8 5-5-1.4-1.4-3.6 3.6-1.5-1.5L6 11.6l2.9 2.9Z" />
          </svg>
          {labels.verified}
        </p>
        <p className="mt-2 truncate text-xs text-slate-500" title={location}>
          {location || "\u00a0"}
        </p>
        <p className="mt-1 text-xs text-slate-500">
          {agent.approvedListings}{" "}
          {agent.approvedListings === 1
            ? labels.propertySingular
            : labels.propertiesPlural}
        </p>
        <Link
          aria-label={`${labels.viewProfile}: ${agent.name}`}
          className="mt-3 inline-flex min-h-9 w-full items-center justify-center rounded-lg bg-[#eaf3fb] px-3 py-2 text-xs font-bold text-[#073b70] transition hover:bg-[#dcecff] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-200"
          href={`/agents/${encodeURIComponent(agent.id)}`}
        >
          {labels.viewProfile}
        </Link>
      </div>
    </article>
  );
}

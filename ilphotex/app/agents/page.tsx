import Link from "next/link";
import { Suspense } from "react";
import AgentCard from "./agent-card";
import { getPrisma } from "@/lib/prisma";

type Props = {
  searchParams: Promise<{ page?: string }>;
};

const pageSize = 24;
const cardLabels = {
  verified: "Verified agent",
  viewProfile: "View profile",
  propertySingular: "property",
  propertiesPlural: "properties",
};

async function AgentsPageContent({ searchParams }: Props) {
  const params = await searchParams;
  const requestedPage = Number(params.page);
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
  const where = { status: "APPROVED" as const, isActive: true };
  const prisma = getPrisma();
  const [total, records] = await Promise.all([
    prisma.agent.count({ where }),
    prisma.agent.findMany({
      where,
      orderBy: { name: "asc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      select: {
        id: true,
        name: true,
        province: true,
        district: true,
        profilePhotoMimeType: true,
        _count: {
          select: { listings: { where: { status: "APPROVED" } } },
        },
      },
    }),
  ]);
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const agents = records.map((agent) => ({
    id: agent.id,
    name: agent.name,
    province: agent.province,
    district: agent.district,
    approvedListings: agent._count.listings,
    hasProfilePhoto: Boolean(agent.profilePhotoMimeType),
  }));

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-[1180px] items-center justify-between px-4 py-4 sm:px-6">
          <Link className="font-bold text-[#073b70]" href="/">ILS Rwanda House Land</Link>
          <Link className="text-sm font-semibold text-[#1768ac] hover:underline" href="/">Home</Link>
        </div>
      </header>
      <div className="mx-auto max-w-[1180px] px-4 py-10 sm:px-6 sm:py-14">
        <div className="mb-8">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#1768ac]">ILS Rwanda</p>
          <h1 className="mt-2 text-3xl font-extrabold text-[#17253a] sm:text-4xl">Meet our agents</h1>
          <p className="mt-2 text-sm text-slate-600">Browse verified, active ILS agents across Rwanda.</p>
        </div>
        {agents.length ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-6">
            {agents.map((agent) => (
              <AgentCard agent={agent} key={agent.id} labels={cardLabels} />
            ))}
          </div>
        ) : (
          <p className="rounded-xl border border-slate-200 bg-white px-5 py-12 text-center text-sm text-slate-600">
            No verified agents are available right now.
          </p>
        )}
        {pageCount > 1 ? (
          <nav aria-label="Agent pages" className="mt-8 flex items-center justify-center gap-4">
            {page > 1 ? (
              <Link className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100" href={`/agents?page=${page - 1}`}>
                Previous
              </Link>
            ) : null}
            <span className="text-sm text-slate-600">Page {page} of {pageCount}</span>
            {page < pageCount ? (
              <Link className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100" href={`/agents?page=${page + 1}`}>
                Next
              </Link>
            ) : null}
          </nav>
        ) : null}
      </div>
    </main>
  );
}

export default function AgentsPage(props: Props) {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-600">
          Loading agents…
        </main>
      }
    >
      <AgentsPageContent searchParams={props.searchParams} />
    </Suspense>
  );
}

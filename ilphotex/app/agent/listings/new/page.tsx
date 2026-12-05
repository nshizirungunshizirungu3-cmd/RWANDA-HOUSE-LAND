import Link from "next/link";
import AgentShell from "../../agent-shell";
import AgentListingForm from "../../listing-form";
import AdminStatCard from "@/app/admin/admin-stat-card";
import { requireApprovedAgent } from "@/lib/agent-dashboard-auth";
import { getPrisma } from "@/lib/prisma";
import AgentListingCharts from "../../listing-charts";
import { getAgentListingAnalytics } from "../../listing-analytics";

export default async function NewAgentListingPage() {
  const agent = await requireApprovedAgent();
  const assignments = await getPrisma().sellerAgentAssignment.findMany({
    where: { agentId: agent.id, status: "ACTIVE" },
    orderBy: { assignedAt: "desc" },
    select: { sellerId: true, seller: { select: { name: true } } },
  });
  const sellers = Array.from(
    new Map(
      assignments.map(({ sellerId, seller }) => [sellerId, { id: sellerId, name: seller.name }]),
    ).values(),
  );
  const analytics = await getAgentListingAnalytics(
    agent.id,
    Array.from(new Set(assignments.map(({ sellerId }) => sellerId))),
  );
  const listingCounts = new Map(
    analytics.statusCounts.map(({ status, count }) => [status, count]),
  );

  return (
    <AgentShell
      active="listings"
      agentName={agent.name}
      currentSubsection="add-listing"
      title="Add Listing"
    >
      <div className="mb-5">
        <Link
          className="text-sm font-semibold text-[#1768ac] hover:underline"
          href="/agent/listings?section=my-listings"
        >
          ← Back to my listings
        </Link>
      </div>
      <section
        aria-label="Listing management summary"
        className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        <AdminStatCard
          icon="home"
          label="All Listings"
          tone="blue"
          value={analytics.listingCount}
        />
        <AdminStatCard
          icon="clock"
          label="Pending Review"
          tone="yellow"
          value={listingCounts.get("PENDING") ?? 0}
        />
        <AdminStatCard
          icon="check"
          label="Approved Listings"
          tone="green"
          value={listingCounts.get("APPROVED") ?? 0}
        />
        <AdminStatCard
          icon="users"
          label="Seller Listings"
          tone="violet"
          value={analytics.sellerListingCount}
        />
      </section>
      <AgentListingCharts charts={analytics.charts} />
      <AgentListingForm sellers={sellers} />
    </AgentShell>
  );
}

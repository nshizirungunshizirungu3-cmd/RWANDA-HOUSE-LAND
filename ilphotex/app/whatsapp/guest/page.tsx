import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getPrisma } from "@/lib/prisma";
import GuestListingChat from "./listing-chat";

type Props = {
  searchParams: Promise<{
    listingId?: string | string[];
    threadId?: string | string[];
  }>;
};

async function GuestListingChatPageContent({ searchParams }: Props) {
  const params = await searchParams;
  const listingId =
    typeof params.listingId === "string" ? params.listingId.trim() : "";
  const initialThreadId =
    typeof params.threadId === "string" ? params.threadId.trim() : "";
  if (!listingId || listingId.length > 40 || initialThreadId.length > 40) {
    notFound();
  }

  const listing = await getPrisma().listing.findFirst({
    where: { id: listingId, status: "APPROVED" },
    select: {
      title: true,
      assignedAgent: {
        select: { name: true, status: true, isActive: true },
      },
    },
  });
  if (!listing) notFound();
  const agentName =
    listing.assignedAgent?.status === "APPROVED" &&
    listing.assignedAgent.isActive
      ? listing.assignedAgent.name
      : "ILS Rwanda House Land";

  return (
    <div className="min-h-screen bg-gradient-to-br from-sky-100 via-sky-50 to-blue-100">
      <div className="mx-auto flex max-w-[1500px] justify-end px-3 pt-3 sm:px-6 lg:px-8">
        <Link
          className="rounded-lg border border-sky-200 bg-white/90 px-3 py-2 text-xs font-semibold text-sky-800 shadow-sm transition hover:bg-white"
          href={`/property/${encodeURIComponent(listingId)}`}
        >
          Back to listing
        </Link>
      </div>
      <GuestListingChat
        agentName={agentName}
        initialThreadId={initialThreadId}
        listingId={listingId}
        listingTitle={listing.title}
      />
    </div>
  );
}

export default function GuestListingChatPage(props: Props) {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-sky-50 text-sm text-sky-700">
          Loading chat…
        </main>
      }
    >
      <GuestListingChatPageContent searchParams={props.searchParams} />
    </Suspense>
  );
}

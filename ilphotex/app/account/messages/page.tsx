import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import AgentMessageCenter, {
  type AgentMessageConversation,
} from "@/app/seller/agent-message-center";
import { getSignedInCustomer } from "@/lib/customer-support-auth";
import { getCustomerSupportDashboardThreads } from "@/lib/support-message-view";
import AccountLogoutButton from "../logout-button";

async function CustomerMessagesContent() {
  const customer = await getSignedInCustomer();
  if (!customer) redirect("/admin/login");

  const threads = await getCustomerSupportDashboardThreads(customer.id);
  const conversations: AgentMessageConversation[] = threads.map((thread) => ({
    id: thread.id,
    subject: thread.subject,
    status: thread.status,
    updatedAt: thread.updatedAt.toISOString(),
    peerName:
      thread.agent?.name ??
      thread.listing?.assignedAgent?.name ??
      "Assigned Agent",
    preview: thread.messages[0]?.body ?? "",
    messageCount: thread.messageCount,
    agentConnected: Boolean(thread.agentId ?? thread.listing?.assignedAgentId),
  }));

  return (
    <main className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6">
          <Link href="/" className="flex items-center gap-3">
            <Image
              src="/ils-rwanda-logo.png"
              alt="ILS Rwanda House Land"
              width={1152}
              height={768}
              className="h-12 w-[72px] rounded bg-white object-contain"
            />
            <span className="hidden text-sm font-bold text-slate-800 sm:inline">
              Rwanda House Land
            </span>
          </Link>
          <AccountLogoutButton />
        </div>
      </header>
      <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <Link className="text-sm font-semibold text-[#1768ac] hover:underline" href="/account">
          Back to my account
        </Link>
        <div className="mb-5 mt-5">
          <p className="text-sm font-semibold text-[#1768ac]">Customer account</p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">Customer Messages</h1>
          <p className="mt-1 text-sm text-slate-600">
            Message your assigned Agent and use voice or video calls when both of you are online.
          </p>
        </div>
        <AgentMessageCenter
          conversations={conversations}
          participant="customer"
          participantId={customer.id}
        />
      </section>
    </main>
  );
}

export default function CustomerMessagesPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500">
          Loading messages…
        </main>
      }
    >
      <CustomerMessagesContent />
    </Suspense>
  );
}

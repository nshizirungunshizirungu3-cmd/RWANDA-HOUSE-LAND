import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import WhatsAppInbox from "./whatsapp-inbox";
import { getWhatsAppIdentity, listWhatsAppConversations } from "@/lib/whatsapp-chat";

const dashboardByRole = {
  ADMIN: "/admin",
  AGENT: "/agent",
  SELLER: "/seller",
  CUSTOMER: "/account",
} as const;

type WhatsAppPageProps = {
  searchParams: Promise<{
    supportId?: string | string[];
    supportTopic?: string | string[];
  }>;
};

async function WhatsAppPageContent({ searchParams }: WhatsAppPageProps) {
  const params = await searchParams;
  const identity = await getWhatsAppIdentity();
  if (!identity) redirect("/admin/login");
  const conversations = await listWhatsAppConversations(identity);
  const supportId =
    typeof params.supportId === "string" ? params.supportId : "";
  const supportTopic =
    typeof params.supportTopic === "string" ? params.supportTopic : "";

  return (
    <div className="min-h-screen bg-gradient-to-br from-sky-100 via-sky-50 to-blue-100">
      <div className="mx-auto flex max-w-[1500px] justify-end px-3 pt-3 sm:px-6 lg:px-8">
        <Link
          className="rounded-lg border border-sky-200 bg-white/90 px-3 py-2 text-xs font-semibold text-sky-800 shadow-sm transition hover:bg-white"
          href={dashboardByRole[identity.role]}
        >
          Back to dashboard
        </Link>
      </div>
      <WhatsAppInbox
        identity={identity}
        initialConversations={conversations}
        supportSelection={
          supportId && supportTopic ? { id: supportId, topic: supportTopic } : null
        }
      />
    </div>
  );
}

export default function WhatsAppPage(props: WhatsAppPageProps) {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-sky-50 text-sm text-sky-700">
          Loading messages…
        </main>
      }
    >
      <WhatsAppPageContent searchParams={props.searchParams} />
    </Suspense>
  );
}

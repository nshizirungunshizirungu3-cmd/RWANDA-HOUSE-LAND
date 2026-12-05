import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import SupportWhatsAppChooser from "@/app/support-whatsapp-chooser";
import { getSupportContactOptionsForRole } from "@/lib/support-contact-options";
import { getWhatsAppIdentity } from "@/lib/whatsapp-chat";

const dashboardByRole = {
  ADMIN: "/admin",
  AGENT: "/agent",
  SELLER: "/seller",
  CUSTOMER: "/account",
} as const;

async function SupportPageContent() {
  const identity = await getWhatsAppIdentity();
  if (!identity) redirect("/admin/login");
  const contacts = await getSupportContactOptionsForRole(identity.role);

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-6 sm:px-6 lg:py-10">
      <div className="mx-auto max-w-5xl">
        <Link
          className="text-sm font-semibold text-[#1768ac] hover:underline"
          href={dashboardByRole[identity.role]}
        >
          Back to dashboard
        </Link>
        <header className="mb-5 mt-5">
          <p className="text-sm font-semibold text-[#128c7e]">Rwanda House Land</p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">Get Support</h1>
          <p className="mt-1 text-sm text-slate-600">
            Choose the help topic that matches what you need.
          </p>
        </header>
        <SupportWhatsAppChooser
          contacts={contacts}
        />
      </div>
    </main>
  );
}

export default function SupportPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500">
          Loading Support…
        </main>
      }
    >
      <SupportPageContent />
    </Suspense>
  );
}

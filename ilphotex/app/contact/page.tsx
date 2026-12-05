import Image from "next/image";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import ContactForm from "./contact-form";
import { getPrisma } from "@/lib/prisma";

type Props = {
  searchParams: Promise<{ listingId?: string }>;
};

async function ContactPageContent({ searchParams }: Props) {
  const { listingId: rawListingId } = await searchParams;
  const listingId = rawListingId?.trim().slice(0, 40) ?? "";
  let listingTitle = "";
  const prisma = getPrisma();
  if (listingId) {
    const listing = await prisma.listing.findFirst({
      where: { id: listingId, status: "APPROVED" },
      select: { title: true },
    });
    if (!listing) notFound();
    listingTitle = listing.title;
  }
  const settings = await prisma.systemSetting.findMany({
    where: {
      key: {
        in: [
          "ils_name",
          "ils_description",
          "brand_logo_url",
          "brand_favicon_url",
          "contact_phone",
          "contact_email",
          "contact_address",
        ],
      },
    },
    select: { key: true, value: true },
  });
  const settingValues = new Map(
    settings.map(({ key, value }) => [key, value]),
  );
  const siteName = settingValues.get("ils_name")?.trim() || "Rwanda House Land";
  const siteDescription = settingValues.get("ils_description")?.trim() ?? "";
  const logoPath = settingValues.get("brand_logo_url") || "/ils-rwanda-logo.png";
  const faviconPath =
    settingValues.get("brand_favicon_url") || "/ils-rwanda-logo.png";
  const contactPhone = settingValues.get("contact_phone") ?? "";
  const contactEmail = settingValues.get("contact_email") ?? "";
  const contactAddress = settingValues.get("contact_address") ?? "";

  return (
    <>
      <title>{`Contact ${siteName} · ILS`}</title>
      <link rel="icon" href={faviconPath} />
      <main className="min-h-screen bg-[#f7f9fc] px-4 py-8 sm:px-6">
        <header className="mx-auto mb-8 flex max-w-2xl items-center gap-3">
          <Image
            alt={`${siteName} logo`}
            className="h-12 w-[72px] rounded bg-white object-contain"
            height={768}
            priority
            src={logoPath}
            width={1152}
          />
          <span>
            <span className="block text-sm font-bold text-[#092f57]">
              {siteName}
            </span>
            {siteDescription ? (
              <span className="block max-w-md text-xs text-slate-500">
                {siteDescription}
              </span>
            ) : null}
          </span>
        </header>
        <ContactForm
          listingId={listingId}
          listingTitle={listingTitle}
          siteName={siteName}
        />
        {contactPhone || contactEmail || contactAddress ? (
          <address className="mx-auto mt-5 max-w-2xl rounded-xl border border-slate-200 bg-white p-4 text-center text-sm not-italic text-slate-600 shadow-sm">
            {contactPhone ? (
              <a
                className="font-semibold text-[#1768ac]"
                href={`tel:${contactPhone.replace(/[^\d+]/g, "")}`}
              >
                {contactPhone}
              </a>
            ) : null}
            {contactEmail ? (
              <a
                className="ml-3 font-semibold text-[#1768ac]"
                href={`mailto:${contactEmail}`}
              >
                {contactEmail}
              </a>
            ) : null}
            {contactAddress ? <p className="mt-2">{contactAddress}</p> : null}
          </address>
        ) : null}
      </main>
    </>
  );
}

export default function ContactPage(props: Props) {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-[#f7f9fc] text-sm text-slate-500">
          Loading contact page…
        </main>
      }
    >
      <ContactPageContent {...props} />
    </Suspense>
  );
}

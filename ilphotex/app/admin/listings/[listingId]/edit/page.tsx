import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getAdminSession } from "@/lib/admin-auth";
import { getPrisma } from "@/lib/prisma";
import AdminShell from "../../../admin-shell";
import ListingEditForm from "./listing-edit-form";

type Props = { params: Promise<{ listingId: string }> };

async function ListingEditPage({ params }: Props) {
  const admin = await getAdminSession();
  if (!admin) {
    redirect("/admin/login");
  }

  const { listingId } = await params;
  const listing = await getPrisma().listing.findUnique({
    where: { id: listingId },
    select: {
      id: true,
      title: true,
      description: true,
      category: true,
      listingType: true,
      price: true,
      location: true,
      imageUrls: true,
    },
  });
  if (!listing) {
    notFound();
  }

  return (
    <AdminShell
      active="listings"
      currentSubsection="all"
      adminName={admin.name}
      breadcrumb="ILS Admin / Listings / Edit"
      title="Edit Listing"
    >
      <div className="mx-auto max-w-4xl">
        <Link
          className="inline-flex rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
          href={`/admin/listings/${encodeURIComponent(listing.id)}`}
        >
          Back to listing
        </Link>
        <div className="mt-5">
          <h2 className="text-xl font-bold text-slate-900">{listing.title}</h2>
          <p className="mt-1 text-sm text-slate-500">
            Update the listing details, description, and photos.
          </p>
        </div>
        <ListingEditForm
          listing={{
            id: listing.id,
            title: listing.title,
            description: listing.description ?? "",
            category: listing.category ?? "",
            listingType: listing.listingType ?? "",
            price: listing.price?.toString() ?? "",
            location: listing.location ?? "",
            imageUrls: listing.imageUrls,
          }}
        />
      </div>
    </AdminShell>
  );
}

export default function ListingEditPageRoute(props: Props) {
  return <ListingEditPage params={props.params} />;
}

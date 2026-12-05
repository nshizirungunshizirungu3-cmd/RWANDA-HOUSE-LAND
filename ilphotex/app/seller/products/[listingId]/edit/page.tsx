import { notFound } from "next/navigation";
import { getPrisma } from "@/lib/prisma";
import { requireApprovedSeller } from "@/lib/seller-dashboard-auth";
import { sanitizeSellerRichText } from "@/lib/seller-rich-text";
import { parseSellerHouseFeatures } from "@/lib/seller-listing-validation";
import SellerShell from "../../../seller-shell";
import SellerListingEditForm from "../../../seller-listing-edit-form";
import { SellerSectionHeading } from "../../../seller-ui";

type Props = { params: Promise<{ listingId: string }> };

export default async function SellerListingEditPage({ params }: Props) {
  const seller = await requireApprovedSeller();
  const { listingId } = await params;
  const listing = await getPrisma().listing.findFirst({
    where: {
      publicId: listingId,
      sellerId: seller.id,
      status: { in: ["PENDING", "REJECTED"] },
    },
    select: {
      publicId: true,
      title: true,
      category: true,
      categoryDetails: true,
      houseFeatures: true,
      landUpi: true,
      listingType: true,
      rentalPeriod: true,
      availableFrom: true,
      availableUntil: true,
      price: true,
      location: true,
      description: true,
      latitude: true,
      longitude: true,
      status: true,
    },
  });
  if (!listing) notFound();

  return (
    <SellerShell active="products" currentSubsection="all" sellerName={seller.name} title="Edit Product">
      <SellerSectionHeading
        title="Edit Product"
        detail={`Update ${listing.title} and send it back for ILS review.`}
      />
      <SellerListingEditForm
        listing={{
          publicId: listing.publicId,
          title: listing.title,
          category: listing.category ?? "OTHER",
          categoryDetails: sanitizeSellerRichText(listing.categoryDetails ?? "")?.html ?? "",
          houseFeatures: parseSellerHouseFeatures("HOUSE", listing.houseFeatures) ?? {},
          landUpi: listing.landUpi ?? "",
          listingType: listing.listingType ?? "SALE",
          rentalPeriod: listing.rentalPeriod,
          availableFrom: listing.availableFrom?.toISOString().slice(0, 10) ?? "",
          availableUntil: listing.availableUntil?.toISOString().slice(0, 10) ?? "",
          price: listing.price?.toString() ?? "",
          location: listing.location ?? "",
          description: sanitizeSellerRichText(listing.description ?? "")?.html ?? "",
          latitude: listing.latitude,
          longitude: listing.longitude,
          status: listing.status,
        }}
      />
    </SellerShell>
  );
}

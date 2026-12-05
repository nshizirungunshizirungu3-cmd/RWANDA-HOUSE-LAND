import { NextRequest, NextResponse } from "next/server";
import { getPrisma } from "@/lib/prisma";
import safeImageUrl from "@/lib/safe-image-url";

const pageSize = 12;

export async function GET(request: NextRequest) {
  const rawPage = request.nextUrl.searchParams.get("page");
  if (rawPage && !/^[1-9]\d{0,7}$/.test(rawPage)) {
    return NextResponse.json(
      { error: "Choose a valid listings page." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }
  const page = rawPage ? Number(rawPage) : 1;
  const where = { status: "APPROVED" as const };
  const prisma = getPrisma();
  const totalCount = await prisma.listing.count({ where });
  const pageCount = Math.max(1, Math.ceil(totalCount / pageSize));
  const listings = page <= pageCount
    ? await prisma.listing.findMany({
        where,
        orderBy: { updatedAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          id: true,
          title: true,
          category: true,
          listingType: true,
          rentalPeriod: true,
          price: true,
          location: true,
          imageUrls: true,
          media: {
            where: { kind: "PHOTO" },
            orderBy: { createdAt: "asc" },
            take: 1,
            select: { id: true },
          },
        },
      })
    : [];

  return NextResponse.json(
    {
      totalCount,
      page,
      pageSize,
      listings: listings.map((listing) => ({
        id: listing.id,
        title: listing.title,
        category: listing.category ?? "OTHER",
        listingType: listing.listingType ?? "SALE",
        rentalPeriod: listing.rentalPeriod,
        price: listing.price?.toString() ?? null,
        location: listing.location,
        image:
          (listing.media[0]
            ? `/api/listings/${encodeURIComponent(listing.id)}/media/${encodeURIComponent(listing.media[0].id)}`
            : null) ??
          listing.imageUrls
            .map(safeImageUrl)
            .find((url): url is string => url !== null) ??
          null,
      })),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

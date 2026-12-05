import { NextResponse } from "next/server";
import { getPrisma } from "@/lib/prisma";

export async function GET() {
  const agents = await getPrisma().agent.findMany({
    where: { status: "APPROVED", isActive: true },
    orderBy: { name: "asc" },
    take: 6,
    select: {
      id: true,
      name: true,
      province: true,
      district: true,
      profilePhotoMimeType: true,
      _count: {
        select: {
          listings: { where: { status: "APPROVED" } },
        },
      },
    },
  });

  return NextResponse.json(
    {
      agents: agents.map((agent) => ({
        id: agent.id,
        name: agent.name,
        province: agent.province,
        district: agent.district,
        approvedListings: agent._count.listings,
        hasProfilePhoto: Boolean(agent.profilePhotoMimeType),
      })),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

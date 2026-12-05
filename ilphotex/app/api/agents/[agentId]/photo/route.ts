import { getPrisma } from "@/lib/prisma";

export async function GET(
  _request: Request,
  context: { params: Promise<{ agentId: string }> },
) {
  const { agentId } = await context.params;
  const agent = await getPrisma().agent.findFirst({
    where: { id: agentId, status: "APPROVED", isActive: true },
    select: { profilePhotoBytes: true, profilePhotoMimeType: true },
  });
  if (!agent?.profilePhotoBytes || !agent.profilePhotoMimeType) {
    return new Response("Photo not found.", {
      status: 404,
      headers: { "Cache-Control": "no-store" },
    });
  }

  return new Response(new Uint8Array(agent.profilePhotoBytes), {
    headers: {
      "Cache-Control": "private, no-store",
      "Content-Length": String(agent.profilePhotoBytes.length),
      "Content-Type": agent.profilePhotoMimeType,
      "X-Content-Type-Options": "nosniff",
    },
  });
}

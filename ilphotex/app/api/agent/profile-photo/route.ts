import { NextRequest, NextResponse } from "next/server";
import { getApprovedAgentAccount } from "@/lib/agent-dashboard-auth";
import { getAuditRequestMetadata } from "@/lib/admin-audit";
import {
  isSameOriginMutation,
  isSupportedListingMedia,
} from "@/lib/listing-media";
import { getPrisma } from "@/lib/prisma";

const maxPhotoBytes = 2 * 1024 * 1024;
const maxRequestBytes = maxPhotoBytes + 64 * 1024;

function jsonError(error: string, status: number) {
  return NextResponse.json(
    { error },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

export async function GET() {
  const agent = await getApprovedAgentAccount();
  if (!agent) return jsonError("Sign in with an approved Agent account.", 401);

  const profile = await getPrisma().agent.findUnique({
    where: { id: agent.id },
    select: { profilePhotoBytes: true, profilePhotoMimeType: true },
  });
  if (!profile?.profilePhotoBytes || !profile.profilePhotoMimeType) {
    return jsonError("No profile photo has been uploaded.", 404);
  }

  return new NextResponse(new Uint8Array(profile.profilePhotoBytes), {
    headers: {
      "Cache-Control": "private, no-store",
      "Content-Length": String(profile.profilePhotoBytes.length),
      "Content-Type": profile.profilePhotoMimeType,
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export async function POST(request: NextRequest) {
  const agent = await getApprovedAgentAccount();
  if (!agent) return jsonError("Sign in with an approved Agent account.", 401);
  if (!isSameOriginMutation(request)) {
    return jsonError("This profile photo upload is not allowed.", 403);
  }

  const contentLength = Number(request.headers.get("content-length"));
  if (!Number.isSafeInteger(contentLength) || contentLength < 1) {
    return jsonError("A valid upload size is required.", 411);
  }
  if (contentLength > maxRequestBytes) {
    return jsonError("Profile photos must be no larger than 2 MB.", 413);
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return jsonError("Choose a valid profile photo to upload.", 400);
  }
  const file = formData.get("file");
  if (
    formData.getAll("file").length !== 1 ||
    [...formData.keys()].some((key) => key !== "file") ||
    !(file instanceof File) ||
    !file.size
  ) {
    return jsonError("Choose one profile photo to upload.", 400);
  }
  if (file.size > maxPhotoBytes) {
    return jsonError("Profile photos must be no larger than 2 MB.", 413);
  }

  const photoBytes = new Uint8Array(await file.arrayBuffer());
  if (!isSupportedListingMedia("PHOTO", file.type, photoBytes)) {
    return jsonError("Upload a valid JPEG, PNG, or WebP profile photo.", 415);
  }

  const prisma = getPrisma();
  await prisma.$transaction(async (transaction) => {
    await transaction.agent.update({
      where: { id: agent.id },
      data: {
        profilePhotoUrl: "/api/agent/profile-photo",
        profilePhotoBytes: photoBytes,
        profilePhotoMimeType: file.type,
      },
    });
    await transaction.adminAuditEvent.create({
      data: {
        actorName: agent.name,
        action: "AGENT_PROFILE_PHOTO_UPDATED",
        resourceType: "agent",
        resourceId: agent.id,
        details: { actorRole: "Agent", mimeType: file.type, size: photoBytes.length },
        ...getAuditRequestMetadata(request),
      },
    });
  });

  return NextResponse.json(
    { success: true },
    { headers: { "Cache-Control": "no-store" } },
  );
}

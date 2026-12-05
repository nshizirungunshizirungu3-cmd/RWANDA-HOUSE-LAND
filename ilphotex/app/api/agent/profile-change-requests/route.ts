import { NextRequest, NextResponse } from "next/server";
import { getApprovedAgentAccount } from "@/lib/agent-dashboard-auth";
import { getAuditRequestMetadata } from "@/lib/admin-audit";
import { isSameOriginMutation } from "@/lib/listing-media";
import { getPrisma } from "@/lib/prisma";
import {
  parseAgentProfileChanges,
  type AgentProfileChangeValues,
} from "@/lib/agent-profile-changes";

function jsonError(error: string, status: number) {
  return NextResponse.json(
    { error },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function POST(request: NextRequest) {
  const agent = await getApprovedAgentAccount();
  if (!agent) return jsonError("Sign in with an approved Agent account.", 401);
  if (!isSameOriginMutation(request)) {
    return jsonError("This profile change request is not allowed.", 403);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Enter profile change details and try again.", 400);
  }
  if (
    !isRecord(body) ||
    !isRecord(body.changes) ||
    Object.keys(body).some((key) => !["changes", "reason"].includes(key))
  ) {
    return jsonError("Enter profile change details and try again.", 400);
  }

  const reason = typeof body.reason === "string" ? body.reason.trim() : "";
  if (reason.length < 5 || reason.length > 500) {
    return jsonError("Enter a reason between 5 and 500 characters.", 400);
  }

  const parsedChanges = parseAgentProfileChanges(body.changes);
  if (!parsedChanges.ok) return jsonError(parsedChanges.error, 400);
  const changes = parsedChanges.changes;

  const prisma = getPrisma();
  const current = await prisma.agent.findUnique({
    where: { id: agent.id },
    select: {
      email: true,
      country: true,
      province: true,
      district: true,
      sector: true,
      cell: true,
      village: true,
      referralSource: true,
      latitude: true,
      longitude: true,
    },
  });
  if (!current) return jsonError("Agent account not found.", 404);

  const requested: AgentProfileChangeValues = {};
  const textFields = [
    "email",
    "country",
    "province",
    "district",
    "sector",
    "cell",
    "village",
    "referralSource",
  ] as const;
  for (const field of textFields) {
    if (field in changes && changes[field] !== current[field]) {
      requested[field] = changes[field];
    }
  }

  if ("latitude" in changes && "longitude" in changes) {
    if (
      changes.latitude !== current.latitude ||
      changes.longitude !== current.longitude
    ) {
      requested.latitude = changes.latitude;
      requested.longitude = changes.longitude;
    }
  }

  if (!Object.keys(requested).length) {
    return jsonError("The requested details are already on your profile.", 400);
  }

  if (requested.email) {
    const [existingAgent, existingMarketplaceUser, existingAdmin] =
      await Promise.all([
        prisma.agent.findFirst({
          where: { email: requested.email, id: { not: agent.id } },
          select: { id: true },
        }),
        prisma.marketplaceUser.findFirst({
          where: { email: requested.email },
          select: { id: true },
        }),
        prisma.adminUser.findFirst({
          where: { email: requested.email },
          select: { id: true },
        }),
      ]);
    if (existingAgent || existingMarketplaceUser || existingAdmin) {
      return jsonError("That email is already used by another account.", 409);
    }
  }

  try {
    const created = await prisma.$transaction(async (transaction) => {
      const profileRequest = await transaction.agentProfileChangeRequest.create({
        data: {
          agentId: agent.id,
          activeAgentId: agent.id,
          requestedChanges: requested,
          reason,
        },
        select: { id: true, publicId: true },
      });
      await transaction.adminAuditEvent.create({
        data: {
          actorName: agent.name,
          action: "AGENT_PROFILE_CHANGE_REQUESTED",
          resourceType: "agent",
          resourceId: agent.id,
          details: {
            requestId: profileRequest.id,
            requestedFields: Object.keys(requested),
          },
          ...getAuditRequestMetadata(request),
        },
      });
      return profileRequest;
    });
    return NextResponse.json(
      { success: true, reference: created.publicId },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error: unknown) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2002"
    ) {
      return jsonError("You already have a profile change request awaiting review.", 409);
    }
    throw error;
  }
}

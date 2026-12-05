import { NextRequest, NextResponse } from "next/server";
import { getApprovedAgentAccount } from "@/lib/agent-dashboard-auth";
import { getAuditRequestMetadata } from "@/lib/admin-audit";
import { isSameOriginMutation } from "@/lib/listing-media";
import { getPrisma } from "@/lib/prisma";

const preferenceKeys = [
  "assignments",
  "inquiries",
  "listings",
  "deals",
  "commissions",
  "support",
] as const;

function jsonError(error: string, status: number) {
  return NextResponse.json(
    { error },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function PATCH(request: NextRequest) {
  const agent = await getApprovedAgentAccount();
  if (!agent) return jsonError("Sign in with an approved Agent account.", 401);
  if (!isSameOriginMutation(request)) {
    return jsonError("This profile update is not allowed.", 403);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Enter profile details and try again.", 400);
  }
  if (!isRecord(body)) return jsonError("Enter profile details and try again.", 400);
  const approvalRequiredFields = [
    "email",
    "country",
    "province",
    "district",
    "sector",
    "cell",
    "village",
    "referralSource",
    "latitude",
    "longitude",
  ];
  if (approvalRequiredFields.some((field) => field in body)) {
    return jsonError(
      "Changes to email, location, or registration details require Super Admin approval.",
      403,
    );
  }
  const editableFields = new Set([
    "name",
    "phone",
    "notificationPreferences",
  ]);
  if (Object.keys(body).some((field) => !editableFields.has(field))) {
    return jsonError("This profile field cannot be changed here.", 400);
  }
  const prisma = getPrisma();
  const data: {
    name?: string;
    phone?: string | null;
    notificationPreferences?: object;
  } = {};
  const fields = ["name", "phone"] as const;
  for (const field of fields) {
    if (!(field in body)) continue;
    if (typeof body[field] !== "string") {
      return jsonError("Profile fields must be text.", 400);
    }
    const value = body[field].trim();
    if (value.length > (field === "phone" ? 32 : 100)) {
      return jsonError("One or more profile fields are too long.", 400);
    }
    if (field === "name") {
      if (value.length < 2) return jsonError("Enter a name of at least two characters.", 400);
      data.name = value;
    } else {
      data[field] = value || null;
    }
  }
  if ("notificationPreferences" in body) {
    if (!isRecord(body.notificationPreferences)) {
      return jsonError("Choose valid notification preferences.", 400);
    }
    const preferences: Record<string, boolean> = {};
    for (const key of preferenceKeys) {
      if (!(key in body.notificationPreferences)) {
        return jsonError("All notification preferences must be selected.", 400);
      }
      const enabled = body.notificationPreferences[key];
      if (typeof enabled !== "boolean") {
        return jsonError("Notification preferences must be enabled or disabled.", 400);
      }
      preferences[key] = enabled;
    }
    data.notificationPreferences = preferences;
  }
  if (!Object.keys(data).length) return jsonError("No profile changes were provided.", 400);

  await prisma.$transaction(async (transaction) => {
    await transaction.agent.update({ where: { id: agent.id }, data });
    await transaction.adminAuditEvent.create({
      data: {
        actorName: agent.name,
        action: "AGENT_PROFILE_UPDATED",
        resourceType: "agent",
        resourceId: agent.id,
        details: { actorRole: "Agent", changedFields: Object.keys(data) },
        ...getAuditRequestMetadata(request),
      },
    });
  });

  return NextResponse.json(
    { success: true },
    { headers: { "Cache-Control": "no-store" } },
  );
}

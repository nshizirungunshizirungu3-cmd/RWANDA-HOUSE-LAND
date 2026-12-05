export function getAuditRequestMetadata(request: Pick<Request, "headers">) {
  const forwardedIp = request.headers
    .get("x-forwarded-for")
    ?.split(",")[0]
    ?.trim();
  const realIp = request.headers.get("x-real-ip")?.trim();
  const userAgent = request.headers.get("user-agent")?.slice(0, 512) ?? null;

  return {
    ipAddress: (forwardedIp || realIp || "").slice(0, 64) || null,
    userAgent,
  };
}

export function maskLoginIdentifier(
  identifier: string,
  method: "email" | "phone",
): string {
  if (method === "email") {
    const at = identifier.lastIndexOf("@");
    return at > 0 ? `${identifier.slice(0, 1)}***${identifier.slice(at)}` : "***";
  }
  const digits = identifier.replace(/\D/g, "");
  return digits.length > 4 ? `***${digits.slice(-4)}` : "***";
}

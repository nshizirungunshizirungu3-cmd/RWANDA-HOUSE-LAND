import { NextRequest, NextResponse } from "next/server";
import { getWhatsAppIdentity, searchWhatsAppContacts } from "@/lib/whatsapp-chat";

export async function GET(request: NextRequest) {
  const identity = await getWhatsAppIdentity();
  if (!identity) {
    return NextResponse.json(
      { error: "Sign in with an active account to use WhatsApp." },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }
  const query = request.nextUrl.searchParams.get("q")?.trim().slice(0, 80) ?? "";
  const requestedPage = Number(request.nextUrl.searchParams.get("page") ?? "1");
  const page =
    Number.isInteger(requestedPage) && requestedPage > 0 && requestedPage <= 10000
      ? requestedPage
      : 1;
  const result = await searchWhatsAppContacts(identity, query, page);
  return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
}

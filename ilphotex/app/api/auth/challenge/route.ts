import { NextResponse } from "next/server";
import { createHumanCheckChallenge } from "@/lib/human-check";

export async function POST() {
  const challenge = await createHumanCheckChallenge();
  return NextResponse.json(challenge, {
    headers: { "Cache-Control": "no-store" },
  });
}

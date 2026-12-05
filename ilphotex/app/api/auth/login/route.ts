import { NextRequest } from "next/server";
import { handleLogin } from "@/lib/handle-login";

export async function POST(request: NextRequest) {
  return handleLogin(request);
}

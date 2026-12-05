import { redirect } from "next/navigation";
import { getPublicAccountSession } from "@/lib/account-auth";

export async function getApprovedAgentAccount() {
  const account = await getPublicAccountSession();
  return account?.type === "agent" && account.status === "APPROVED"
    ? account
    : null;
}

export async function requireApprovedAgent() {
  const account = await getPublicAccountSession();
  if (!account || account.type !== "agent") {
    redirect("/admin/login");
  }
  if (account.status !== "APPROVED") {
    redirect("/account");
  }
  return account;
}

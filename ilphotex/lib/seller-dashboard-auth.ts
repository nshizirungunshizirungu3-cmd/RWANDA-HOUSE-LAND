import { redirect } from "next/navigation";
import { getPublicAccountSession } from "@/lib/account-auth";

export async function getApprovedSellerAccount() {
  const account = await getPublicAccountSession();
  return account?.type === "seller" && account.sellerStatus === "APPROVED"
    ? account
    : null;
}

export async function requireApprovedSeller() {
  const account = await getPublicAccountSession();
  if (!account || account.type !== "seller") {
    redirect("/admin/login");
  }
  if (account.sellerStatus !== "APPROVED") {
    redirect("/account");
  }
  return account;
}

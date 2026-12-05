import { getPublicAccountSession } from "@/lib/account-auth";

export async function getSignedInCustomer() {
  const account = await getPublicAccountSession();
  return account?.type === "customer" ? account : null;
}

import type { requireApprovedSeller } from "@/lib/seller-dashboard-auth";

export type AwaitedSellerAccount = Awaited<ReturnType<typeof requireApprovedSeller>>;

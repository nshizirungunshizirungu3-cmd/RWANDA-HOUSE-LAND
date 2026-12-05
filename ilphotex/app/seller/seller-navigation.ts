export type SellerSection =
  | "overview"
  | "products"
  | "agent"
  | "messages"
  | "balance"
  | "support"
  | "notifications"
  | "profile"
  | "settings";

export type SellerSubNavigationItem = {
  id: string;
  label: string;
  href: string;
};

export const sellerSections: {
  id: SellerSection;
  label: string;
  short: string;
  href: string;
}[] = [
  { id: "overview", label: "Overview", short: "OV", href: "/seller" },
  { id: "products", label: "My Products", short: "PR", href: "/seller/products" },
  { id: "agent", label: "My Agent", short: "AG", href: "/seller/agent" },
  { id: "messages", label: "Messages", short: "ME", href: "/seller/messages" },
  { id: "balance", label: "My Balance", short: "BA", href: "/seller/balance" },
  { id: "support", label: "Support", short: "SU", href: "/seller/support" },
  { id: "notifications", label: "Notifications", short: "NO", href: "/seller/notifications" },
  { id: "profile", label: "My Profile", short: "PR", href: "/seller/profile" },
  { id: "settings", label: "Settings", short: "ST", href: "/seller/settings" },
];

export const sellerSubNavigation: Record<
  SellerSection,
  SellerSubNavigationItem[]
> = {
  overview: [{ id: "overview", label: "Dashboard", href: "/seller" }],
  products: [
    { id: "overview", label: "Overview", href: "/seller/products?section=overview" },
    { id: "all", label: "All Products", href: "/seller/products?section=all" },
    { id: "add", label: "Add Product", href: "/seller/products?section=add" },
    { id: "pending", label: "Pending Approval", href: "/seller/products?section=pending" },
    { id: "approved", label: "Approved Products", href: "/seller/products?section=approved" },
    { id: "rejected", label: "Rejected Products", href: "/seller/products?section=rejected" },
    { id: "sold", label: "Sold Products", href: "/seller/products?section=sold" },
    { id: "rented", label: "Rented Products", href: "/seller/products?section=rented" },
    { id: "suspended", label: "Suspended Products", href: "/seller/products?section=suspended" },
  ],
  agent: [
    { id: "overview", label: "Overview", href: "/seller/agent?section=overview" },
    { id: "assigned", label: "Assigned Agent", href: "/seller/agent?section=assigned" },
    { id: "assignment-requests", label: "Assignment Requests", href: "/seller/agent?section=assignment-requests" },
    { id: "information", label: "Agent Information", href: "/seller/agent?section=information" },
    { id: "message-overview", label: "Agent Message Overview", href: "/seller/agent?section=message-overview" },
    { id: "messages", label: "Agent Messages", href: "/seller/agent?section=messages" },
    { id: "activity", label: "Agent Activity", href: "/seller/agent?section=activity" },
  ],
  messages: [
    { id: "overview", label: "Overview", href: "/seller/messages?section=overview" },
    { id: "inquiries", label: "Customer Inquiries", href: "/seller/messages?section=inquiries" },
    { id: "agent", label: "Agent Messages", href: "/seller/messages?section=agent" },
    { id: "ils", label: "ILS Messages", href: "/seller/messages?section=ils" },
    { id: "history", label: "Conversation History", href: "/seller/messages?section=history" },
  ],
  balance: [
    { id: "overview", label: "Balance Overview", href: "/seller/balance?section=overview" },
    { id: "fees", label: "Listing Fee Payments", href: "/seller/balance?section=fees" },
    { id: "history", label: "Payment History", href: "/seller/balance?section=history" },
    { id: "earnings", label: "Sales & Rentals", href: "/seller/balance?section=earnings" },
  ],
  support: [
    { id: "overview", label: "Overview", href: "/seller/support?section=overview" },
    { id: "create", label: "Create Support Request", href: "/seller/support?section=create" },
    { id: "tickets", label: "My Support Tickets", href: "/seller/support?section=tickets" },
    { id: "open", label: "Open Requests", href: "/seller/support?section=open" },
    { id: "resolved", label: "Resolved Requests", href: "/seller/support?section=resolved" },
    { id: "history", label: "Support History", href: "/seller/support?section=history" },
  ],
  notifications: [
    { id: "overview", label: "Overview", href: "/seller/notifications?section=overview" },
    { id: "all", label: "All Notifications", href: "/seller/notifications?section=all" },
    { id: "products", label: "Product Updates", href: "/seller/notifications?section=products" },
    { id: "approval", label: "Product Approval", href: "/seller/notifications?section=approval" },
    { id: "rejection", label: "Product Rejection", href: "/seller/notifications?section=rejection" },
    { id: "payments", label: "Payment Updates", href: "/seller/notifications?section=payments" },
    { id: "inquiries", label: "Customer Inquiries", href: "/seller/notifications?section=inquiries" },
    { id: "agent", label: "Agent Updates", href: "/seller/notifications?section=agent" },
    { id: "support", label: "Support Replies", href: "/seller/notifications?section=support" },
    { id: "account", label: "Account Updates", href: "/seller/notifications?section=account" },
  ],
  profile: [
    { id: "overview", label: "Overview", href: "/seller/profile?section=overview" },
    { id: "personal", label: "Personal Information", href: "/seller/profile?section=personal" },
    { id: "kyc", label: "KYC Information", href: "/seller/profile?section=kyc" },
    { id: "location", label: "Address & Location", href: "/seller/profile?section=location" },
    { id: "photo", label: "Profile Photo", href: "/seller/profile?section=photo" },
    { id: "registration", label: "Registration Details", href: "/seller/profile?section=registration" },
    { id: "status", label: "Account Status", href: "/seller/profile?section=status" },
  ],
  settings: [
    { id: "account", label: "Account Settings", href: "/seller/settings?section=account" },
    { id: "security", label: "Password & Security", href: "/seller/settings?section=security" },
    { id: "sessions", label: "Login Sessions", href: "/seller/settings?section=sessions" },
    { id: "preferences", label: "Notification Preferences", href: "/seller/settings?section=preferences" },
    { id: "privacy", label: "Privacy Settings", href: "/seller/settings?section=privacy" },
  ],
};

export const sellerDefaultSections: Record<SellerSection, string> = {
  overview: "overview",
  products: "overview",
  agent: "overview",
  messages: "overview",
  balance: "overview",
  support: "overview",
  notifications: "overview",
  profile: "overview",
  settings: "account",
};

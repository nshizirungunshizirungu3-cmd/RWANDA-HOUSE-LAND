export type AgentSection =
  | "overview"
  | "sellers"
  | "listings"
  | "customers"
  | "deals"
  | "balance"
  | "messages"
  | "notifications"
  | "profile"
  | "settings";

export type AgentSubNavigationItem = {
  id: string;
  label: string;
  href: string;
};

export const agentSections: {
  id: AgentSection;
  label: string;
  short: string;
  href: string;
}[] = [
  { id: "overview", label: "Overview", short: "OV", href: "/agent" },
  { id: "sellers", label: "Seller Management", short: "SE", href: "/agent/sellers" },
  { id: "listings", label: "Listing Management", short: "LI", href: "/agent/listings" },
  { id: "customers", label: "Customer Management", short: "CU", href: "/agent/customers" },
  { id: "deals", label: "Deals & Transactions", short: "DE", href: "/agent/deals" },
  { id: "balance", label: "My Balance", short: "BA", href: "/agent/balance" },
  { id: "messages", label: "Messages & Support", short: "MS", href: "/agent/messages" },
  { id: "notifications", label: "Notifications", short: "NO", href: "/agent/notifications" },
  { id: "profile", label: "My Profile", short: "PR", href: "/agent/profile" },
  { id: "settings", label: "Settings", short: "ST", href: "/agent/settings" },
];

export const agentSubNavigation: Record<AgentSection, AgentSubNavigationItem[]> = {
  overview: [
    { id: "dashboard", label: "Dashboard", href: "/agent" },
  ],
  sellers: [
    { id: "seller-overview", label: "Overview", href: "/agent/sellers?section=seller-overview" },
    { id: "my-sellers", label: "My Sellers", href: "/agent/sellers?section=my-sellers" },
    { id: "assign-seller", label: "Request Seller Assignment", href: "/agent/sellers?section=assign-seller" },
    { id: "seller-details", label: "Seller Details", href: "/agent/sellers?section=seller-details" },
    { id: "seller-listings", label: "Seller Listings", href: "/agent/sellers?section=seller-listings" },
    { id: "seller-requests", label: "Seller Requests", href: "/agent/sellers?section=seller-requests" },
    { id: "seller-follow-ups", label: "Seller Follow-ups", href: "/agent/sellers?section=seller-follow-ups" },
    { id: "seller-history", label: "Seller History", href: "/agent/sellers?section=seller-history" },
  ],
  listings: [
    { id: "listing-overview", label: "Overview", href: "/agent/listings?section=listing-overview" },
    { id: "my-listings", label: "My Listings", href: "/agent/listings?section=my-listings" },
    { id: "add-listing", label: "Add Listing", href: "/agent/listings/new" },
    { id: "pending", label: "Pending Listings", href: "/agent/listings?section=pending" },
    { id: "approved", label: "Approved Listings", href: "/agent/listings?section=approved" },
    { id: "rejected", label: "Rejected Listings", href: "/agent/listings?section=rejected" },
    { id: "sold", label: "Sold Listings", href: "/agent/listings?section=sold" },
    { id: "rented", label: "Rented Listings", href: "/agent/listings?section=rented" },
    { id: "suspended", label: "Suspended Listings", href: "/agent/listings?section=suspended" },
  ],
  customers: [
    { id: "customer-overview", label: "Overview", href: "/agent/customers?section=customer-overview" },
    { id: "my-customers", label: "My Customers", href: "/agent/customers?section=my-customers" },
    { id: "new-inquiries", label: "New Inquiries", href: "/agent/customers?section=new-inquiries" },
    { id: "active-customers", label: "Active Customers", href: "/agent/customers?section=active-customers" },
    { id: "customer-follow-ups", label: "Customer Follow-ups", href: "/agent/customers?section=customer-follow-ups" },
    { id: "customer-history", label: "Customer History", href: "/agent/customers?section=customer-history" },
    { id: "interested-listings", label: "Interested Listings", href: "/agent/customers?section=interested-listings" },
  ],
  deals: [
    { id: "deal-overview", label: "Overview", href: "/agent/deals?section=deal-overview" },
    { id: "sales-in-progress", label: "Sales in Progress", href: "/agent/deals?section=sales-in-progress" },
    { id: "rentals-in-progress", label: "Rentals in Progress", href: "/agent/deals?section=rentals-in-progress" },
    { id: "completed-deals", label: "Completed Deals", href: "/agent/deals?section=completed-deals" },
    { id: "cancelled-deals", label: "Cancelled Deals", href: "/agent/deals?section=cancelled-deals" },
    { id: "deal-history", label: "Deal History", href: "/agent/deals?section=deal-history" },
  ],
  balance: [
    { id: "balance-overview", label: "Balance Overview", href: "/agent/balance?section=balance-overview" },
    { id: "pending-commission", label: "Pending Commission", href: "/agent/balance?section=pending-commission" },
    { id: "approved-commission", label: "Approved Commission", href: "/agent/balance?section=approved-commission" },
    { id: "paid-commission", label: "Paid Commission", href: "/agent/balance?section=paid-commission" },
    { id: "commission-history", label: "Commission History", href: "/agent/balance?section=commission-history" },
    { id: "payment-records", label: "Payment Records", href: "/agent/balance?section=payment-records" },
  ],
  messages: [
    { id: "message-overview", label: "Overview", href: "/agent/messages?section=message-overview" },
    { id: "seller-messages", label: "Seller Messages", href: "/agent/messages?section=seller-messages" },
    { id: "customer-messages", label: "Customer Messages", href: "/agent/messages?section=customer-messages" },
    { id: "super-admin-messages", label: "Super Admin Messages", href: "/agent/messages?section=super-admin-messages" },
    { id: "support-tickets", label: "Support Tickets", href: "/agent/messages?section=support-tickets" },
    { id: "support-history", label: "My Support History", href: "/agent/messages?section=support-history" },
  ],
  notifications: [
    { id: "notification-overview", label: "Overview", href: "/agent/notifications?section=notification-overview" },
    { id: "all-notifications", label: "All Notifications", href: "/agent/notifications?section=all-notifications" },
    { id: "new-assignment", label: "New Seller Assignment", href: "/agent/notifications?section=new-assignment" },
    { id: "new-inquiry", label: "New Customer Inquiry", href: "/agent/notifications?section=new-inquiry" },
    { id: "listing-approval", label: "Listing Approval", href: "/agent/notifications?section=listing-approval" },
    { id: "listing-rejection", label: "Listing Rejection", href: "/agent/notifications?section=listing-rejection" },
    { id: "deal-updates", label: "Deal Updates", href: "/agent/notifications?section=deal-updates" },
    { id: "commission-updates", label: "Commission Updates", href: "/agent/notifications?section=commission-updates" },
    { id: "support-replies", label: "Support Replies", href: "/agent/notifications?section=support-replies" },
  ],
  profile: [
    { id: "profile-overview", label: "Overview", href: "/agent/profile?section=profile-overview" },
    { id: "personal-information", label: "Personal Information", href: "/agent/profile?section=personal-information" },
    { id: "profile-photo", label: "Profile Photo", href: "/agent/profile?section=profile-photo" },
    { id: "kyc-information", label: "KYC Information", href: "/agent/profile?section=kyc-information" },
    { id: "location", label: "Address & Location", href: "/agent/profile?section=location" },
    { id: "registration-details", label: "Registration Details", href: "/agent/profile?section=registration-details" },
    { id: "account-status", label: "Account Status", href: "/agent/profile?section=account-status" },
  ],
  settings: [
    { id: "settings-overview", label: "Overview", href: "/agent/settings?section=settings-overview" },
    { id: "account-settings", label: "Account Settings", href: "/agent/settings?section=account-settings" },
    { id: "password-security", label: "Password & Security", href: "/agent/settings?section=password-security" },
    { id: "two-factor", label: "Two-Factor Authentication", href: "/agent/settings?section=two-factor" },
    { id: "sessions", label: "Login Sessions", href: "/agent/settings?section=sessions" },
    { id: "notifications", label: "Notification Preferences", href: "/agent/settings?section=notifications" },
    { id: "location", label: "Location Preferences", href: "/agent/settings?section=location" },
  ],
};

export const agentDefaultSections: Record<AgentSection, string> = {
  overview: "dashboard",
  sellers: "seller-overview",
  listings: "listing-overview",
  customers: "customer-overview",
  deals: "deal-overview",
  balance: "balance-overview",
  messages: "message-overview",
  notifications: "notification-overview",
  profile: "profile-overview",
  settings: "settings-overview",
};

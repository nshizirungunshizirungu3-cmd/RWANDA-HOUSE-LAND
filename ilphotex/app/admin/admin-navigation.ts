export type AdminActiveSection =
  | "overview"
  | "listings"
  | "sellers"
  | "agents"
  | "customers"
  | "kyc"
  | "payments"
  | "messages"
  | "reports"
  | "staff"
  | "settings"
  | "audit"
  | "monitoring";
export type AdminSubNavigationItem = {
  id: string;
  label: string;
  href: string;
};

export const adminSections = [
  { id: "overview", label: "Dashboard Overview", short: "OV", href: "/admin" },
  { id: "listings", label: "Listing Management", short: "LI", href: "/admin/listings" },
  { id: "sellers", label: "Seller Management", short: "SE", href: "/admin/sellers" },
  { id: "agents", label: "Agent Management", short: "AG", href: "/admin/agents" },
  { id: "customers", label: "Customer Management", short: "CU", href: "/admin/customers" },
  { id: "kyc", label: "KYC Management", short: "KY", href: "/admin/kyc" },
  { id: "payments", label: "Payments & Revenue", short: "PA", href: "/admin/payments" },
  { id: "messages", label: "Messages & Support", short: "ME", href: "/admin/messages" },
  { id: "reports", label: "Reports & Analytics", short: "RE", href: "/admin/reports" },
  { id: "staff", label: "Admin & Staff", short: "ST", href: "/admin/staff" },
  { id: "settings", label: "System Settings", short: "SY", href: "/admin/settings" },
  { id: "audit", label: "Audit & Security", short: "AU", href: "/admin/audit" },
  { id: "monitoring", label: "System Monitoring", short: "MO", href: "/admin/monitoring" },
] as const;

export const activeSectionHrefs: Record<AdminActiveSection, string> = {
  overview: "/admin",
  listings: "/admin/listings",
  sellers: "/admin/sellers",
  agents: "/admin/agents",
  customers: "/admin/customers",
  kyc: "/admin/kyc",
  payments: "/admin/payments",
  messages: "/admin/messages",
  reports: "/admin/reports",
  staff: "/admin/staff",
  settings: "/admin/settings",
  audit: "/admin/audit",
  monitoring: "/admin/monitoring",
};

export const subNavigation: Record<
  AdminActiveSection,
  AdminSubNavigationItem[]
> = {
  overview: [
    { id: "overview", label: "Overview", href: "/admin?section=overview" },
    { id: "charts", label: "Charts", href: "/admin?section=charts" },
    {
      id: "activity",
      label: "Recent Activities",
      href: "/admin?section=activity",
    },
    {
      id: "attention",
      label: "Needs Attention",
      href: "/admin?section=attention",
    },
    {
      id: "revenue",
      label: "Payments & Revenue",
      href: "/admin?section=revenue",
    },
  ],
  listings: [
    {
      id: "overview",
      label: "Listings Overview",
      href: "/admin/listings?section=overview",
    },
    { id: "all", label: "All Listings", href: "/admin/listings" },
    {
      id: "PENDING",
      label: "Pending Approval",
      href: "/admin/listings?status=PENDING",
    },
    {
      id: "APPROVED",
      label: "Approved Listings",
      href: "/admin/listings?status=APPROVED",
    },
    {
      id: "REJECTED",
      label: "Rejected Listings",
      href: "/admin/listings?status=REJECTED",
    },
    { id: "SOLD", label: "Sold Listings", href: "/admin/listings?status=SOLD" },
    {
      id: "RENTED",
      label: "Rented Listings",
      href: "/admin/listings?status=RENTED",
    },
    {
      id: "EXPIRED",
      label: "Expired Listings",
      href: "/admin/listings?status=EXPIRED",
    },
    {
      id: "SUSPENDED",
      label: "Suspended Listings",
      href: "/admin/listings?status=SUSPENDED",
    },
  ],
  sellers: [
    {
      id: "overview",
      label: "Seller Overview",
      href: "/admin/sellers?section=overview",
    },
    { id: "all", label: "All Sellers", href: "/admin/sellers" },
    {
      id: "registration",
      label: "Seller Registration",
      href: "/admin/sellers?section=registration",
    },
    {
      id: "assignment",
      label: "Seller–Agent Assignment",
      href: "/admin/sellers?section=assignment",
    },
    {
      id: "listings",
      label: "Seller Listings",
      href: "/admin/sellers?section=listings",
    },
    {
      id: "payments",
      label: "Seller Payments",
      href: "/admin/sellers?section=payments",
    },
    {
      id: "all-info",
      label: "Seller All Info",
      href: "/admin/sellers?section=all-info",
    },
    {
      id: "messages",
      label: "Seller Messages",
      href: "/admin/sellers?section=messages",
    },
    {
      id: "support",
      label: "Seller Support",
      href: "/admin/sellers?section=support",
    },
    {
      id: "location",
      label: "Seller Location",
      href: "/admin/sellers?section=location",
    },
    {
      id: "audit",
      label: "Seller Audit",
      href: "/admin/sellers?section=audit",
    },
  ],
  agents: [
    {
      id: "overview",
      label: "Agent Overview",
      href: "/admin/agents?section=overview",
    },
    { id: "all", label: "All Agents", href: "/admin/agents" },
    {
      id: "registration",
      label: "Agent Registration",
      href: "/admin/agents?section=registration",
    },
    {
      id: "assignment",
      label: "Agent–Seller Assignment",
      href: "/admin/agents?section=assignment",
    },
    {
      id: "listings",
      label: "Agent Listings",
      href: "/admin/agents?section=listings",
    },
    {
      id: "customers",
      label: "Agent Customers",
      href: "/admin/agents?section=customers",
    },
    {
      id: "performance",
      label: "Agent Performance",
      href: "/admin/agents?section=performance",
    },
    {
      id: "location",
      label: "Agent Location",
      href: "/admin/agents?section=location",
    },
    {
      id: "all-info",
      label: "Agent All Info",
      href: "/admin/agents?section=all-info",
    },
    {
      id: "messages",
      label: "Agent Messages",
      href: "/admin/agents?section=messages",
    },
    {
      id: "support",
      label: "Agent Support",
      href: "/admin/agents?section=support",
    },
    {
      id: "audit",
      label: "Agent Audit",
      href: "/admin/agents?section=audit",
    },
    {
      id: "commission",
      label: "Agent Commission",
      href: "/admin/agents?section=commission",
    },
  ],
  customers: [
    { id: "overview", label: "Customer Overview", href: "/admin/customers?section=overview" },
    { id: "all", label: "All Customers", href: "/admin/customers" },
    { id: "records", label: "Customer Records", href: "/admin/customers?section=records" },
    { id: "purchases", label: "Customer Purchases", href: "/admin/customers?section=purchases" },
    { id: "rentals", label: "Customer Rentals", href: "/admin/customers?section=rentals" },
    { id: "interactions", label: "Customer–Agent Interaction", href: "/admin/customers?section=interactions" },
    { id: "messages", label: "Customer Messages", href: "/admin/customers?section=messages" },
    { id: "location", label: "Customer Location", href: "/admin/customers?section=location" },
    { id: "audit", label: "Customer Audit", href: "/admin/customers?section=audit" },
  ],
  kyc: [
    { id: "overview", label: "KYC Overview", href: "/admin/kyc?section=overview" },
    { id: "all", label: "All KYC Records", href: "/admin/kyc" },
    { id: "pending", label: "Pending Verification", href: "/admin/kyc?section=pending" },
    { id: "verified", label: "Verified Accounts", href: "/admin/kyc?section=verified" },
    { id: "rejected", label: "Rejected KYC", href: "/admin/kyc?section=rejected" },
    { id: "control", label: "KYC Control", href: "/admin/kyc?section=control" },
    { id: "audit", label: "KYC Audit", href: "/admin/kyc?section=audit" },
  ],
  payments: [
    { id: "overview", label: "Payments Overview", href: "/admin/payments?section=overview" },
    { id: "all", label: "All Payments", href: "/admin/payments" },
    { id: "fees", label: "Seller Listing Fees", href: "/admin/payments?section=fees" },
    { id: "platform", label: "Platform Fees", href: "/admin/payments?section=platform" },
    { id: "commission", label: "Agent Commission", href: "/admin/payments?section=commission" },
    { id: "transactions", label: "Completed Transactions", href: "/admin/payments?section=transactions" },
    { id: "pending", label: "Pending Payments", href: "/admin/payments?section=pending" },
    { id: "failed", label: "Failed Payments", href: "/admin/payments?section=failed" },
    { id: "refunds", label: "Refunds", href: "/admin/payments?section=refunds" },
    { id: "revenue", label: "Revenue Reports", href: "/admin/payments?section=revenue" },
  ],
  messages: [
    { id: "overview", label: "Support Overview", href: "/admin/messages?section=overview" },
    { id: "all", label: "All Messages & Support", href: "/admin/messages" },
    { id: "client", label: "Client Messages", href: "/admin/messages?section=client" },
    { id: "seller", label: "Seller Messages", href: "/admin/messages?section=seller" },
    { id: "agent", label: "Agent Messages", href: "/admin/messages?section=agent" },
    { id: "customer", label: "Customer Messages", href: "/admin/messages?section=customer" },
    { id: "seller-support", label: "Seller Support", href: "/admin/messages?section=seller-support" },
    { id: "agent-support", label: "Agent Support", href: "/admin/messages?section=agent-support" },
    { id: "customer-support", label: "Customer Support", href: "/admin/messages?section=customer-support" },
    { id: "support", label: "All Support Requests", href: "/admin/messages?section=support" },
    { id: "open", label: "Open Conversations", href: "/admin/messages?section=open" },
    { id: "in-progress", label: "In Progress", href: "/admin/messages?section=in-progress" },
    { id: "resolved", label: "Resolved Conversations", href: "/admin/messages?section=resolved" },
  ],
  reports: [
    { id: "general", label: "General System Reports", href: "/admin/reports" },
    { id: "listings", label: "Listings Reports", href: "/admin/reports?section=listings" },
    { id: "sellers", label: "Seller Reports", href: "/admin/reports?section=sellers" },
    { id: "agents", label: "Agent Reports", href: "/admin/reports?section=agents" },
    { id: "customers", label: "Customer Reports", href: "/admin/reports?section=customers" },
    { id: "sales", label: "Sales Reports", href: "/admin/reports?section=sales" },
    { id: "rentals", label: "Rentals Reports", href: "/admin/reports?section=rentals" },
    { id: "payments", label: "Payments & Revenue Reports", href: "/admin/reports?section=payments" },
    { id: "commission", label: "Commission Reports", href: "/admin/reports?section=commission" },
    { id: "location", label: "Location Reports", href: "/admin/reports?section=location" },
  ],
  staff: [
    { id: "overview", label: "Admin Overview", href: "/admin/staff?section=overview" },
    { id: "admins", label: "All Admins", href: "/admin/staff?section=admins" },
    { id: "add-admin", label: "Add Admin", href: "/admin/staff?section=add-admin" },
    { id: "roles", label: "Admin Roles", href: "/admin/staff?section=roles" },
    { id: "staff-accounts", label: "Staff Accounts", href: "/admin/staff?section=staff-accounts" },
    { id: "permissions", label: "Permissions", href: "/admin/staff?section=permissions" },
    { id: "access-control", label: "Access Control", href: "/admin/staff?section=access-control" },
    { id: "sessions", label: "Login Sessions", href: "/admin/staff?section=sessions" },
  ],
  settings: [
    { id: "general", label: "General Settings", href: "/admin/settings" },
    { id: "branding", label: "Branding", href: "/admin/settings?section=branding" },
    { id: "contact", label: "Contact Settings", href: "/admin/settings?section=contact" },
    { id: "support-options", label: "WhatsApp Support", href: "/admin/settings?section=support-options" },
    { id: "payment", label: "Payment Settings", href: "/admin/settings?section=payment" },
    { id: "fees", label: "Fee Settings", href: "/admin/settings?section=fees" },
    { id: "roles", label: "Role Management", href: "/admin/settings?section=roles" },
    { id: "permissions", label: "Permission Settings", href: "/admin/settings?section=permissions" },
    { id: "security", label: "Security Settings", href: "/admin/settings?section=security" },
    { id: "two-factor", label: "Two-Factor Authentication", href: "/admin/settings?section=two-factor" },
    { id: "retention", label: "Data Retention", href: "/admin/settings?section=retention" },
    { id: "datetime", label: "Date & Time Settings", href: "/admin/settings?section=datetime" },
    { id: "location", label: "Location Settings", href: "/admin/settings?section=location" },
    { id: "notifications", label: "Notification Settings", href: "/admin/settings?section=notifications" },
  ],
  audit: [
    { id: "overview", label: "System Audit Overview", href: "/admin/audit" },
    { id: "user", label: "User Activity", href: "/admin/audit?section=user" },
    { id: "admin", label: "Admin Activity", href: "/admin/audit?section=admin" },
    { id: "seller", label: "Seller Activity", href: "/admin/audit?section=seller" },
    { id: "agent", label: "Agent Activity", href: "/admin/audit?section=agent" },
    { id: "customer", label: "Customer Activity", href: "/admin/audit?section=customer" },
    { id: "logins", label: "Login History", href: "/admin/audit?section=logins" },
    {
      id: "failed-logins",
      label: "Failed Login Attempts",
      href: "/admin/audit?section=failed-logins",
    },
    {
      id: "ip-addresses",
      label: "IP Address Logs",
      href: "/admin/audit?section=ip-addresses",
    },
    { id: "security", label: "Security Events", href: "/admin/audit?section=security" },
    { id: "permissions", label: "Permission Changes", href: "/admin/audit?section=permissions" },
  ],
  monitoring: [
    { id: "overview", label: "Monitoring Overview", href: "/admin/monitoring" },
    { id: "growth", label: "Data Growth", href: "/admin/monitoring?section=growth" },
    { id: "database", label: "Database Health", href: "/admin/monitoring?section=database" },
    { id: "api", label: "API Activity", href: "/admin/monitoring?section=api" },
    { id: "roles", label: "Role Usage", href: "/admin/monitoring?section=roles" },
    { id: "providers", label: "Providers & Integrations", href: "/admin/monitoring?section=providers" },
    { id: "sessions", label: "Active Sessions", href: "/admin/monitoring?section=sessions" },
    { id: "security", label: "Security Events", href: "/admin/monitoring?section=security" },
    { id: "email", label: "Email Delivery", href: "/admin/monitoring?section=email" },
    { id: "support", label: "Support Health", href: "/admin/monitoring?section=support" },
    { id: "listings", label: "Listing Operations", href: "/admin/monitoring?section=listings" },
    { id: "data", label: "Data Health", href: "/admin/monitoring?section=data" },
    { id: "logs", label: "System Logs", href: "/admin/monitoring?section=logs" },
  ],
};

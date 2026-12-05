export type CustomerNavigationItem = {
  id: string;
  label: string;
  href: string;
};

export type CustomerNavigationGroup = {
  id: string;
  label: string;
  items: CustomerNavigationItem[];
};

function item(id: string, label: string): CustomerNavigationItem {
  return { id, label, href: id === "overview" ? "/account" : `/account?section=${id}` };
}

export const customerNavigation: CustomerNavigationGroup[] = [
  {
    id: "overview",
    label: "Dashboard",
    items: [item("overview", "Overview")],
  },
  {
    id: "browse",
    label: "Browse Listings",
    items: [
      item("browse-overview", "Browse Overview"),
      item("browse-all", "All Listings"),
      item("browse-houses", "Houses"),
      item("browse-land", "Land"),
      item("browse-cars", "Cars"),
      item("browse-other", "Other Kind"),
      item("browse-sale", "For Sale"),
      item("browse-rent", "For Rent"),
    ],
  },
  {
    id: "interests",
    label: "My Interests",
    items: [
      item("interests-overview", "Interests Overview"),
      item("inquiries", "My Inquiries"),
      item("saved", "My Saved Listings"),
      item("recently-viewed", "Recently Viewed"),
    ],
  },
  {
    id: "deals",
    label: "Purchases & Rentals",
    items: [
      item("deals-overview", "Deals Overview"),
      item("purchase-history", "Purchase History"),
      item("rental-history", "Rental History"),
      item("active-rentals", "Active Rentals"),
      item("completed-deals", "Completed Deals"),
      item("cancelled-deals", "Cancelled Deals"),
    ],
  },
  {
    id: "messages",
    label: "Messages",
    items: [
      item("messages-overview", "Messages Overview"),
      item("agent-messages", "Agent Messages"),
      item("support-messages", "ILS Support Messages"),
      item("conversations", "Conversation History"),
    ],
  },
  {
    id: "notifications",
    label: "Notifications",
    items: [
      item("notifications-overview", "Notifications Overview"),
      item("notifications-all", "All Notifications"),
      item("notifications-listings", "Listing Updates"),
      item("notifications-inquiries", "Inquiry Updates"),
      item("notifications-messages", "New Messages"),
      item("notifications-deals", "Deal Updates"),
      item("notifications-rentals", "Rental Updates"),
      item("notifications-account", "Account Updates"),
    ],
  },
  {
    id: "profile",
    label: "My Profile",
    items: [
      item("profile-overview", "Profile Overview"),
      item("profile-personal", "Personal Information"),
      item("profile-kyc", "KYC Information"),
      item("profile-location", "Address & Location"),
      item("profile-photo", "Profile Photo"),
      item("profile-account", "Account Information"),
    ],
  },
  {
    id: "settings",
    label: "Settings",
    items: [
      item("settings-overview", "Settings Overview"),
      item("settings-account", "Account Settings"),
      item("settings-password", "Password & Security"),
      item("settings-security", "Two-Factor Authentication"),
      item("settings-sessions", "Login Sessions"),
      item("settings-notifications", "Notification Preferences"),
      item("settings-privacy", "Privacy Settings"),
    ],
  },
];

export function resolveCustomerSection(value: string | string[] | undefined) {
  const section = Array.isArray(value) ? value[0] : value;
  return customerNavigation
    .flatMap((group) => group.items)
    .find((entry) => entry.id === section)?.id ?? "overview";
}

export function getCustomerSectionLabel(section: string) {
  return customerNavigation
    .flatMap((group) => group.items)
    .find((entry) => entry.id === section)?.label ?? "Overview";
}

import type { WhatsAppRole } from "@/lib/whatsapp-types";

export type SupportContactOption = {
  id: string;
  label: string;
  whatsappPhone: string;
  roles: WhatsAppRole[];
  helperPublicId: string;
  helperName: string;
  helperRole: WhatsAppRole;
};

const supportRoles: WhatsAppRole[] = ["ADMIN", "AGENT", "SELLER", "CUSTOMER"];

export const defaultSupportContactOptions: SupportContactOption[] = [
  {
    id: "NPS0000",
    label: "System Support",
    whatsappPhone: "",
    roles: supportRoles,
    helperPublicId: "",
    helperName: "Super Admin",
    helperRole: "ADMIN",
  },
];

export function parseSupportContactOptions(value: string | null | undefined) {
  if (!value) {
    return defaultSupportContactOptions.map((option) => ({
      ...option,
      roles: [...option.roles],
    }));
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    throw new Error("Saved Support contacts contain invalid JSON.");
  }
  if (!Array.isArray(parsed) || parsed.length < 1 || parsed.length > 20) {
    throw new Error("Configure between one and twenty Support contacts.");
  }
  const seenOptions = new Set<string>();
  const options: SupportContactOption[] = [];
  for (const item of parsed) {
    if (
      typeof item !== "object" ||
      item === null ||
      Array.isArray(item) ||
      !("id" in item) ||
      !("label" in item) ||
      !("whatsappPhone" in item) ||
      !("roles" in item) ||
      typeof item.id !== "string" ||
      !/^[A-Z0-9-]{2,20}$/.test(item.id) ||
      typeof item.label !== "string" ||
      item.label.trim().length < 2 ||
      item.label.length > 80 ||
      typeof item.whatsappPhone !== "string" ||
      (item.whatsappPhone !== "" &&
        !/^\+[1-9]\d{7,14}$/.test(item.whatsappPhone)) ||
      !Array.isArray(item.roles) ||
      item.roles.length < 1 ||
      item.roles.some(
        (role: unknown) =>
          typeof role !== "string" ||
          !supportRoles.includes(role as WhatsAppRole),
      )
    ) {
      throw new Error(
        "Each Support contact needs a valid ID, name, WhatsApp number, and role selection.",
      );
    }
    if (item.id.toUpperCase() === "NPS0000") continue;
    if (
      ("helperPublicId" in item && typeof item.helperPublicId !== "string") ||
      ("helperName" in item && typeof item.helperName !== "string") ||
      ("helperRole" in item &&
        (typeof item.helperRole !== "string" ||
          !supportRoles.includes(item.helperRole as WhatsAppRole)))
    ) {
      throw new Error("Each Support topic needs valid helper details.");
    }
    const helperPublicId =
      "helperPublicId" in item
        ? item.helperPublicId.trim().toUpperCase()
        : item.id.toUpperCase();
    const helperName =
      "helperName" in item ? item.helperName.trim() : item.label.trim();
    const helperRole =
      "helperRole" in item
        ? (item.helperRole as WhatsAppRole)
        : "ADMIN";
    if (
      !/^[A-Z0-9-]{2,20}$/.test(helperPublicId) ||
      helperName.length < 2 ||
      helperName.length > 100
    ) {
      throw new Error("Each Support topic needs a valid helper ID and name.");
    }
    const optionKey = `${helperPublicId}:${item.label.trim().toLocaleLowerCase()}`;
    if (seenOptions.has(optionKey)) {
      throw new Error("A helper cannot be added twice to the same Support topic.");
    }
    seenOptions.add(optionKey);
    options.push({
      id: helperPublicId,
      label: item.label.trim(),
      whatsappPhone: item.whatsappPhone,
      roles: [...new Set(item.roles as WhatsAppRole[])],
      helperPublicId,
      helperName,
      helperRole,
    });
  }
  const defaultContacts = parsed.filter(
    (option) =>
      typeof option === "object" &&
      option !== null &&
      "id" in option &&
      typeof option.id === "string" &&
      option.id.toUpperCase() === "NPS0000",
  );
  if (defaultContacts.length !== 1) {
    throw new Error("Keep the default Super Admin Support contact with ID NPS0000.");
  }
  const defaultContact = defaultContacts[0];
  if (
    !Array.isArray(defaultContact.roles) ||
    supportRoles.some(
      (role) => !(defaultContact.roles as unknown[]).includes(role),
    )
  ) {
    throw new Error("Keep the NPS0000 Super Admin contact available to every role.");
  }
  return [
    { ...defaultSupportContactOptions[0]!, roles: [...supportRoles] },
    ...options,
  ];
}

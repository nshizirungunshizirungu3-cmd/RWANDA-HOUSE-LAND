import { NextRequest, NextResponse } from "next/server";
import { getAdminSession } from "@/lib/admin-auth";
import { hasAdminPermission } from "@/lib/admin-permissions";
import { getAuditRequestMetadata } from "@/lib/admin-audit";
import { isSameOriginMutation } from "@/lib/listing-media";
import { getMfaEncryptionKey } from "@/lib/admin-mfa";
import { getPrisma } from "@/lib/prisma";
import {
  encryptPaymentReceivingAccounts,
  getPaymentAccountEncryptionKey,
  type PaymentReceivingAccount,
} from "@/lib/payment-settings";
import { parseSupportContactOptions } from "@/lib/support-contact-types";

type SettingsPayload = {
  platformFeeRate: string;
  listingSaleFee: string;
  listingRentalFee: string;
  agentCommissionRate: string;
  agentCommissionBasis: string;
};

const commissionBases = [
  "sale_or_full_rent_contract",
  "amount_received",
] as const;

function jsonError(error: string, status: number) {
  return NextResponse.json(
    { error },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

type SettingRule = {
  validate: (value: string) => boolean;
  message: string;
};

const isBoolean = (value: string) => value === "true" || value === "false";
const isShortText = (limit: number) => (value: string) =>
  value.length <= limit;
const validEmail = (value: string) =>
  value === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
const validLocalImagePath = (value: string) =>
  value === "" ||
  (value.length <= 500 &&
    /^\/[a-z\d._/-]+\.(?:png|jpe?g|webp|svg|ico)$/i.test(value) &&
    !value.includes(".."));
const locationListRule = (level: string): SettingRule => ({
  validate: (value) =>
    value.length <= 1500 &&
    value
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean)
      .every((item) => item.length <= 80),
  message: `Enter comma-separated ${level} names, up to 1,500 characters.`,
});

function isValidPaymentAccounts(value: string): boolean {
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    return false;
  }
  return (
    Array.isArray(parsed) &&
    parsed.length <= 5 &&
    parsed.every(
      (item) =>
        typeof item === "object" &&
        item !== null &&
        typeof item.label === "string" &&
        item.label.trim().length > 0 &&
        item.label.length <= 100 &&
        typeof item.provider === "string" &&
        item.provider.trim().length > 0 &&
        item.provider.length <= 100 &&
        typeof item.account === "string" &&
        item.account.trim().length > 0 &&
        item.account.length <= 80,
    )
  );
}

const sectionRules: Record<string, Record<string, SettingRule>> = {
  general: {
    ils_name: {
      validate: (value) => value.length > 0 && value.length <= 80,
      message: "ILS name must be between 1 and 80 characters.",
    },
    ils_description: {
      validate: isShortText(500),
      message: "General information must be 500 characters or fewer.",
    },
    default_country: {
      validate: (value) => value.length > 0 && value.length <= 80,
      message: "Enter a country name of 1 to 80 characters.",
    },
  },
  branding: {
    brand_logo_url: {
      validate: validLocalImagePath,
      message: "Use a local PNG, JPEG, WebP, SVG, or ICO image path for the logo.",
    },
    brand_favicon_url: {
      validate: validLocalImagePath,
      message: "Use a local PNG, JPEG, WebP, SVG, or ICO path for the favicon.",
    },
    brand_primary_color: {
      validate: (value) => /^#[\da-f]{6}$/i.test(value),
      message: "Primary color must be a six-digit hex color.",
    },
    brand_accent_color: {
      validate: (value) => /^#[\da-f]{6}$/i.test(value),
      message: "Accent color must be a six-digit hex color.",
    },
  },
  contact: {
    contact_phone: {
      validate: (value) => value === "" || /^\+?[\d ()-]{7,24}$/.test(value),
      message: "Enter a valid contact phone number.",
    },
    contact_email: {
      validate: validEmail,
      message: "Enter a valid contact email address.",
    },
    contact_address: {
      validate: isShortText(500),
      message: "Contact address must be 500 characters or fewer.",
    },
  },
  "support-options": {
    support_contact_options: {
      validate: (value) => {
        if (!value) return false;
        try {
          parseSupportContactOptions(value);
          return true;
        } catch {
          return false;
        }
      },
      message: "Keep System Support NPS0000 and add valid helper IDs, topics, and role selections.",
    },
  },
  payment: {
    enabled_payment_methods: {
      validate: (value) =>
        value
          .split(",")
          .map((item) => item.trim())
          .filter(Boolean)
          .every((item) =>
            ["MANUAL_CASH", "BANK_TRANSFER", "MOBILE_MONEY", "OTHER"].includes(item),
          ),
      message: "Choose only supported manual payment methods.",
    },
    payment_receiving_instructions: {
      validate: isShortText(1500),
      message: "Payment instructions must be 1,500 characters or fewer.",
    },
    payment_receiving_accounts: {
      validate: isValidPaymentAccounts,
      message: "Enter up to five receiving accounts with a name, provider, and destination.",
    },
  },
  security: {
    admin_password_min_length: {
      validate: (value) => /^\d{2,3}$/.test(value) && Number(value) >= 12 && Number(value) <= 128,
      message: "Minimum administrator password length must be 12 to 128 characters.",
    },
    admin_password_require_uppercase: {
      validate: isBoolean,
      message: "Choose whether uppercase letters are required.",
    },
    admin_password_require_number: {
      validate: isBoolean,
      message: "Choose whether a number is required.",
    },
  },
  "two-factor": {
    admin_mfa_enabled: {
      validate: isBoolean,
      message: "Choose whether administrator MFA is active.",
    },
  },
  retention: {
    data_retention_days: {
      validate: (value) =>
        /^\d{2,4}$/.test(value) && Number(value) >= 30 && Number(value) <= 3650,
      message: "Retention period must be 30 to 3,650 days.",
    },
    data_retention_policy: {
      validate: (value) => ["archive_only", "manual_review"].includes(value),
      message: "Choose a supported retention policy.",
    },
  },
  datetime: {
    date_format: {
      validate: (value) =>
        ["DD/MM/YYYY", "MM/DD/YYYY", "YYYY-MM-DD"].includes(value),
      message: "Choose a supported date format.",
    },
    timezone: {
      validate: (value) => {
        try {
          new Intl.DateTimeFormat("en", { timeZone: value });
          return value.length <= 80;
        } catch {
          return false;
        }
      },
      message: "Choose a valid IANA timezone.",
    },
  },
  location: {
    supported_countries: locationListRule("country"),
    supported_provinces: locationListRule("province"),
    supported_districts: locationListRule("district"),
    supported_sectors: locationListRule("sector"),
    supported_cells: locationListRule("cell"),
    supported_villages: locationListRule("village"),
    location_hierarchy: {
      validate: (value) => value === "country-province-district",
      message: "Choose the supported location hierarchy.",
    },
  },
  notifications: {
    system_notifications_enabled: {
      validate: isBoolean,
      message: "Choose whether system notifications are enabled.",
    },
    email_notifications_enabled: {
      validate: isBoolean,
      message: "Choose whether email notifications are enabled.",
    },
    notification_recipient: {
      validate: validEmail,
      message: "Enter a valid notification recipient email.",
    },
  },
};

function readSectionValues(
  section: string,
  rawValues: unknown,
): { values?: Record<string, string>; error?: string } {
  const rules = sectionRules[section];
  if (!rules || !isRecord(rawValues)) {
    return { error: "Choose a supported settings section." };
  }
  const entries = Object.entries(rawValues);
  if (!entries.length || entries.some(([key]) => !(key in rules))) {
    return { error: "This settings section contains unsupported fields." };
  }
  const values: Record<string, string> = {};
  for (const [key, rawValue] of entries) {
    if (typeof rawValue !== "string") {
      return { error: "Enter valid settings." };
    }
    const rule = rules[key]!;
    const value = rawValue.trim();
    if (!rule.validate(value)) return { error: rule.message };
    values[key] = value;
  }
  if (
    section === "notifications" &&
    values.system_notifications_enabled === "true" &&
    !values.notification_recipient
  ) {
    return {
      error: "Set an internal alert recipient before enabling support inquiry alerts.",
    };
  }
  return { values };
}

export async function PUT(request: NextRequest) {
  const admin = await getAdminSession();
  if (!admin) return jsonError("Sign in as an administrator to continue.", 401);
  if (!(await hasAdminPermission(admin.id, "settings.manage"))) {
    return jsonError("You do not have permission to change system settings.", 403);
  }
  if (!isSameOriginMutation(request)) {
    return jsonError("This settings request is not allowed.", 403);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Enter valid settings.", 400);
  }
  if (!isRecord(body)) return jsonError("Enter valid settings.", 400);

  if (typeof body.section === "string") {
    const section = body.section;
    const result = readSectionValues(section, body.values);
    if (!result.values) return jsonError(result.error ?? "Enter valid settings.", 400);
    const values = result.values;
    const accountsSubmitted =
      section === "payment" &&
      values.payment_receiving_accounts !== undefined;
    if (accountsSubmitted && !getPaymentAccountEncryptionKey()) {
      return jsonError(
        "Set PAYMENT_ACCOUNT_ENCRYPTION_KEY before saving receiving-account details.",
        503,
      );
    }
    if (
      section === "two-factor" &&
      values.admin_mfa_enabled === "true" &&
      !getMfaEncryptionKey()
    ) {
      return jsonError(
        "Set ADMIN_MFA_ENCRYPTION_KEY before activating administrator MFA.",
        503,
      );
    }
    const prisma = getPrisma();
    const settingEntries = Object.entries(values).filter(
      ([key]) => key !== "payment_receiving_accounts",
    );
    const paymentAccounts = accountsSubmitted
      ? (JSON.parse(
          values.payment_receiving_accounts!,
        ) as PaymentReceivingAccount[])
      : [];
    if (accountsSubmitted && paymentAccounts.length > 0) {
      settingEntries.push([
        "payment_receiving_accounts_encrypted",
        encryptPaymentReceivingAccounts(paymentAccounts),
      ]);
    }
    await prisma.$transaction(async (transaction) => {
      let policyChanged = false;
      if (section === "two-factor") {
        const current = await transaction.systemSetting.findUnique({
          where: { key: "admin_mfa_enabled" },
          select: { value: true },
        });
        policyChanged =
          (current?.value === "true") !== (values.admin_mfa_enabled === "true");
      }
      for (const [key, value] of settingEntries) {
        await transaction.systemSetting.upsert({
          where: { key },
          create: { key, value, updatedByAdminId: admin.id },
          update: { value, updatedByAdminId: admin.id },
        });
      }
      if (accountsSubmitted && paymentAccounts.length === 0) {
        await transaction.systemSetting.deleteMany({
          where: { key: "payment_receiving_accounts_encrypted" },
        });
      }
      if (section === "two-factor" && policyChanged) {
        await transaction.adminSession.deleteMany();
        await transaction.adminMfaChallenge.deleteMany();
        if (values.admin_mfa_enabled === "false") {
          await transaction.adminUser.updateMany({
            data: {
              mfaSecretEncrypted: null,
              mfaEnrolledAt: null,
              mfaLastTotpStep: null,
            },
          });
        }
      }
      await transaction.adminAuditEvent.create({
        data: {
          adminId: admin.id,
          actorName: admin.name,
          action:
            section === "two-factor"
              ? "ADMIN_MFA_POLICY_UPDATED"
              : "SYSTEM_SETTINGS_UPDATED",
          resourceType: "SystemSetting",
          details: {
            section,
            keys: [
              ...settingEntries.map(([key]) => key),
              ...(accountsSubmitted && paymentAccounts.length === 0
                ? ["payment_receiving_accounts_encrypted"]
                : []),
            ],
            ...(section === "two-factor"
              ? { enabled: values.admin_mfa_enabled === "true" }
              : {}),
          },
          ...getAuditRequestMetadata(request),
        },
      });
    });

    return NextResponse.json(
      { success: true },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  const fields: SettingsPayload = {
    platformFeeRate:
      typeof body.platformFeeRate === "string" ? body.platformFeeRate.trim() : "",
    listingSaleFee:
      typeof body.listingSaleFee === "string" ? body.listingSaleFee.trim() : "",
    listingRentalFee:
      typeof body.listingRentalFee === "string"
        ? body.listingRentalFee.trim()
        : "",
    agentCommissionRate:
      typeof body.agentCommissionRate === "string"
        ? body.agentCommissionRate.trim()
        : "",
    agentCommissionBasis:
      typeof body.agentCommissionBasis === "string"
        ? body.agentCommissionBasis.trim()
        : "",
  };
  if (!/^(?:\d{1,3})(?:\.\d{1,2})?$/.test(fields.platformFeeRate)) {
    return jsonError("Platform fee must be between 0 and 100 percent.", 400);
  }
  if (Number(fields.platformFeeRate) > 100) {
    return jsonError("Platform fee must be between 0 and 100 percent.", 400);
  }
  if (
    !/^\d{1,7}$/.test(fields.listingSaleFee) ||
    !/^\d{1,7}$/.test(fields.listingRentalFee)
  ) {
    return jsonError("Listing fees must be whole RWF amounts.", 400);
  }
  if (
    fields.agentCommissionRate !== "" &&
    (!/^(?:\d{1,3})(?:\.\d{1,2})?$/.test(fields.agentCommissionRate) ||
      Number(fields.agentCommissionRate) > 100)
  ) {
    return jsonError("Agent commission must be between 0 and 100 percent.", 400);
  }
  if (
    (fields.agentCommissionRate === "") !==
    (fields.agentCommissionBasis === "")
  ) {
    return jsonError(
      "Set both the agent commission rate and calculation basis, or leave both blank.",
      400,
    );
  }
  if (
    fields.agentCommissionBasis !== "" &&
    !commissionBases.some((basis) => basis === fields.agentCommissionBasis)
  ) {
    return jsonError("Choose a supported commission calculation basis.", 400);
  }

  const values = {
    platform_fee_rate: fields.platformFeeRate,
    listing_sale_fee_rwf: fields.listingSaleFee,
    listing_rental_fee_rwf: fields.listingRentalFee,
    agent_commission_rate: fields.agentCommissionRate,
    agent_commission_basis: fields.agentCommissionBasis,
    payment_provider: "manual",
  };
  const prisma = getPrisma();
  await prisma.$transaction(async (transaction) => {
    for (const [key, value] of Object.entries(values)) {
      await transaction.systemSetting.upsert({
        where: { key },
        create: { key, value, updatedByAdminId: admin.id },
        update: { value, updatedByAdminId: admin.id },
      });
    }
    await transaction.adminAuditEvent.create({
      data: {
        adminId: admin.id,
        actorName: admin.name,
        action: "SYSTEM_SETTINGS_UPDATED",
        resourceType: "SystemSetting",
        details: { keys: Object.keys(values) },
        ...getAuditRequestMetadata(request),
      },
    });
  });

  return NextResponse.json(
    { success: true },
    { headers: { "Cache-Control": "no-store" } },
  );
}

"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import {
  parseSupportContactOptions,
  type SupportContactOption,
} from "@/lib/support-contact-types";
import type { WhatsAppRole } from "@/lib/whatsapp-types";

type Settings = Record<string, string>;
type PaymentAccount = { label: string; provider: string; account: string };
type SupportHelper = {
  publicId: string;
  name: string;
  role: WhatsAppRole;
  whatsappPhone: string;
};

type Props = {
  initial: Settings;
  section: string;
  mfaEncryptionReady: boolean;
  mfaAdminCounts: { total: number; enrolled: number };
  initialPaymentAccounts: PaymentAccount[];
  paymentAccountEncryptionReady: boolean;
  paymentAccountsWarning: string;
};

const sectionTitles: Record<string, string> = {
  general: "General Settings",
  branding: "Branding Settings",
  contact: "Contact Settings",
  "support-options": "WhatsApp Support",
  payment: "Payment Settings",
  fees: "Fee Settings",
  roles: "Role Management",
  permissions: "Permission Settings",
  security: "Security Settings",
  "two-factor": "Two-Factor Authentication",
  retention: "Data Retention",
  datetime: "Date & Time Settings",
  location: "Location Settings",
  notifications: "Notification Settings",
};

const sectionFieldKeys: Record<string, string[]> = {
  general: ["ils_name", "ils_description", "default_country"],
  branding: [
    "brand_logo_url",
    "brand_favicon_url",
    "brand_primary_color",
    "brand_accent_color",
  ],
  contact: ["contact_phone", "contact_email", "contact_address"],
  "support-options": ["support_contact_options"],
  payment: ["enabled_payment_methods", "payment_receiving_instructions"],
  security: [
    "admin_password_min_length",
    "admin_password_require_uppercase",
    "admin_password_require_number",
  ],
  "two-factor": ["admin_mfa_enabled"],
  retention: ["data_retention_days", "data_retention_policy"],
  datetime: ["date_format", "timezone"],
  location: [
    "supported_countries",
    "supported_provinces",
    "supported_districts",
    "supported_sectors",
    "supported_cells",
    "supported_villages",
    "location_hierarchy",
  ],
  notifications: [
    "system_notifications_enabled",
    "email_notifications_enabled",
    "notification_recipient",
  ],
};

const inputClass =
  "mt-1.5 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal text-slate-700 outline-none focus:border-[#1768ac] focus:ring-4 focus:ring-blue-100";
const labelClass = "text-sm font-semibold text-slate-700";

export default function SystemSettingsForm({
  initial,
  section,
  mfaEncryptionReady,
  mfaAdminCounts,
  initialPaymentAccounts,
  paymentAccountEncryptionReady,
  paymentAccountsWarning,
}: Props) {
  const router = useRouter();
  const [values, setValues] = useState(initial);
  const [paymentAccounts, setPaymentAccounts] = useState(initialPaymentAccounts);
  const [supportContacts, setSupportContacts] = useState(() =>
    parseSupportContactOptions(initial.support_contact_options),
  );
  const [supportTopic, setSupportTopic] = useState("");
  const [supportRoles, setSupportRoles] = useState<WhatsAppRole[]>([
    "CUSTOMER",
    "SELLER",
    "AGENT",
    "ADMIN",
  ]);
  const [helperPublicId, setHelperPublicId] = useState("");
  const [helperPreview, setHelperPreview] = useState<SupportHelper | null>(null);
  const [helperLookupLoading, setHelperLookupLoading] = useState(false);
  const [helperLookupMessage, setHelperLookupMessage] = useState("");
  const [message, setMessage] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const title = sectionTitles[section] ? sectionTitles[section] : sectionTitles.general;

  function update(name: string, value: string) {
    setValues((current) => ({ ...current, [name]: value }));
  }

  async function lookupSupportHelper() {
    const publicId = helperPublicId.trim().toUpperCase();
    setHelperPublicId(publicId);
    setHelperPreview(null);
    setHelperLookupMessage("");
    if (!publicId) {
      setHelperLookupMessage("Enter the helper's public ID.");
      return;
    }
    setHelperLookupLoading(true);
    try {
      const response = await fetch(
        `/api/admin/support-contacts/lookup?id=${encodeURIComponent(publicId)}`,
        { cache: "no-store" },
      );
      const result: { error?: string; helper?: SupportHelper } = await response.json();
      if (!response.ok || !result.helper) {
        throw new Error(result.error ?? "Could not find that helper.");
      }
      setHelperPreview(result.helper);
      setHelperLookupMessage("Helper found. Confirm the topic and roles, then add it.");
    } catch (reason) {
      setHelperLookupMessage(
        reason instanceof Error ? reason.message : "Could not look up the helper.",
      );
    } finally {
      setHelperLookupLoading(false);
    }
  }

  async function persistSupportContacts(next: SupportContactOption[]) {
    setMessage("");
    setIsSaving(true);
    try {
      const response = await fetch("/api/admin/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          section: "support-options",
          values: { support_contact_options: JSON.stringify(next) },
        }),
      });
      const result: { error?: string } = await response.json();
      if (!response.ok) {
        throw new Error(result.error ?? "Unable to save Support settings.");
      }
      setSupportContacts(next);
      update("support_contact_options", JSON.stringify(next));
      setMessage("WhatsApp Support settings saved.");
      router.refresh();
      return true;
    } catch (reason) {
      setMessage(
        reason instanceof Error
          ? reason.message
          : "Connection error. Support settings were not saved.",
      );
      return false;
    } finally {
      setIsSaving(false);
    }
  }

  async function addSupportContact() {
    const label = supportTopic.trim();
    if (!label || !helperPreview || supportRoles.length === 0) {
      setMessage("Enter a topic, find a helper, and select at least one role.");
      return;
    }
    if (
      supportContacts.some(
        (contact) =>
          contact.helperPublicId === helperPreview.publicId &&
          contact.label.toLocaleLowerCase() === label.toLocaleLowerCase(),
      )
    ) {
      setMessage("That helper is already assigned to this topic.");
      return;
    }
    const next = [
      ...supportContacts,
      {
        id: helperPreview.publicId,
        label,
        whatsappPhone: helperPreview.whatsappPhone,
        roles: supportRoles,
        helperPublicId: helperPreview.publicId,
        helperName: helperPreview.name,
        helperRole: helperPreview.role,
      },
    ];
    if (await persistSupportContacts(next)) {
      setSupportTopic("");
      setHelperPublicId("");
      setHelperPreview(null);
      setHelperLookupMessage("");
    }
  }

  async function removeSupportContact(contact: SupportContactOption) {
    await persistSupportContacts(
      supportContacts.filter(
        (option) =>
          !(
            option.helperPublicId === contact.helperPublicId &&
            option.label.toLocaleLowerCase() ===
              contact.label.toLocaleLowerCase()
          ),
      ),
    );
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setIsSaving(true);
    try {
      const payload =
        section === "fees"
          ? {
              platformFeeRate: values.platformFeeRate,
              listingSaleFee: values.listingSaleFee,
              listingRentalFee: values.listingRentalFee,
              agentCommissionRate: values.agentCommissionRate,
              agentCommissionBasis: values.agentCommissionBasis,
            }
          : {
              section,
              values: {
                ...Object.fromEntries(
                  (sectionFieldKeys[section] ?? sectionFieldKeys.general!).map(
                  (key) => [key, values[key] ?? ""],
                  ),
                ),
                ...(section === "payment" && paymentAccountEncryptionReady
                  ? { payment_receiving_accounts: JSON.stringify(paymentAccounts) }
                  : {}),
              },
            };
      const response = await fetch("/api/admin/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result: { error?: string } = await response.json();
      if (!response.ok) {
        setMessage(result.error ?? "Unable to save settings.");
        return;
      }
      setMessage(
        section === "two-factor" && values.admin_mfa_enabled === "true"
          ? "MFA is active. Administrator sessions were ended; each admin will enroll at next sign-in."
          : "Settings saved.",
      );
      router.refresh();
    } catch {
      setMessage("Connection error. Settings were not saved.");
    } finally {
      setIsSaving(false);
    }
  }

  if (section === "roles" || section === "permissions") {
    return (
      <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <h3 className="text-base font-bold text-slate-900">{title}</h3>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
          Roles, permissions, and account assignments are managed in the
          Admin &amp; Staff access controls to keep one authoritative permission
          matrix.
        </p>
        <Link
          className="mt-5 inline-flex rounded-lg bg-[#073b70] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0b4d8c]"
          href={`/admin/staff?section=${section === "roles" ? "roles" : "permissions"}`}
        >
          Open {section === "roles" ? "role management" : "permission controls"}
        </Link>
      </section>
    );
  }

  if (section === "two-factor") {
    const enabled = values.admin_mfa_enabled === "true";
    return (
      <form
        className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
        onSubmit={save}
      >
        <h3 className="text-base font-bold text-slate-900">{title}</h3>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
          When enabled, every administrator must enroll an authenticator app
          during their next sign-in. Existing admin sessions are revoked when
          the policy changes.
        </p>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
              Enrollment
            </p>
            <p className="mt-2 text-lg font-bold text-slate-900">
              {mfaAdminCounts.enrolled} / {mfaAdminCounts.total} admins
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Accounts enroll on their next login after MFA is activated.
            </p>
          </div>
          <label className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 p-4">
            <span>
              <span className="block text-sm font-bold text-slate-800">
                Require authenticator verification
              </span>
              <span className="mt-1 block text-xs text-slate-500">
                Policy is currently {enabled ? "active" : "off"}.
              </span>
            </span>
            <input
              aria-label="Require authenticator verification for administrators"
              checked={enabled}
              className="size-5 accent-[#073b70]"
              disabled={!mfaEncryptionReady && !enabled}
              onChange={(event) =>
                update("admin_mfa_enabled", event.target.checked ? "true" : "false")
              }
              type="checkbox"
            />
          </label>
        </div>
        {!mfaEncryptionReady ? (
          <p className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-900">
            Configure ADMIN_MFA_ENCRYPTION_KEY with a randomly generated
            32-byte hexadecimal value before turning this on. Keep that key
            outside source control and back it up securely.
          </p>
        ) : null}
        <p className="mt-4 rounded-lg border border-blue-100 bg-blue-50 px-4 py-3 text-sm leading-6 text-blue-900">
          Turning MFA off allows password-only admin sign-in and clears saved
          authenticator enrollments. If re-enabled later, admins must enroll
          again.
        </p>
        {message ? (
          <p aria-live="polite" className="mt-4 text-sm text-slate-700" role="status">
            {message}
          </p>
        ) : null}
        <div className="mt-5 flex justify-end">
          <button
            className="rounded-lg bg-[#073b70] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0b4d8c] disabled:opacity-60"
            disabled={isSaving || (!mfaEncryptionReady && !enabled)}
            type="submit"
          >
            {isSaving ? "Saving…" : "Save MFA policy"}
          </button>
        </div>
      </form>
    );
  }

  return (
    <form
      className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
      onSubmit={save}
    >
      <h3 className="text-base font-bold text-slate-900">{title}</h3>

      {section === "fees" ? (
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <label className={labelClass}>
            Platform fee (%)
            <input className={inputClass} max="100" min="0" onChange={(event) => update("platformFeeRate", event.target.value)} required step="0.01" type="number" value={values.platformFeeRate ?? "2.5"} />
          </label>
          <label className={labelClass}>
            Listing sale fee (RWF)
            <input className={inputClass} min="0" onChange={(event) => update("listingSaleFee", event.target.value)} required step="1" type="number" value={values.listingSaleFee ?? "500"} />
          </label>
          <label className={labelClass}>
            Listing rental fee (RWF)
            <input className={inputClass} min="0" onChange={(event) => update("listingRentalFee", event.target.value)} required step="1" type="number" value={values.listingRentalFee ?? "300"} />
          </label>
          <label className={labelClass}>
            Agent commission rate (%)
            <input className={inputClass} max="100" min="0" onChange={(event) => update("agentCommissionRate", event.target.value)} placeholder="0.2" step="0.01" type="number" value={values.agentCommissionRate ?? "0.2"} />
          </label>
          <label className={labelClass}>
            Commission calculation basis
            <select className={`${inputClass} appearance-auto`} onChange={(event) => update("agentCommissionBasis", event.target.value)} value={values.agentCommissionBasis ?? "sale_or_full_rent_contract"}>
              <option value="">Not configured</option>
              <option value="sale_or_full_rent_contract">Sale price or full rental contract amount</option>
              <option value="amount_received">Amount actually received</option>
            </select>
          </label>
        </div>
      ) : section === "payment" ? (
        <div className="mt-5 space-y-4">
          <fieldset>
            <legend className={labelClass}>Accepted manual payment methods</legend>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {[
                ["MANUAL_CASH", "Cash"],
                ["BANK_TRANSFER", "Bank transfer"],
                ["MOBILE_MONEY", "Mobile money"],
                ["OTHER", "Other"],
              ].map(([value, label]) => {
                const selected = (values.enabled_payment_methods ?? "MANUAL_CASH,BANK_TRANSFER,MOBILE_MONEY,OTHER")
                  .split(",")
                  .map((item) => item.trim())
                  .includes(value);
                return (
                  <label className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2.5 text-sm text-slate-700" key={value}>
                    <input
                      checked={selected}
                      className="size-4 accent-[#073b70]"
                      onChange={(event) => {
                        const methods = new Set(
                          (values.enabled_payment_methods ?? "MANUAL_CASH,BANK_TRANSFER,MOBILE_MONEY,OTHER")
                            .split(",")
                            .map((item) => item.trim())
                            .filter(Boolean),
                        );
                        if (event.target.checked) methods.add(value);
                        else methods.delete(value);
                        update("enabled_payment_methods", [...methods].join(","));
                      }}
                      type="checkbox"
                    />
                    {label}
                  </label>
                );
              })}
            </div>
          </fieldset>
          <label className={labelClass}>
            Receiving instructions
            <textarea className={`${inputClass} h-28 py-3`} maxLength={1500} onChange={(event) => update("payment_receiving_instructions", event.target.value)} placeholder="Provide non-secret instructions for manually verified payments." value={values.payment_receiving_instructions ?? ""} />
          </label>
          <fieldset className="rounded-xl border border-slate-200 p-4">
            <legend className="px-1 text-sm font-semibold text-slate-700">
              Receiving accounts
            </legend>
            <p className="mb-3 text-xs leading-5 text-slate-500">
              Admin-only payment destinations. Account details are encrypted
              at rest and are never sent to customers from this screen.
            </p>
            {paymentAccounts.map((account, index) => (
              <div
                className="mb-3 grid gap-3 rounded-lg bg-slate-50 p-3 sm:grid-cols-[1fr_1fr_1.2fr_auto]"
                key={`${index}-${account.label}`}
              >
                {([
                  ["label", "Account label"],
                  ["provider", "Bank / provider"],
                  ["account", "Account number / destination"],
                ] as const).map(([field, label]) => (
                  <label className="text-xs font-semibold text-slate-600" key={field}>
                    {label}
                    <input
                      className={inputClass}
                      disabled={!paymentAccountEncryptionReady}
                      maxLength={field === "account" ? 80 : 100}
                      onChange={(event) =>
                        setPaymentAccounts((current) =>
                          current.map((item, itemIndex) =>
                            itemIndex === index
                              ? { ...item, [field]: event.target.value }
                              : item,
                          ),
                        )
                      }
                      value={account[field]}
                    />
                  </label>
                ))}
                <button
                  className="self-end rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-700 disabled:opacity-50"
                  disabled={!paymentAccountEncryptionReady}
                  onClick={() =>
                    setPaymentAccounts((current) =>
                      current.filter((_, itemIndex) => itemIndex !== index),
                    )
                  }
                  type="button"
                >
                  Remove
                </button>
              </div>
            ))}
            <button
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 disabled:opacity-50"
              disabled={!paymentAccountEncryptionReady || paymentAccounts.length >= 5}
              onClick={() =>
                setPaymentAccounts((current) => [
                  ...current,
                  { label: "", provider: "", account: "" },
                ])
              }
              type="button"
            >
              Add receiving account
            </button>
            {paymentAccountsWarning ? (
              <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-900">
                {paymentAccountsWarning}
              </p>
            ) : null}
          </fieldset>
          <p className="text-xs leading-5 text-slate-500">
            Manual admin verification remains the only payment mode. Do not
            enter passwords, PINs, gateway credentials, or other credentials
            in account details.
          </p>
        </div>
      ) : section === "security" ? (
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <label className={labelClass}>
            Minimum new admin password length
            <input className={inputClass} max="128" min="12" onChange={(event) => update("admin_password_min_length", event.target.value)} required type="number" value={values.admin_password_min_length ?? "12"} />
          </label>
          {[
            ["admin_password_require_uppercase", "Require an uppercase letter"],
            ["admin_password_require_number", "Require a number"],
          ].map(([key, label]) => (
            <label className="flex items-center gap-3 rounded-lg border border-slate-200 px-3 py-3 text-sm font-semibold text-slate-700" key={key}>
              <input checked={values[key] === "true"} className="size-4 accent-[#073b70]" onChange={(event) => update(key, event.target.checked ? "true" : "false")} type="checkbox" />
              {label}
            </label>
          ))}
          <p className="text-xs leading-5 text-slate-500 sm:col-span-2">
            These rules are enforced when Super Admin creates an administrator
            account. Existing passwords are not changed automatically.
          </p>
        </div>
      ) : section === "retention" ? (
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <label className={labelClass}>
            Retention period (days)
            <input className={inputClass} max="3650" min="30" onChange={(event) => update("data_retention_days", event.target.value)} required type="number" value={values.data_retention_days ?? "365"} />
          </label>
          <label className={labelClass}>
            Retention action
            <select className={`${inputClass} appearance-auto`} onChange={(event) => update("data_retention_policy", event.target.value)} value={values.data_retention_policy ?? "manual_review"}>
              <option value="manual_review">Manual review before removal</option>
              <option value="archive_only">Archive only</option>
            </select>
          </label>
          <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-900 sm:col-span-2">
            This stores the retention policy only; it does not automatically
            delete records. Payment history and audit evidence must not be
            deleted without legal authorization.
          </p>
        </div>
      ) : section === "datetime" ? (
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <label className={labelClass}>
            Date format
            <select className={`${inputClass} appearance-auto`} onChange={(event) => update("date_format", event.target.value)} value={values.date_format ?? "DD/MM/YYYY"}>
              <option>DD/MM/YYYY</option>
              <option>MM/DD/YYYY</option>
              <option>YYYY-MM-DD</option>
            </select>
          </label>
          <label className={labelClass}>
            Timezone
            <select className={`${inputClass} appearance-auto`} onChange={(event) => update("timezone", event.target.value)} value={values.timezone ?? "Africa/Kigali"}>
              <option value="Africa/Kigali">Africa/Kigali</option>
              <option value="UTC">UTC</option>
              <option value="Africa/Nairobi">Africa/Nairobi</option>
              <option value="Africa/Kampala">Africa/Kampala</option>
            </select>
          </label>
          <p className="text-xs leading-5 text-slate-500 sm:col-span-2">
            Controls the date and clock shown in the admin shell. All timestamps
            remain stored in UTC.
          </p>
        </div>
      ) : section === "location" ? (
        <div className="mt-5">
          <div className="grid gap-4 sm:grid-cols-2">
            {[
              ["supported_countries", "Countries", "Rwanda"],
              ["supported_provinces", "Provinces", ""],
              ["supported_districts", "Districts", ""],
              ["supported_sectors", "Sectors", ""],
              ["supported_cells", "Cells", ""],
              ["supported_villages", "Villages", ""],
            ].map(([key, label, fallback]) => (
              <label className={labelClass} key={key}>
                {label} (comma separated)
                <textarea
                  className={`${inputClass} h-24 py-3`}
                  maxLength={1500}
                  onChange={(event) => update(key, event.target.value)}
                  value={values[key] ?? fallback}
                />
              </label>
            ))}
            <label className={labelClass}>
              Location hierarchy
              <select className={`${inputClass} appearance-auto`} onChange={(event) => update("location_hierarchy", event.target.value)} value={values.location_hierarchy ?? "country-province-district"}>
                <option value="country-province-district">Country / Province / District</option>
              </select>
            </label>
          </div>
          <p className="mt-4 text-xs leading-5 text-slate-500">
            These values appear as suggestions during account registration;
            users may still enter another location. Existing records are not
            changed when the lists are edited.
          </p>
        </div>
      ) : section === "notifications" ? (
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <label className="flex items-center gap-3 rounded-lg border border-slate-200 px-3 py-3 text-sm font-semibold text-slate-700">
            <input checked={values.system_notifications_enabled === "true"} className="size-4 accent-[#073b70]" onChange={(event) => update("system_notifications_enabled", event.target.checked ? "true" : "false")} type="checkbox" />
            Email internal alerts for new support inquiries
          </label>
          <label className="flex items-center gap-3 rounded-lg border border-slate-200 px-3 py-3 text-sm font-semibold text-slate-700">
            <input checked={values.email_notifications_enabled === "true"} className="size-4 accent-[#073b70]" onChange={(event) => update("email_notifications_enabled", event.target.checked ? "true" : "false")} type="checkbox" />
            Email support replies to the sender
          </label>
          <label className={labelClass}>
            Internal alert recipient
            <input className={inputClass} onChange={(event) => update("notification_recipient", event.target.value)} type="email" value={values.notification_recipient ?? ""} />
          </label>
          <p className="text-xs leading-5 text-slate-500 sm:col-span-2">
            Support reply email follows the second option. Internal new-inquiry
            alerts use the first option and the recipient above; both require
            RESEND_API_KEY and RESEND_FROM_EMAIL. Security and audit events
            remain recorded regardless of these notification preferences.
          </p>
        </div>
      ) : section === "branding" ? (
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <label className={labelClass}>
            Logo path in public assets
            <input className={inputClass} onChange={(event) => update("brand_logo_url", event.target.value)} placeholder="/brand/logo.png" value={values.brand_logo_url ?? ""} />
          </label>
          <label className={labelClass}>
            Favicon path in public assets
            <input className={inputClass} onChange={(event) => update("brand_favicon_url", event.target.value)} placeholder="/favicon.ico" value={values.brand_favicon_url ?? ""} />
          </label>
          <label className={labelClass}>
            Primary color
            <input className={inputClass} onChange={(event) => update("brand_primary_color", event.target.value)} type="color" value={values.brand_primary_color ?? "#073b70"} />
          </label>
          <label className={labelClass}>
            Accent color
            <input className={inputClass} onChange={(event) => update("brand_accent_color", event.target.value)} type="color" value={values.brand_accent_color ?? "#80a900"} />
          </label>
          <p className="text-xs leading-5 text-slate-500 sm:col-span-2">
            Put image assets in the app&apos;s public directory and enter their
            site path (for example, /brand/logo.png).
          </p>
        </div>
      ) : section === "contact" ? (
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <label className={labelClass}>
            Contact phone
            <input className={inputClass} onChange={(event) => update("contact_phone", event.target.value)} type="tel" value={values.contact_phone ?? ""} />
          </label>
          <label className={labelClass}>
            Contact email
            <input className={inputClass} onChange={(event) => update("contact_email", event.target.value)} type="email" value={values.contact_email ?? ""} />
          </label>
          <label className={`${labelClass} sm:col-span-2`}>
            Contact address
            <textarea className={`${inputClass} h-24 py-3`} maxLength={500} onChange={(event) => update("contact_address", event.target.value)} value={values.contact_address ?? ""} />
          </label>
        </div>
      ) : section === "support-options" ? (
        <div className="mt-5 space-y-4">
          <p className="text-sm leading-6 text-slate-600">
            Add a help topic, choose who can see it, and enter the helper&apos;s public ID. Their name and role are verified from the account; support chats stay inside the system.
          </p>
          <article className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-bold text-slate-900">System Support</p>
                <p className="mt-1 text-xs text-slate-600">
                  ID NPS0000 · Always visible to every role · Routes to the Super Admin
                </p>
              </div>
              <span className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-emerald-800">
                Default
              </span>
            </div>
          </article>

          <article className="rounded-xl border border-slate-200 p-4">
            <h4 className="text-sm font-bold text-slate-900">Add support topic</h4>
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              <label className={labelClass}>
                Help topic
                <input
                  className={inputClass}
                  maxLength={80}
                  minLength={2}
                  onChange={(event) => setSupportTopic(event.currentTarget.value)}
                  placeholder="For example, Payments"
                  value={supportTopic}
                />
              </label>
              <div>
                <label className={labelClass} htmlFor="support-helper-public-id">
                  Helper public ID
                </label>
                <div className="mt-1.5 flex gap-2">
                  <input
                    autoComplete="off"
                    className="h-11 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal text-slate-700 outline-none focus:border-[#1768ac] focus:ring-4 focus:ring-blue-100"
                    disabled={helperLookupLoading}
                    id="support-helper-public-id"
                    maxLength={20}
                    onBlur={() => void lookupSupportHelper()}
                    onChange={(event) => {
                      setHelperPublicId(event.currentTarget.value.toUpperCase());
                      setHelperPreview(null);
                      setHelperLookupMessage("");
                    }}
                    placeholder="NPS00001 or SEP000000001"
                    value={helperPublicId}
                  />
                  <button
                    className="shrink-0 rounded-lg border border-slate-300 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                    disabled={helperLookupLoading || !helperPublicId.trim()}
                    onClick={() => void lookupSupportHelper()}
                    onMouseDown={(event) => event.preventDefault()}
                    type="button"
                  >
                    {helperLookupLoading ? "Checking…" : "Find"}
                  </button>
                </div>
                {helperLookupMessage ? (
                  <p
                    aria-live="polite"
                    className={`mt-2 text-xs ${helperPreview ? "text-emerald-700" : "text-slate-600"}`}
                    role="status"
                  >
                    {helperLookupMessage}
                  </p>
                ) : null}
              </div>
              <fieldset className="sm:col-span-2">
                <legend className={labelClass}>Visible to roles</legend>
                <div className="mt-2 flex flex-wrap gap-3">
                  {([
                    ["CUSTOMER", "Customer"],
                    ["SELLER", "Seller"],
                    ["AGENT", "Agent"],
                    ["ADMIN", "Super Admin"],
                  ] as const).map(([role, label]) => (
                    <label className="flex items-center gap-2 text-sm text-slate-700" key={role}>
                      <input
                        checked={supportRoles.includes(role)}
                        className="size-4 accent-[#073b70]"
                        onChange={(event) => {
                          const checked = event.currentTarget.checked;
                          setSupportRoles((current) =>
                            checked
                              ? [...current, role]
                              : current.filter((item) => item !== role),
                          );
                        }}
                        type="checkbox"
                      />
                      {label}
                    </label>
                  ))}
                </div>
              </fieldset>
            </div>
            {helperPreview ? (
              <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm">
                <p className="font-semibold text-slate-900">{helperPreview.name}</p>
                <p className="mt-1 text-xs text-slate-600">
                  {helperPreview.role} · {helperPreview.publicId}
                  {helperPreview.whatsappPhone
                    ? ` · ${helperPreview.whatsappPhone}`
                    : ""}
                </p>
              </div>
            ) : null}
            <button
              className="mt-4 rounded-lg bg-[#128c7e] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0f766b] disabled:opacity-50"
              disabled={
                isSaving ||
                supportContacts.length >= 20 ||
                !supportTopic.trim() ||
                !helperPreview ||
                supportRoles.length === 0
              }
              onClick={() => void addSupportContact()}
              type="button"
            >
              {isSaving ? "Saving…" : "Add support topic"}
            </button>
          </article>

          <div className="space-y-3">
            <h4 className="text-sm font-bold text-slate-900">Configured support topics</h4>
            {supportContacts
              .filter((contact) => contact.id !== "NPS0000")
              .map((contact) => (
                <article
                  className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 p-4"
                  key={`${contact.helperPublicId}:${contact.label}`}
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-slate-900">{contact.label}</p>
                    <p className="mt-1 text-xs text-slate-600">
                      {contact.helperName} · {contact.helperRole} · {contact.helperPublicId}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {contact.whatsappPhone
                        ? `${contact.whatsappPhone} · `
                        : ""}
                      Visible to {contact.roles.join(", ")}
                    </p>
                  </div>
                  <button
                    className="rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                    disabled={isSaving}
                    onClick={() => void removeSupportContact(contact)}
                    type="button"
                  >
                    Remove
                  </button>
                </article>
              ))}
            {supportContacts.length === 1 ? (
              <p className="rounded-xl border border-dashed border-slate-300 px-4 py-6 text-center text-sm text-slate-500">
                No custom support topics yet.
              </p>
            ) : null}
          </div>
        </div>
      ) : (
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <label className={labelClass}>
            ILS name
            <input className={inputClass} maxLength={80} onChange={(event) => update("ils_name", event.target.value)} required value={values.ils_name ?? "ILS Rwanda House Land"} />
          </label>
          <label className={labelClass}>
            Default country
            <input className={inputClass} maxLength={80} onChange={(event) => update("default_country", event.target.value)} required value={values.default_country ?? "Rwanda"} />
          </label>
          <label className={`${labelClass} sm:col-span-2`}>
            General information
            <textarea className={`${inputClass} h-28 py-3`} maxLength={500} onChange={(event) => update("ils_description", event.target.value)} value={values.ils_description ?? ""} />
          </label>
        </div>
      )}

      {section === "fees" ? (
        <p className="mt-4 text-xs leading-5 text-slate-500">
          Payment mode remains manual admin verification. The existing
          platform fee and commission setting keys are preserved.
        </p>
      ) : null}
      {message ? (
        <p aria-live="polite" className="mt-4 text-sm text-slate-700" role="status">
          {message}
        </p>
      ) : null}
      <div className="mt-5 flex justify-end">
        <button
          className="rounded-lg bg-[#073b70] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0b4d8c] disabled:opacity-60"
          disabled={isSaving}
          type="submit"
        >
          {isSaving ? "Saving…" : "Save settings"}
        </button>
      </div>
    </form>
  );
}

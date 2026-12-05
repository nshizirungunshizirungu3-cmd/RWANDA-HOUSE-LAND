"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import {
  AdminBarChart,
  AdminDonutChart,
  AdminGroupedBarChart,
  type DonutSlice,
} from "./admin-charts";

type Permission = { key: string; description: string };
type Role = {
  id: string;
  name: string;
  description: string | null;
  isSystem: boolean;
  permissionKeys: string[];
};
type StaffAccount = {
  id: string;
  name: string;
  email: string;
  createdAt: string;
  isSuperAdmin: boolean;
  roleIds: string[];
  roleNames: string[];
};
type StaffSession = {
  id: string;
  adminId: string;
  adminName: string;
  adminEmail: string;
  createdAt: string;
  expiresAt: string;
};
type StaffAuditEvent = {
  id: string;
  action: string;
  actorName: string | null;
  resourceType: string;
  createdAt: string;
};
type OverviewCharts = {
  accountTypes: DonutSlice[];
  sessionStatuses: DonutSlice[];
  roleAssignments: { label: string; value: number; color: string }[];
  permissionCounts: { label: string; value: number; color: string }[];
  activityTypes: DonutSlice[];
  monthlyItems: { label: string; values: number[] }[];
  monthlySeries: { label: string; color: string }[];
};

const inputClass =
  "mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-700";
const buttonClass =
  "rounded-lg bg-[#073b70] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0b4d8c] disabled:cursor-not-allowed disabled:opacity-60";

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-RW", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Africa/Kigali",
  }).format(new Date(value));
}

function StaffDirectory({ staff }: { staff: StaffAccount[] }) {
  return staff.length ? (
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
      <table className="w-full min-w-[760px] text-left">
        <thead className="bg-[#f3f7fc] text-xs font-bold uppercase tracking-[0.08em] text-slate-500">
          <tr>
            <th className="px-4 py-3">Admin</th>
            <th className="px-4 py-3">Roles</th>
            <th className="px-4 py-3">Account type</th>
            <th className="px-4 py-3">Created</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {staff.map((account) => (
            <tr className="hover:bg-blue-50/40" key={account.id}>
              <td className="px-4 py-3">
                <span className="block text-sm font-semibold text-slate-800">
                  {account.name}
                </span>
                <span className="text-xs text-slate-500">{account.email}</span>
              </td>
              <td className="px-4 py-3 text-sm text-slate-600">
                {account.roleNames.join(", ") || "No role assigned"}
              </td>
              <td className="px-4 py-3 text-sm text-slate-600">
                {account.isSuperAdmin ? "Super Admin" : "Staff"}
              </td>
              <td className="whitespace-nowrap px-4 py-3 text-sm text-slate-500">
                {formatDate(account.createdAt)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : (
    <p className="rounded-xl border border-dashed border-slate-300 bg-white px-5 py-10 text-center text-sm text-slate-500">
      No admin accounts match this view.
    </p>
  );
}

export default function StaffAccessManager({
  section,
  currentAdminId,
  isSuperAdmin,
  permissions,
  roles,
  staff,
  sessions,
  recentEvents,
  overviewCharts,
}: {
  section: string;
  currentAdminId: string;
  isSuperAdmin: boolean;
  permissions: Permission[];
  roles: Role[];
  staff: StaffAccount[];
  sessions: StaffSession[];
  recentEvents: StaffAuditEvent[];
  overviewCharts: OverviewCharts;
}) {
  const router = useRouter();
  const customRoles = roles.filter((role) => !role.isSystem);
  const assignableStaff = staff.filter((account) => !account.isSuperAdmin);
  const [selectedRole, setSelectedRole] = useState(customRoles[0]?.id ?? "");
  const [selectedStaff, setSelectedStaff] = useState(assignableStaff[0]?.id ?? "");
  const [rolePermissions, setRolePermissions] = useState<string[]>(
    customRoles[0]?.permissionKeys ?? [],
  );
  const [assignedRoles, setAssignedRoles] = useState<string[]>(
    assignableStaff[0]?.roleIds ?? [],
  );
  const [newAdminRoles, setNewAdminRoles] = useState<string[]>([]);
  const [notice, setNotice] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const activeRole =
    customRoles.find((role) => role.id === selectedRole) ?? customRoles[0];
  const activeRoleId = activeRole?.id ?? "";
  const activeRolePermissions =
    activeRole?.id === selectedRole
      ? rolePermissions
      : activeRole?.permissionKeys ?? [];
  const activeStaff =
    assignableStaff.find((account) => account.id === selectedStaff) ??
    assignableStaff[0];
  const activeStaffId = activeStaff?.id ?? "";
  const activeStaffRoles =
    activeStaff?.id === selectedStaff
      ? assignedRoles
      : activeStaff?.roleIds ?? [];

  async function send(payload: Record<string, unknown>) {
    setNotice("");
    setIsSaving(true);
    try {
      const response = await fetch("/api/admin/staff/access", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result: { error?: string } = await response.json();
      if (!response.ok) {
        setNotice(result.error ?? "Unable to update staff access.");
        return;
      }
      setNotice("Staff management changes saved.");
      router.refresh();
    } catch {
      setNotice("Connection error. The staff management change was not saved.");
    } finally {
      setIsSaving(false);
    }
  }

  function submit(
    event: FormEvent<HTMLFormElement>,
    payload: Record<string, unknown>,
  ) {
    event.preventDefault();
    void send(payload);
  }

  function selectRole(id: string) {
    setSelectedRole(id);
    setRolePermissions(customRoles.find((role) => role.id === id)?.permissionKeys ?? []);
  }

  function selectStaff(id: string) {
    setSelectedStaff(id);
    setAssignedRoles(staff.find((account) => account.id === id)?.roleIds ?? []);
  }

  const roleEditor = (
    <form
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
      onSubmit={(event) =>
        submit(event, {
          action: "update_role",
          roleId: activeRoleId,
          permissionKeys: activeRolePermissions.filter(
            (key) => key !== "settings.manage",
          ),
        })
      }
    >
      <div>
        <h3 className="text-base font-bold text-slate-900">Role permissions</h3>
        <p className="mt-1 text-xs text-slate-500">
          System settings are reserved for Super Admins and cannot be assigned to staff roles.
        </p>
      </div>
      {customRoles.length ? (
        <>
          <label className="mt-4 block max-w-lg text-sm font-semibold text-slate-700">
            Custom role
            <select
              className={inputClass}
              onChange={(event) => selectRole(event.target.value)}
              value={activeRoleId}
            >
              {customRoles.map((role) => (
                <option key={role.id} value={role.id}>
                  {role.name}
                </option>
              ))}
            </select>
          </label>
          <div className="mt-4 max-h-80 space-y-3 overflow-y-auto rounded-xl border border-slate-100 p-3">
            {permissions.map((permission) => {
              const systemOnly = permission.key === "settings.manage";
              return (
                <label
                  className="flex items-start gap-3 text-sm text-slate-700"
                  key={permission.key}
                >
                  <input
                    checked={activeRolePermissions.includes(permission.key)}
                    className="mt-0.5 size-4 accent-[#1768ac]"
                    disabled={systemOnly || !isSuperAdmin}
                    onChange={(event) => {
                      setSelectedRole(activeRoleId);
                      setRolePermissions((current) => {
                        const existing =
                          activeRole?.id === selectedRole
                            ? current
                            : activeRole?.permissionKeys ?? [];
                        return event.target.checked
                          ? [...existing, permission.key]
                          : existing.filter((key) => key !== permission.key);
                      });
                    }}
                    type="checkbox"
                  />
                  <span>
                    <span className="block font-semibold">
                      {permission.key}
                      {systemOnly ? " · Super Admin only" : ""}
                    </span>
                    <span className="text-xs text-slate-500">
                      {permission.description}
                    </span>
                  </span>
                </label>
              );
            })}
          </div>
          {isSuperAdmin ? (
            <button
              className={`${buttonClass} mt-4`}
              disabled={isSaving}
              type="submit"
            >
              Save permissions
            </button>
          ) : (
            <p className="mt-4 text-sm text-slate-500">
              Only a Super Admin can change role permissions.
            </p>
          )}
        </>
      ) : (
        <p className="mt-3 text-sm text-slate-500">
          Create a custom role before configuring its permissions.
        </p>
      )}
    </form>
  );

  return (
    <div className="mt-6 space-y-5">
      {section === "overview" ? (
        <>
          <div className="grid gap-5 xl:grid-cols-2">
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_2px_8px_rgba(15,48,81,0.04)] sm:p-6">
              <div className="mb-6">
                <h3 className="text-base font-bold text-slate-900">
                  Admin account types
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  Super Admin and staff accounts across the system
                </p>
              </div>
              <AdminDonutChart
                centerLabel="admin accounts"
                slices={overviewCharts.accountTypes}
              />
            </section>
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_2px_8px_rgba(15,48,81,0.04)] sm:p-6">
              <div className="mb-6">
                <h3 className="text-base font-bold text-slate-900">
                  Login session status
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  Active and expired administrator sessions
                </p>
              </div>
              <AdminDonutChart
                centerLabel="sessions"
                slices={overviewCharts.sessionStatuses}
              />
            </section>
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_2px_8px_rgba(15,48,81,0.04)] sm:p-6">
              <div className="mb-5">
                <h3 className="text-base font-bold text-slate-900">
                  Staff assigned by role
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  Number of admin accounts assigned to each role
                </p>
              </div>
              <AdminBarChart items={overviewCharts.roleAssignments} />
            </section>
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_2px_8px_rgba(15,48,81,0.04)] sm:p-6">
              <div className="mb-5">
                <h3 className="text-base font-bold text-slate-900">
                  Permissions by role
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  Number of effective permissions configured for each role
                </p>
              </div>
              <AdminBarChart items={overviewCharts.permissionCounts} />
            </section>
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_2px_8px_rgba(15,48,81,0.04)] sm:p-6">
              <div className="mb-6">
                <h3 className="text-base font-bold text-slate-900">
                  Staff activity breakdown
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  Admin, role, access, and session changes in the last six months
                </p>
              </div>
              <AdminDonutChart
                centerLabel="changes"
                slices={overviewCharts.activityTypes}
              />
            </section>
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_2px_8px_rgba(15,48,81,0.04)] sm:col-span-2 sm:p-6">
              <div className="mb-5">
                <h3 className="text-base font-bold text-slate-900">
                  Monthly staff activity
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  Admin accounts created, role/access changes, and session revocations over the last six months
                </p>
              </div>
              <AdminGroupedBarChart
                items={overviewCharts.monthlyItems}
                series={overviewCharts.monthlySeries}
              />
            </section>
          </div>
          <div className="grid gap-5 xl:grid-cols-2">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <h3 className="text-base font-bold text-slate-900">
              Staff management
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              Review administrator accounts, assign least-privilege roles, and monitor active sessions.
            </p>
            <div className="mt-5 grid gap-2 sm:grid-cols-2">
              {[
                ["All Admins", "/admin/staff?section=admins"],
                ["Add Admin", "/admin/staff?section=add-admin"],
                ["Admin Roles", "/admin/staff?section=roles"],
                ["Staff Accounts", "/admin/staff?section=staff-accounts"],
                ["Permissions", "/admin/staff?section=permissions"],
                ["Access Control", "/admin/staff?section=access-control"],
                ["Login Sessions", "/admin/staff?section=sessions"],
              ].map(([label, href]) => (
                <Link
                  className="rounded-lg border border-slate-200 px-3 py-2.5 text-sm font-semibold text-[#1768ac] hover:bg-blue-50"
                  href={href}
                  key={href}
                >
                  {label}
                </Link>
              ))}
            </div>
          </section>
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <h3 className="text-base font-bold text-slate-900">
              Recent staff activity
            </h3>
            {recentEvents.length ? (
              <ul className="mt-4 divide-y divide-slate-100">
                {recentEvents.map((event) => (
                  <li
                    className="flex flex-wrap items-start justify-between gap-2 py-3 first:pt-0 last:pb-0"
                    key={event.id}
                  >
                    <span>
                      <span className="block text-sm font-semibold text-slate-800">
                        {event.action.replaceAll("_", " ")}
                      </span>
                      <span className="text-xs text-slate-500">
                        {event.actorName ?? "System"} · {event.resourceType}
                      </span>
                    </span>
                    <time className="text-xs text-slate-500">
                      {formatDate(event.createdAt)}
                    </time>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-sm text-slate-500">
                No staff management activity has been recorded yet.
              </p>
            )}
          </section>
          </div>
        </>
      ) : null}

      {section === "admins" ? (
        <section>
          <div className="mb-3">
            <h3 className="text-base font-bold text-slate-900">All Admins</h3>
            <p className="mt-1 text-sm text-slate-500">
              Administrator accounts and their currently assigned roles.
            </p>
          </div>
          <StaffDirectory staff={staff} />
        </section>
      ) : null}

      {section === "add-admin" ? (
        isSuperAdmin ? (
          <form
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
          onSubmit={(event) => {
            const form = new FormData(event.currentTarget);
            const password = String(form.get("password") ?? "");
            if (password !== String(form.get("confirmPassword") ?? "")) {
              event.preventDefault();
              setNotice("The passwords do not match.");
              return;
            }
            submit(event, {
              action: "create_admin",
              name: form.get("name"),
              email: form.get("email"),
              phone: form.get("phone"),
              password,
              roleIds: newAdminRoles,
            });
          }}
        >
          <div className="max-w-3xl">
            <h3 className="text-base font-bold text-slate-900">
              Create an admin account
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              Set an initial password and assign at least one custom role. Share the password securely with the new staff member.
            </p>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <label className="text-sm font-semibold text-slate-700">
                Full name
                <input
                  autoComplete="name"
                  className={inputClass}
                  maxLength={80}
                  minLength={2}
                  name="name"
                  required
                />
              </label>
              <label className="text-sm font-semibold text-slate-700">
                Email address
                <input
                  autoComplete="email"
                  className={inputClass}
                  maxLength={254}
                  name="email"
                  required
                  type="email"
                />
              </label>
              <label className="text-sm font-semibold text-slate-700">
                Phone (optional)
                <input
                  autoComplete="tel"
                  className={inputClass}
                  maxLength={24}
                  name="phone"
                  type="tel"
                />
              </label>
              <label className="text-sm font-semibold text-slate-700">
                Initial password
                <input
                  autoComplete="new-password"
                  className={inputClass}
                  maxLength={128}
                  minLength={12}
                  name="password"
                  required
                  type="password"
                />
              </label>
              <label className="text-sm font-semibold text-slate-700">
                Confirm password
                <input
                  autoComplete="new-password"
                  className={inputClass}
                  maxLength={128}
                  minLength={12}
                  name="confirmPassword"
                  required
                  type="password"
                />
              </label>
            </div>
            <fieldset className="mt-5">
              <legend className="text-sm font-semibold text-slate-700">
                Assign staff roles
              </legend>
              {isSuperAdmin && customRoles.length ? (
                <div className="mt-3 flex flex-wrap gap-3">
                  {customRoles.map((role) => (
                    <label
                      className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700"
                      key={role.id}
                    >
                      <input
                        checked={newAdminRoles.includes(role.id)}
                        className="size-4 accent-[#1768ac]"
                        onChange={(event) =>
                          setNewAdminRoles((current) =>
                            event.target.checked
                              ? [...current, role.id]
                              : current.filter((id) => id !== role.id),
                          )
                        }
                        type="checkbox"
                      />
                      {role.name}
                    </label>
                  ))}
                </div>
              ) : (
                <p className="mt-2 text-sm text-slate-500">
                  {isSuperAdmin
                    ? "Create a custom role before adding staff accounts."
                    : "Only a Super Admin can create admin accounts."}
                </p>
              )}
            </fieldset>
            {isSuperAdmin && customRoles.length && newAdminRoles.length === 0 ? (
              <p className="mt-2 text-xs text-amber-700">
                Select at least one role before creating the account.
              </p>
            ) : null}
            {isSuperAdmin && customRoles.length ? (
              <button
                className={`${buttonClass} mt-5`}
                disabled={isSaving || newAdminRoles.length === 0}
                type="submit"
              >
                Create admin account
              </button>
            ) : null}
          </div>
          </form>
        ) : (
          <p className="rounded-xl border border-slate-200 bg-white px-5 py-4 text-sm text-slate-600">
            Only a Super Admin can create admin accounts.
          </p>
        )
      ) : null}

      {section === "roles" ? (
        <div className="grid gap-5 xl:grid-cols-2">
          {isSuperAdmin ? (
            <form
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
              onSubmit={(event) => {
                const form = new FormData(event.currentTarget);
                submit(event, {
                  action: "create_role",
                  name: form.get("name"),
                  description: form.get("description"),
                });
              }}
            >
              <h3 className="text-base font-bold text-slate-900">
                Create staff role
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                Use a unique role identifier such as LISTING_REVIEWER.
              </p>
              <label className="mt-4 block text-sm font-semibold text-slate-700">
                Role name
                <input
                  className={inputClass}
                  maxLength={40}
                  minLength={3}
                  name="name"
                  pattern="[A-Za-z][A-Za-z0-9_]{2,39}"
                  required
                />
              </label>
              <label className="mt-3 block text-sm font-semibold text-slate-700">
                Description
                <input
                  className={inputClass}
                  maxLength={200}
                  name="description"
                />
              </label>
              <button
                className={`${buttonClass} mt-4`}
                disabled={isSaving}
                type="submit"
              >
                Create role
              </button>
            </form>
          ) : (
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <h3 className="text-base font-bold text-slate-900">
                Admin roles
              </h3>
              <p className="mt-2 text-sm text-slate-500">
                Only a Super Admin can create or change roles.
              </p>
            </section>
          )}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <h3 className="text-base font-bold text-slate-900">Role catalog</h3>
            <ul className="mt-4 divide-y divide-slate-100">
              {roles.map((role) => (
                <li className="py-3 first:pt-0 last:pb-0" key={role.id}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-slate-800">
                      {role.name}
                    </span>
                    <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
                      {role.isSystem ? "System role" : "Custom role"}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    {role.description || "No description"} ·{" "}
                    {role.permissionKeys.length} permissions
                  </p>
                </li>
              ))}
            </ul>
          </section>
        </div>
      ) : null}

      {section === "staff-accounts" ? (
        <div className="space-y-5">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <h3 className="text-base font-bold text-slate-900">
              Assign roles to staff
            </h3>
            {isSuperAdmin && assignableStaff.length ? (
              <form
                className="mt-4"
                onSubmit={(event) =>
                  submit(event, {
                    action: "assign_roles",
                      adminId: activeStaffId,
                      roleIds: activeStaffRoles,
                  })
                }
              >
                <label className="block max-w-lg text-sm font-semibold text-slate-700">
                  Staff account
                  <select
                    className={inputClass}
                    onChange={(event) => selectStaff(event.target.value)}
                    value={activeStaffId}
                  >
                    {assignableStaff.map((account) => (
                      <option key={account.id} value={account.id}>
                        {account.name} · {account.email}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="mt-4 flex flex-wrap gap-3">
                  {customRoles.map((role) => (
                    <label
                      className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700"
                      key={role.id}
                    >
                      <input
                        checked={activeStaffRoles.includes(role.id)}
                        className="size-4 accent-[#1768ac]"
                        onChange={(event) => {
                          setSelectedStaff(activeStaffId);
                          setAssignedRoles((current) => {
                            const existing =
                              activeStaff?.id === selectedStaff
                                ? current
                                : activeStaff?.roleIds ?? [];
                            return event.target.checked
                              ? [...existing, role.id]
                              : existing.filter((id) => id !== role.id);
                          });
                        }}
                        type="checkbox"
                      />
                      {role.name}
                    </label>
                  ))}
                </div>
                <button
                  className={`${buttonClass} mt-4`}
                  disabled={isSaving}
                  type="submit"
                >
                  Save role assignments
                </button>
              </form>
            ) : (
              <p className="mt-2 text-sm text-slate-500">
                {isSuperAdmin
                  ? "No custom staff accounts are available for assignment."
                  : "Only a Super Admin can assign staff roles."}
              </p>
            )}
          </section>
          <StaffDirectory staff={staff} />
        </div>
      ) : null}

      {section === "permissions" ? (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <h3 className="text-base font-bold text-slate-900">
            Permission catalog
          </h3>
          <p className="mt-1 text-sm text-slate-500">
            Available access permissions. System settings remain exclusive to Super Admins.
          </p>
          <div className="mt-5 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {permissions.map((permission) => (
              <article
                className="rounded-xl border border-slate-200 p-4"
                key={permission.key}
              >
                <h4 className="text-sm font-bold text-slate-800">
                  {permission.key}
                </h4>
                <p className="mt-1 text-xs leading-5 text-slate-500">
                  {permission.description}
                </p>
                {permission.key === "settings.manage" ? (
                  <span className="mt-3 inline-flex rounded-full bg-violet-50 px-2.5 py-1 text-xs font-semibold text-violet-700">
                    Super Admin only
                  </span>
                ) : null}
              </article>
            ))}
          </div>
        </section>
      ) : null}

      {section === "access-control" ? (
        <div className="space-y-5">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <h3 className="text-base font-bold text-slate-900">
              Role access matrix
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              A check mark shows a permission granted by that role. System settings are not assignable to staff.
            </p>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[760px] text-left">
                <thead className="bg-[#f3f7fc] text-xs font-bold uppercase tracking-[0.08em] text-slate-500">
                  <tr>
                    <th className="px-3 py-3">Role</th>
                    {permissions.map((permission) => (
                      <th
                        className="max-w-32 px-3 py-3"
                        key={permission.key}
                        title={permission.description}
                      >
                        {permission.key}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {roles.map((role) => (
                    <tr key={role.id}>
                      <th className="whitespace-nowrap px-3 py-3 text-sm font-semibold text-slate-800">
                        {role.name}
                      </th>
                      {permissions.map((permission) => (
                        <td
                          className="px-3 py-3 text-center text-sm"
                          key={permission.key}
                        >
                          {role.permissionKeys.includes(permission.key) &&
                          (permission.key !== "settings.manage" ||
                            role.name === "SUPER_ADMIN") ? (
                            <span
                              aria-label={`${permission.key} granted`}
                              className="font-bold text-emerald-700"
                            >
                              Yes
                            </span>
                          ) : (
                            <span className="text-slate-300">—</span>
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          {roleEditor}
        </div>
      ) : null}

      {section === "sessions" ? (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <h3 className="text-base font-bold text-slate-900">Login sessions</h3>
          <p className="mt-1 text-sm text-slate-500">
            Revoke an active session to immediately require that staff member to sign in again.
          </p>
          {sessions.length ? (
            <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full min-w-[820px] text-left">
                <thead className="bg-[#f3f7fc] text-xs font-bold uppercase tracking-[0.08em] text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Admin</th>
                    <th className="px-4 py-3">Signed in</th>
                    <th className="px-4 py-3">Expires</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {sessions.map((session) => {
                    const active = new Date(session.expiresAt) > new Date();
                    const ownSession = session.adminId === currentAdminId;
                    return (
                      <tr key={session.id}>
                        <td className="px-4 py-3">
                          <span className="block text-sm font-semibold text-slate-800">
                            {session.adminName}
                          </span>
                          <span className="text-xs text-slate-500">
                            {session.adminEmail}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-sm text-slate-600">
                          {formatDate(session.createdAt)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-sm text-slate-600">
                          {formatDate(session.expiresAt)}
                        </td>
                        <td className="px-4 py-3 text-sm">
                          <span
                            className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                              active
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-slate-100 text-slate-500"
                            }`}
                          >
                            {active ? "Active" : "Expired"}
                          </span>
                          {ownSession ? (
                            <span className="ml-2 text-xs text-slate-500">
                              Your account
                            </span>
                          ) : null}
                        </td>
                        <td className="px-4 py-3">
                          {active && !ownSession ? (
                            <button
                              className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60"
                              disabled={isSaving}
                              onClick={() => {
                                if (
                                  window.confirm(
                                    `Revoke the login session for ${session.adminName}?`,
                                  )
                                ) {
                                  void send({
                                    action: "revoke_session",
                                    sessionId: session.id,
                                  });
                                }
                              }}
                              type="button"
                            >
                              Revoke
                            </button>
                          ) : (
                            <span className="text-xs text-slate-400">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="mt-4 rounded-xl border border-dashed border-slate-300 px-5 py-10 text-center text-sm text-slate-500">
              No admin login sessions have been recorded.
            </p>
          )}
        </section>
      ) : null}

      {notice ? (
        <p
          aria-live="polite"
          className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700"
          role="status"
        >
          {notice}
        </p>
      ) : null}
    </div>
  );
}

import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getAdminSession } from "@/lib/admin-auth";
import { getPublicAccountSession } from "@/lib/account-auth";
import { getPrisma } from "@/lib/prisma";
import RegisterForm from "./register-form";

async function RegisterPageContent() {
  const [admin, account] = await Promise.all([
    getAdminSession(),
    getPublicAccountSession(),
  ]);
  if (admin) {
    redirect("/admin");
  }
  if (account) {
    redirect("/account");
  }
  const locationSettings = await getPrisma().systemSetting.findMany({
    where: {
      key: {
        in: [
          "default_country",
          "supported_countries",
          "supported_provinces",
          "supported_districts",
          "supported_sectors",
          "supported_cells",
          "supported_villages",
        ],
      },
    },
    select: { key: true, value: true },
  });
  const settingValues = new Map(
    locationSettings.map(({ key, value }) => [key, value]),
  );
  const splitValues = (key: string) =>
    (settingValues.get(key) ?? "")
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);

  return (
    <main className="min-h-screen bg-[#f1f5f9]">
      <header className="border-b border-white/10 bg-[#092f57] text-white">
        <div className="mx-auto flex min-h-[76px] max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <Image
              src="/ils-rwanda-logo.png"
              alt="ILS Rwanda House Land"
              width={1152}
              height={768}
              priority
              className="h-12 w-[72px] rounded bg-white object-contain"
            />
            <span className="hidden text-sm font-bold sm:inline">
              Rwanda House Land
            </span>
          </Link>
          <Link
            href="/admin/login"
            className="rounded-md border border-[#80c813] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#80c813] hover:text-[#092f57]"
          >
            Sign In
          </Link>
        </div>
        <div className="h-1 bg-gradient-to-r from-[#1768ac] via-[#f2cb19] to-[#80c813]" />
      </header>

      <section className="relative isolate flex min-h-[250px] items-center justify-center overflow-hidden px-4 py-12 text-center text-white">
        <div
          aria-hidden="true"
          className="absolute inset-0 -z-10 bg-cover bg-center"
          style={{
            backgroundImage:
              "linear-gradient(110deg, rgba(5, 39, 75, 0.94), rgba(7, 54, 91, 0.86) 55%, rgba(12, 72, 53, 0.82)), url('https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1800&q=90')",
          }}
        />
        <div>
          <p className="inline-flex rounded-full border border-[#80c813]/30 bg-[#80c813]/15 px-4 py-1.5 text-xs font-bold tracking-[0.12em] text-[#a6e84c]">
            JOIN ILS
          </p>
          <h1 className="mt-4 text-3xl font-extrabold tracking-tight sm:text-4xl">
            Create Account
          </h1>
        </div>
      </section>

      <section className="relative z-10 mx-auto -mt-10 w-full max-w-[560px] px-4 pb-12">
        <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-[0_20px_60px_rgba(15,48,81,0.16)] sm:p-8">
          <div className="mb-5 flex items-center gap-2 border-b border-slate-200 pb-3 text-xs font-extrabold tracking-[0.08em] text-[#073b70]">
            ACCOUNT DETAILS
          </div>
          <RegisterForm
            defaultCountry={settingValues.get("default_country") ?? "Rwanda"}
            locationOptions={{
              country: splitValues("supported_countries"),
              province: splitValues("supported_provinces"),
              district: splitValues("supported_districts"),
              sector: splitValues("supported_sectors"),
              cell: splitValues("supported_cells"),
              village: splitValues("supported_villages"),
            }}
          />
        </div>
      </section>
    </main>
  );
}

export default function RegisterPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-[#f1f5f9] text-sm text-slate-500">
          Loading…
        </main>
      }
    >
      <RegisterPageContent />
    </Suspense>
  );
}

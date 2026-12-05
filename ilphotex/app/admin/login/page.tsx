import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getAdminSession } from "@/lib/admin-auth";
import { getPublicAccountSession } from "@/lib/account-auth";
import LoginForm from "./login-form";

async function AdminLogin() {
  const [admin, account] = await Promise.all([
    getAdminSession(),
    getPublicAccountSession(),
  ]);
  if (admin) {
    redirect("/admin");
  }
  if (account) {
    redirect(
      account.type === "seller" && account.sellerStatus === "APPROVED"
        ? "/seller"
        : account.type === "agent" && account.status === "APPROVED"
          ? "/agent"
          : "/account",
    );
  }

  return (
    <main className="min-h-screen bg-[#f1f5f9]">
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#092f57] text-white shadow-sm">
        <div className="mx-auto flex min-h-[76px] max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link href="/" className="flex min-w-0 items-center gap-2.5">
            <Image
              src="/ils-rwanda-logo.png"
              alt="ILS Rwanda House Land"
              width={1152}
              height={768}
              priority
              className="h-12 w-[72px] shrink-0 rounded bg-white object-contain"
            />
            <span className="hidden min-w-0 sm:block">
              <span className="block truncate text-sm font-bold sm:text-base">
                Rwanda House Land
              </span>
              <span className="block text-xs text-blue-100">
                ILS Secure access
              </span>
            </span>
          </Link>

          <nav aria-label="Account links" className="flex items-center gap-2 sm:gap-4">
            <span className="inline-flex items-center gap-1.5 rounded-md border border-white/15 bg-white/10 px-2.5 py-1.5 text-xs font-semibold">
              <span aria-hidden="true" className="text-[#f2cb19]">A文</span>
              EN
            </span>
            <Link
              href="/register"
              className="inline-flex items-center gap-1.5 rounded-md px-2 py-2 text-sm font-semibold text-blue-100 transition hover:text-white sm:px-3"
            >
              <svg aria-hidden="true" className="size-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8">
                <path d="M15 19a6 6 0 0 0-12 0m6-8a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm10-3v6m-3-3h6" />
              </svg>
              Register
            </Link>
            <a
              href="tel:+250795975339"
              aria-label="Call ILS support at +250 795 975 339"
              className="inline-flex items-center gap-1.5 rounded-md border border-[#80c813] px-3 py-2 text-sm font-semibold text-white transition hover:bg-[#80c813] hover:text-[#092f57] sm:px-4"
            >
              <svg aria-hidden="true" className="size-4 text-[#80c813]" fill="currentColor" viewBox="0 0 24 24">
                <path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm0 15.2a1.2 1.2 0 1 1 0 2.4 1.2 1.2 0 0 1 0-2.4Zm1.4-3.1v1h-2.8v-1.3c0-1.5.7-2.2 1.7-2.9.9-.6 1.3-1 1.3-1.8 0-1-.7-1.7-1.8-1.7-1 0-1.8.6-2 1.8H7.2c.2-2.6 2.1-4.1 4.7-4.1 2.7 0 4.5 1.5 4.5 3.9 0 1.8-1 2.8-2.5 3.8-.9.6-1.2 1-1.2 1.3Z" />
              </svg>
              <span className="sm:hidden">Support</span>
              <span className="hidden sm:inline">Support · +250 795 975 339</span>
            </a>
          </nav>
        </div>
        <div className="h-1 bg-gradient-to-r from-[#1768ac] via-[#f2cb19] to-[#80c813]" />
      </header>

      <section className="relative isolate flex min-h-[300px] items-center justify-center overflow-hidden px-4 pb-14 pt-8 text-center text-white sm:min-h-[340px] sm:pb-20 sm:pt-8">
        <div
          aria-hidden="true"
          className="absolute inset-0 -z-10 bg-cover bg-center"
          style={{
            backgroundImage:
              "linear-gradient(110deg, rgba(5, 39, 75, 0.92), rgba(7, 54, 91, 0.84) 55%, rgba(12, 72, 53, 0.82)), url('https://images.unsplash.com/photo-1480714378408-67cf0d13bc1b?auto=format&fit=crop&w=1800&q=90')",
          }}
        />
        <div className="mx-auto max-w-3xl">
          <p className="inline-flex rounded-full border border-[#80c813]/30 bg-[#80c813]/15 px-4 py-1.5 text-xs font-bold tracking-[0.12em] text-[#a6e84c] sm:text-sm">
            WELCOME BACK TO SIGN IN
          </p>
          <h1 className="mt-4 text-3xl font-extrabold tracking-tight sm:text-4xl lg:text-5xl">
            Rwanda House Land
          </h1>
          <p className="mx-auto mt-3 max-w-2xl text-sm leading-6 text-blue-50/90 sm:text-base sm:leading-7">
            Sign in to access your ILS account and explore homes, land, and
            property services in one place.
          </p>
        </div>
      </section>

      <div className="relative z-10 mx-auto -mt-16 w-full max-w-[560px] px-4 pb-12 sm:-mt-[60px]">
        <section
          aria-labelledby="login-title"
          className="rounded-2xl border border-slate-100 bg-white p-5 shadow-[0_20px_60px_rgba(15,48,81,0.16)] sm:p-8"
        >
          <div className="mb-6 text-center">
            <h2
              id="login-title"
              className="text-2xl font-extrabold tracking-tight text-[#073b70]"
            >
              Welcome Back
            </h2>
            <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-slate-500">
              Sign in with your phone or email to access your ILS account.
            </p>
          </div>

          <div className="overflow-hidden rounded-xl border border-slate-200">
            <div className="flex items-center gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3 text-xs font-extrabold tracking-[0.08em] text-[#073b70]">
              <svg
                aria-hidden="true"
                className="size-4 text-[#1768ac]"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth="1.8"
              >
                <rect x="3" y="5" width="18" height="14" rx="2" />
                <path d="M7 9h3m-3 4h7m3-4h.01" />
              </svg>
              ACCOUNT ACCESS
            </div>
            <div className="p-4 sm:p-5">
              <LoginForm />
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 text-sm">
            <a
              href="mailto:ilphotechltd@gmail.com?subject=Account%20access%20request"
              className="inline-flex items-center gap-1.5 font-semibold text-[#1768ac] transition hover:text-[#80a900]"
            >
              <svg aria-hidden="true" className="size-4" fill="currentColor" viewBox="0 0 24 24">
                <path d="M21 7a5 5 0 0 1-6.8 4.7l-7.5 7.5a2.1 2.1 0 0 1-3-3l7.5-7.5A5 5 0 1 1 18 5l-3 3 1 1 3-3c.6-.6 1.4-.2 1.6.1.3.3.4.7.4.9ZM6.2 17.8a.8.8 0 1 0 0 1.6.8.8 0 0 0 0-1.6Z" />
              </svg>
              Request Credentials?
            </a>
            <Link
              href="/forgot-password"
              className="inline-flex items-center gap-1.5 font-semibold text-[#1768ac] transition hover:text-[#80a900]"
            >
              Forgot password?
            </Link>
            <Link
              href="/register"
              className="inline-flex items-center gap-1.5 font-semibold text-[#1768ac] transition hover:text-[#80a900]"
            >
              <svg aria-hidden="true" className="size-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8">
                <path d="M15 19a6 6 0 0 0-12 0m6-8a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm10-3v6m-3-3h6" />
              </svg>
              Create Account
            </Link>
          </div>
        </section>

        <p className="mt-5 text-center text-xs text-slate-500">
          ILS Rwanda House Land · Powered by ILPHOTEX
        </p>
      </div>
    </main>
  );
}

function LoginFallback() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f1f5f9] px-4">
      <div className="flex items-center gap-3 rounded-xl bg-white px-5 py-4 shadow-lg">
        <Image
          src="/ils-rwanda-logo.png"
          alt="ILS Rwanda House Land"
          width={1152}
          height={768}
          className="h-10 w-[60px] rounded bg-white object-contain"
        />
        <p className="text-sm font-semibold text-[#073b70]">
          Loading secure sign-in…
        </p>
      </div>
    </main>
  );
}

export default function AdminLoginPage() {
  return (
    <Suspense fallback={<LoginFallback />}>
      <AdminLogin />
    </Suspense>
  );
}

import Image from "next/image";
import Link from "next/link";
import ForgotPasswordForm from "./forgot-password-form";

export default function ForgotPasswordPage() {
  return (
    <main className="min-h-screen bg-[#f1f5f9]">
      <header className="border-b border-white/10 bg-[#092f57] text-white shadow-sm">
        <div className="mx-auto flex min-h-[76px] max-w-7xl items-center px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <Image
              src="/ils-rwanda-logo.png"
              alt="ILS Rwanda House Land"
              width={1152}
              height={768}
              priority
              className="h-12 w-[72px] shrink-0 rounded bg-white object-contain"
            />
            <span>
              <span className="block text-sm font-bold sm:text-base">
                Rwanda House Land
              </span>
              <span className="block text-xs text-blue-100">
                Secure account recovery
              </span>
            </span>
          </Link>
        </div>
        <div className="h-1 bg-gradient-to-r from-[#1768ac] via-[#f2cb19] to-[#80c813]" />
      </header>

      <section className="mx-auto flex min-h-[calc(100vh-77px)] w-full max-w-[560px] items-center px-4 py-10">
        <div className="w-full rounded-2xl border border-slate-100 bg-white p-5 shadow-[0_20px_60px_rgba(15,48,81,0.16)] sm:p-8">
          <div className="mb-6">
            <p className="text-xs font-bold tracking-[0.12em] text-[#1768ac]">
              ACCOUNT RECOVERY
            </p>
            <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-[#073b70] sm:text-3xl">
              Forgot password?
            </h1>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              Verify your email with a one-time code, then choose a new password.
            </p>
          </div>
          <ForgotPasswordForm />
          <Link
            href="/admin/login"
            className="mt-5 inline-flex text-sm font-semibold text-[#1768ac] transition hover:text-[#80a900]"
          >
            Back to sign in
          </Link>
        </div>
      </section>
    </main>
  );
}

"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

let appInstalled = false;

function getInstalledSnapshot() {
  return (
    appInstalled ||
    window.matchMedia("(display-mode: standalone)").matches ||
    Reflect.get(navigator, "standalone") === true
  );
}

function subscribeToInstalled(onChange: () => void) {
  const displayMode = window.matchMedia("(display-mode: standalone)");
  const handleAppInstalled = () => {
    appInstalled = true;
    onChange();
  };

  displayMode.addEventListener("change", onChange);
  window.addEventListener("appinstalled", handleAppInstalled);

  return () => {
    displayMode.removeEventListener("change", onChange);
    window.removeEventListener("appinstalled", handleAppInstalled);
  };
}

function isIOSDevice() {
  return (
    /iPad|iPhone|iPod/i.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  );
}

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

interface InstallPromptProps {
  label: string;
  helpTitle: string;
  iosHelp: string;
  browserHelp: string;
  closeLabel: string;
}

export default function InstallPrompt({
  label,
  helpTitle,
  iosHelp,
  browserHelp,
  closeLabel,
}: InstallPromptProps) {
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null);
  const [helpPlatform, setHelpPlatform] = useState<"ios" | "browser" | null>(null);
  const [installAccepted, setInstallAccepted] = useState(false);
  const installedByBrowser = useSyncExternalStore(subscribeToInstalled, getInstalledSnapshot, () => false);
  const isInstalled = installedByBrowser || installAccepted;

  useEffect(() => {
    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as InstallPromptEvent);
    };
    const handleAppInstalled = () => {
      setInstallPrompt(null);
      setHelpPlatform(null);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleAppInstalled);

    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      void navigator.serviceWorker.register("/sw.js").catch((error: unknown) => {
        console.error("Service worker registration failed:", error);
      });
    }

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  const installApp = async () => {
    if (!installPrompt) {
      setHelpPlatform(isIOSDevice() ? "ios" : "browser");
      return;
    }

    const prompt = installPrompt;
    setInstallPrompt(null);
    try {
      await prompt.prompt();
      const choice = await prompt.userChoice;
      if (choice.outcome === "accepted") setInstallAccepted(true);
    } catch (error) {
      console.error("PWA install prompt failed:", error);
      setHelpPlatform(isIOSDevice() ? "ios" : "browser");
    }
  };

  if (isInstalled) return null;

  return (
    <>
      <button
        type="button"
        onClick={installApp}
        style={{
          bottom: "max(1rem, env(safe-area-inset-bottom))",
          left: "max(1rem, env(safe-area-inset-left))",
        }}
        className="fixed z-[70] inline-flex items-center gap-2 rounded-full bg-[#1768ac] px-4 py-3 text-sm font-bold text-white shadow-lg transition-colors duration-200 hover:bg-[#80c813] hover:shadow-xl focus-visible:bg-[#80c813] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1768ac]"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="size-4" aria-hidden="true">
          <path d="M12 3v12m0 0 4-4m-4 4-4-4M5 17v3h14v-3" />
        </svg>
        {label}
      </button>

      {helpPlatform && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/50 p-4">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="install-help-title"
            className="w-full max-w-sm rounded-xl bg-white p-5 shadow-2xl"
          >
            <div className="mb-3 flex items-start justify-between gap-4">
              <h2 id="install-help-title" className="text-lg font-bold text-slate-900">{helpTitle}</h2>
              <button
                type="button"
                onClick={() => setHelpPlatform(null)}
                aria-label={closeLabel}
                className="rounded-md px-2 py-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                ×
              </button>
            </div>
            <p className="text-sm leading-6 text-slate-600">{helpPlatform === "ios" ? iosHelp : browserHelp}</p>
          </section>
        </div>
      )}
    </>
  );
}

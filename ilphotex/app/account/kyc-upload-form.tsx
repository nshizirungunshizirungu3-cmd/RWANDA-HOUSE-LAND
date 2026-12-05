"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

export default function KycUploadForm({
  isLocked,
  includeDocumentNumber = false,
}: {
  isLocked: boolean;
  includeDocumentNumber?: boolean;
}) {
  const router = useRouter();
  const [documentType, setDocumentType] = useState("NATIONAL_ID");
  const [message, setMessage] = useState("");
  const [isUploading, setIsUploading] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setIsUploading(true);
    const form = event.currentTarget;
    const data = new FormData(form);
    data.set("documentType", documentType);

    try {
      const response = await fetch("/api/account/kyc/documents", {
        method: "POST",
        body: data,
      });
      const result: { error?: string } = await response.json();
      if (!response.ok) {
        setMessage(result.error ?? "Unable to submit the document.");
        return;
      }
      form.reset();
      setMessage("Identity document submitted for review.");
      router.refresh();
    } catch {
      setMessage("Connection error. The document was not submitted.");
    } finally {
      setIsUploading(false);
    }
  }

  return (
    <form className="mt-5 border-t border-slate-100 pt-5" onSubmit={submit}>
      <h3 className="text-sm font-bold text-slate-800">Submit identity documents</h3>
      <div
        className={`mt-3 grid gap-3 sm:items-end ${
          includeDocumentNumber
            ? "sm:grid-cols-[1fr_1fr_1.5fr_auto]"
            : "sm:grid-cols-[1fr_1.5fr_auto]"
        }`}
      >
        {includeDocumentNumber ? (
          <label className="text-xs font-semibold text-slate-600">
            ID or passport number
            <input
              autoComplete="off"
              className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm font-normal"
              maxLength={100}
              name="documentNumber"
              required={documentType !== "OTHER"}
              type="text"
            />
          </label>
        ) : null}
        <label className="text-xs font-semibold text-slate-600">
          Document type
          <select
            className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal"
            onChange={(event) => setDocumentType(event.target.value)}
            value={documentType}
          >
            <option value="NATIONAL_ID">National ID</option>
            <option value="PASSPORT">Passport</option>
            <option value="OTHER">Other</option>
          </select>
        </label>
        <label className="text-xs font-semibold text-slate-600">
          PDF, JPEG, or PNG (max 5 MB)
          <input
            accept="application/pdf,image/jpeg,image/png"
            capture="user"
            className="mt-1.5 block min-h-10 w-full rounded-lg border border-slate-300 bg-white text-sm font-normal file:mr-3 file:h-10 file:border-0 file:bg-blue-50 file:px-3 file:text-xs file:font-semibold file:text-[#073b70]"
            name="file"
            required
            type="file"
          />
        </label>
        <button
          className="h-10 rounded-lg bg-[#073b70] px-4 text-sm font-semibold text-white hover:bg-[#0b4d8c] disabled:opacity-60"
          disabled={isLocked || isUploading}
          type="submit"
        >
          {isUploading ? "Uploading…" : "Submit"}
        </button>
      </div>
      <p className="mt-2 text-xs text-slate-500">
        Documents are private to authorized ILS administrators and are not
        automatically deleted. On mobile devices, the camera can be used to
        submit an identity photo.
      </p>
      {message ? (
        <p aria-live="polite" className="mt-3 text-sm text-slate-700" role="status">
          {message}
        </p>
      ) : null}
    </form>
  );
}

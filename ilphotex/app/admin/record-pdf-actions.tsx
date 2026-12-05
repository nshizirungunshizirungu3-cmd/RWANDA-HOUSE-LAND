"use client";

import { jsPDF } from "jspdf";
import { QRCodeSVG } from "qrcode.react";
import { useState, useSyncExternalStore } from "react";

type RecordField = { label: string; value: string };

function pdfText(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\x20-\x7e]/g, " ");
}

function readAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("Unable to read the ILS logo."));
      }
    };
    reader.onerror = () => reject(new Error("Unable to read the ILS logo."));
    reader.readAsDataURL(blob);
  });
}

function getQrDataUrl(): Promise<string> {
  const qrCode = document.querySelector<SVGSVGElement>(
    "[data-record-qrcode] svg",
  );
  if (!qrCode) {
    return Promise.reject(new Error("Unable to create the record QR code."));
  }
  if (!qrCode.hasAttribute("xmlns")) {
    qrCode.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  }

  const svgBlob = new Blob([new XMLSerializer().serializeToString(qrCode)], {
    type: "image/svg+xml",
  });
  const objectUrl = URL.createObjectURL(svgBlob);
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = 256;
      canvas.height = 256;
      const context = canvas.getContext("2d");
      if (!context) {
        URL.revokeObjectURL(objectUrl);
        reject(new Error("Unable to prepare the QR code for the PDF."));
        return;
      }
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(objectUrl);
      resolve(canvas.toDataURL("image/png"));
    };
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Unable to prepare the QR code for the PDF."));
    };
    image.src = objectUrl;
  });
}

async function createRecordPdf({
  recordType,
  recordId,
  title,
  publicUrl,
  fields,
}: {
  recordType: string;
  recordId: string;
  title: string;
  publicUrl: string;
  fields: RecordField[];
}) {
  const document = new jsPDF({ unit: "mm", format: "a4" });
  const logoResponse = await fetch("/ils-rwanda-logo.png");
  if (!logoResponse.ok) {
    throw new Error("Unable to load the ILS logo.");
  }
  const logoData = await readAsDataUrl(await logoResponse.blob());
  const qrData = await getQrDataUrl();

  document.setFillColor(7, 59, 112);
  document.rect(0, 0, 210, 34, "F");
  document.addImage(logoData, "PNG", 14, 7, 30, 20);
  document.setTextColor(255, 255, 255);
  document.setFont("helvetica", "bold");
  document.setFontSize(15);
  document.text("Rwanda House Land", 51, 16);
  document.setFont("helvetica", "normal");
  document.setFontSize(9);
  document.text(`ILS ${recordType} Record`, 51, 23);

  document.setTextColor(7, 59, 112);
  document.setFont("helvetica", "bold");
  document.setFontSize(17);
  const titleLines = document.splitTextToSize(pdfText(title), 180);
  document.text(titleLines, 15, 50);
  const recordIdY = 53 + titleLines.length * 7;
  document.setFont("helvetica", "normal");
  document.setFontSize(8);
  document.setTextColor(100, 116, 139);
  document.text(`Record ID: ${pdfText(recordId)}`, 15, recordIdY);

  let y = recordIdY + 15;
  for (const field of fields) {
    const lines = document.splitTextToSize(
      pdfText(field.value || "Not provided"),
      165,
    );
    if (y + 12 > 274) {
      document.addPage();
      y = 22;
    }
    document.setTextColor(100, 116, 139);
    document.setFont("helvetica", "bold");
    document.setFontSize(9);
    document.text(field.label, 15, y);
    y += 6;
    document.setTextColor(30, 41, 59);
    document.setFont("helvetica", "normal");
    document.setFontSize(10);
    for (const line of lines) {
      if (y + 5 > 274) {
        document.addPage();
        y = 22;
      }
      document.text(line, 15, y);
      y += 5;
    }
    y += 8;
  }

  let qrBlockY = Math.max(y + 4, 225);
  if (qrBlockY + 52 > 278) {
    document.addPage();
    qrBlockY = 225;
  }
  document.setFillColor(241, 246, 252);
  document.roundedRect(15, qrBlockY, 180, 52, 3, 3, "F");
  document.addImage(qrData, "PNG", 20, qrBlockY + 6, 40, 40);
  document.setTextColor(7, 59, 112);
  document.setFont("helvetica", "bold");
  document.setFontSize(11);
  document.text("Record QR code", 68, qrBlockY + 17);
  document.setFont("helvetica", "normal");
  document.setTextColor(71, 85, 105);
  document.setFontSize(8);
  document.text(
    document.splitTextToSize(pdfText(publicUrl), 116),
    68,
    qrBlockY + 25,
  );

  const pages = document.getNumberOfPages();
  for (let page = 1; page <= pages; page += 1) {
    document.setPage(page);
    document.setFillColor(7, 59, 112);
    document.rect(0, 286, 210, 11, "F");
    document.setTextColor(230, 240, 250);
    document.setFontSize(8);
    document.text("ILS Rwanda House Land - Official record", 15, 293);
    document.text(`${page} / ${pages}`, 195, 293, { align: "right" });
  }

  return document.output("blob");
}

export default function RecordPdfActions({
  recordType,
  recordId,
  title,
  publicPath,
  fields,
  shareFallback = "copy-link",
}: {
  recordType: string;
  recordId: string;
  title: string;
  publicPath: string;
  fields: RecordField[];
  shareFallback?: "copy-link" | "download";
}) {
  const origin = useSyncExternalStore(
    () => () => {},
    () => window.location.origin,
    () => "",
  );
  const publicUrl = origin
    ? new URL(publicPath, origin).toString()
    : "";
  const [message, setMessage] = useState("");
  const [isWorking, setIsWorking] = useState(false);

  function downloadPdf(blob: Blob, fileName: string) {
    const downloadUrl = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = downloadUrl;
    anchor.download = fileName;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
  }

  async function handlePdf(action: "download" | "share") {
    setIsWorking(true);
    setMessage("");
    try {
      const blob = await createRecordPdf({
        recordType,
        recordId,
        title,
        publicUrl,
        fields,
      });
      const fileName = `ils-${recordType.toLowerCase()}-${recordId}.pdf`;
      if (action === "download") {
        downloadPdf(blob, fileName);
        setMessage("PDF downloaded.");
        return;
      }

      const file = new File([blob], fileName, { type: "application/pdf" });
      const shareData = {
        files: [file],
        title: `${recordType} record: ${title}`,
        text: `ILS ${recordType} record`,
      };
      if (navigator.share && navigator.canShare?.(shareData)) {
        await navigator.share(shareData);
        setMessage("PDF shared.");
        return;
      }

      if (shareFallback === "download") {
        downloadPdf(blob, fileName);
        setMessage("PDF downloaded because file sharing is not supported in this browser.");
        return;
      }

      await navigator.clipboard.writeText(publicUrl);
      setMessage("PDF sharing is unavailable here; the record link was copied.");
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") {
        return;
      }
      setMessage(
        error instanceof Error
          ? error.message
          : "Unable to prepare the PDF. Try again.",
      );
    } finally {
      setIsWorking(false);
    }
  }

  return (
    <section className="mt-7 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="bg-gradient-to-r from-[#092f57] to-[#1768ac] px-5 py-3.5 text-white">
        <h2 className="text-sm font-bold">Record PDF & QR</h2>
      </div>
      <div className="flex flex-col items-center gap-5 bg-slate-50 p-5 sm:flex-row sm:p-6">
        <div className="flex size-28 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white p-2 shadow-sm">
          {publicUrl ? (
            <div data-record-qrcode>
              <QRCodeSVG
                aria-label={`QR code for ${recordType.toLowerCase()} record`}
                size={96}
                value={publicUrl}
              />
            </div>
          ) : (
            <span className="text-xs text-slate-400">Loading…</span>
          )}
        </div>
        <div className="min-w-0 flex-1 text-center sm:text-left">
          <p className="text-sm font-bold text-slate-800">
            {recordType} record
          </p>
          <p className="mt-1 break-all text-xs text-slate-500">{recordId}</p>
          <div className="mt-4 flex flex-wrap justify-center gap-2 sm:justify-start">
            <button
              className="inline-flex items-center gap-2 rounded-xl bg-[#073b70] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#0b4d8c] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-200 disabled:opacity-60"
              disabled={isWorking || !publicUrl}
              onClick={() => void handlePdf("download")}
              type="button"
            >
              <svg
                aria-hidden="true"
                className="size-4"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth="1.8"
              >
                <path d="M12 3v12m0 0 4-4m-4 4-4-4M5 17v3h14v-3" />
              </svg>
              {isWorking ? "Preparing…" : "Download PDF"}
            </button>
            <button
              className="inline-flex items-center gap-2 rounded-xl border border-[#1768ac] bg-white px-4 py-2.5 text-sm font-semibold text-[#1768ac] shadow-sm transition hover:bg-blue-50 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-100 disabled:opacity-60"
              disabled={isWorking || !publicUrl}
              onClick={() => void handlePdf("share")}
              type="button"
            >
              <svg
                aria-hidden="true"
                className="size-4"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth="1.8"
              >
                <path d="M12 16V4m0 0L8 8m4-4 4 4M5 13v6h14v-6" />
              </svg>
              Share PDF
            </button>
          </div>
          {message ? (
            <p
              aria-live="polite"
              className={`mt-3 text-xs ${
                message.includes("unavailable") || message.includes("Unable")
                  ? "text-red-700"
                  : "text-emerald-700"
              }`}
              role="status"
            >
              {message}
            </p>
          ) : null}
        </div>
      </div>
    </section>
  );
}

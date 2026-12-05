export const MAX_KYC_DOCUMENT_BYTES = 5 * 1024 * 1024;
export const MAX_KYC_DOCUMENT_COUNT = 5;
export const MAX_KYC_RECORD_BYTES = 20 * 1024 * 1024;

export function isValidKycDocument(mimeType: string, bytes: Uint8Array) {
  const isPdf =
    mimeType === "application/pdf" &&
    bytes.length >= 5 &&
    String.fromCharCode(...bytes.slice(0, 5)) === "%PDF-";
  const isJpeg =
    mimeType === "image/jpeg" &&
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff;
  const isPng =
    mimeType === "image/png" &&
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a;
  return isPdf || isJpeg || isPng;
}

export function safeKycFileName(name: string, mimeType: string) {
  const extension =
    mimeType === "application/pdf"
      ? "pdf"
      : mimeType === "image/jpeg"
        ? "jpg"
        : "png";
  const base = name
    .normalize("NFKC")
    .replace(/[\\/]/g, "_")
    .replace(/[\u0000-\u001f\u007f<>:"|?*]/g, "_")
    .trim()
    .replace(/\.[^.]*$/, "")
    .slice(0, 80);
  return `${base || "identity-document"}.${extension}`;
}

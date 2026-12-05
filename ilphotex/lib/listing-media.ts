export const MAX_LISTING_PHOTO_BYTES = 5 * 1024 * 1024;
export const MAX_LISTING_DOCUMENT_BYTES = 10 * 1024 * 1024;
export const MAX_LISTING_MEDIA_BYTES = 40 * 1024 * 1024;
export const MAX_LISTING_PHOTOS = 20;
export const MAX_LISTING_DOCUMENTS = 10;

const imageSignatures: Record<string, (bytes: Uint8Array) => boolean> = {
  "image/jpeg": (bytes) =>
    bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff,
  "image/png": (bytes) =>
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a,
  "image/webp": (bytes) =>
    bytes.length >= 12 &&
    String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
    String.fromCharCode(...bytes.slice(8, 12)) === "WEBP",
};

export function isSupportedListingMedia(
  kind: string,
  mimeType: string,
  bytes: Uint8Array,
) {
  if (kind === "DOCUMENT") {
    return (
      mimeType === "application/pdf" &&
      bytes.length >= 5 &&
      String.fromCharCode(...bytes.slice(0, 5)) === "%PDF-"
    );
  }
  if (kind !== "PHOTO") return false;
  return imageSignatures[mimeType]?.(bytes) ?? false;
}

export function listingMediaLimit(kind: string) {
  return kind === "PHOTO"
    ? MAX_LISTING_PHOTO_BYTES
    : kind === "DOCUMENT"
      ? MAX_LISTING_DOCUMENT_BYTES
      : 0;
}

export function safeListingFileName(fileName: string, mimeType: string) {
  const extensions: Record<string, string> = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "application/pdf": "pdf",
  };
  const extension = extensions[mimeType];
  if (!extension) return "listing-file";

  const baseName = fileName
    .normalize("NFKC")
    .replace(/[\\/]/g, "_")
    .replace(/[\u0000-\u001f\u007f<>:"|?*]/g, "_")
    .trim()
    .replace(/\.[^.]*$/, "")
    .slice(0, 100);
  return `${baseName || "listing-file"}.${extension}`;
}

export function isSameOriginMutation(request: Request) {
  const requestUrl = new URL(request.url);
  const host =
    request.headers.get("x-forwarded-host")?.split(",")[0]?.trim() ||
    request.headers.get("host");
  const protocol =
    request.headers
      .get("x-forwarded-proto")
      ?.split(",")[0]
      ?.trim() || requestUrl.protocol.slice(0, -1);
  if (!host || (protocol !== "http" && protocol !== "https")) return false;

  let requestOrigin: string;
  try {
    requestOrigin = new URL(`${protocol}://${host}`).origin;
  } catch {
    return false;
  }

  const origin = request.headers.get("origin");
  if (origin !== null) return origin === requestOrigin;

  const referer = request.headers.get("referer");
  if (!referer) return false;
  try {
    return new URL(referer).origin === requestOrigin;
  } catch {
    return false;
  }
}

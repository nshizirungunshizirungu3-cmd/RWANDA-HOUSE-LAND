import { randomUUID } from "node:crypto";
import { deleteR2Object } from "@/lib/r2-storage";
import {
  deleteMongoMedia,
  getMongoClient,
  readMongoMedia,
  uploadMongoMedia,
} from "@/lib/mongo";

const maxAttachments = 5;
const maxTotalSize = 20 * 1024 * 1024;
const imageTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
const audioTypes = new Set([
  "audio/webm",
  "audio/mp4",
  "audio/mpeg",
  "audio/ogg",
  "audio/wav",
]);

export type UploadedSupportChatAttachment = {
  key: string;
  fileName: string;
  mimeType: string;
  size: number;
};

export type PreparedSupportChatAttachment = UploadedSupportChatAttachment & {
  body: Uint8Array;
};

type PreparedAttachment = UploadedSupportChatAttachment & {
  body: Uint8Array;
};

export class SupportChatAttachmentError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "SupportChatAttachmentError";
  }
}

function safeFileName(value: string) {
  return value.replace(/[\\/\u0000-\u001f\u007f]/g, "_").trim().slice(0, 180) || "chat-attachment";
}

function matchesFileSignature(mimeType: string, bytes: Uint8Array) {
  if (mimeType === "image/jpeg") {
    return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (mimeType === "image/png") {
    return bytes.length >= 8 &&
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47 &&
      bytes[4] === 0x0d &&
      bytes[5] === 0x0a &&
      bytes[6] === 0x1a &&
      bytes[7] === 0x0a;
  }
  if (mimeType === "image/webp") {
    return bytes.length >= 12 &&
      String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
      String.fromCharCode(...bytes.slice(8, 12)) === "WEBP";
  }
  if (mimeType === "audio/webm") {
    return bytes.length >= 4 &&
      bytes[0] === 0x1a &&
      bytes[1] === 0x45 &&
      bytes[2] === 0xdf &&
      bytes[3] === 0xa3;
  }
  if (mimeType === "audio/mp4") {
    return bytes.length >= 12 && String.fromCharCode(...bytes.slice(4, 8)) === "ftyp";
  }
  if (mimeType === "audio/ogg") {
    return bytes.length >= 4 && String.fromCharCode(...bytes.slice(0, 4)) === "OggS";
  }
  if (mimeType === "audio/wav") {
    return bytes.length >= 12 &&
      String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
      String.fromCharCode(...bytes.slice(8, 12)) === "WAVE";
  }
  if (mimeType === "audio/mpeg") {
    return bytes.length >= 2 &&
      (String.fromCharCode(...bytes.slice(0, 3)) === "ID3" ||
        (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0));
  }
  return false;
}

export async function deleteSupportChatUploads(keys: string[]) {
  const mongoIds = keys
    .filter((key) => key.startsWith("mongo:"))
    .map((key) => key.slice("mongo:".length));
  const legacyKeys = keys.filter((key) => !key.startsWith("mongo:"));
  const results = await Promise.allSettled([
    ...(mongoIds.length ? [deleteMongoMedia(mongoIds)] : []),
    ...legacyKeys.map((key) => deleteR2Object(key)),
  ]);
  const errors = results.flatMap((result) =>
    result.status === "rejected" ? [result.reason] : [],
  );
  if (errors.length) {
    console.error("Could not clean up all failed chat uploads.", errors);
  }
}

export async function uploadSupportChatAttachments(
  files: File[],
  objectPrefix: string,
): Promise<UploadedSupportChatAttachment[]> {
  if (files.length > maxAttachments) {
    throw new SupportChatAttachmentError("Attach no more than five photos or audio files.", 400);
  }
  const prepared: PreparedAttachment[] = [];
  let totalSize = 0;
  for (const file of files) {
    const mimeType = file.type.split(";")[0].trim().toLowerCase();
    const isImage = imageTypes.has(mimeType);
    const isAudio = audioTypes.has(mimeType);
    if ((!isImage && !isAudio) || file.size > (isAudio ? 10 : 4) * 1024 * 1024) {
      throw new SupportChatAttachmentError(
        "Each attachment must be a JPEG, PNG, WebP photo (up to 4 MB) or supported audio file (up to 10 MB).",
        400,
      );
    }
    totalSize += file.size;
    if (totalSize > maxTotalSize) {
      throw new SupportChatAttachmentError("Attachments must total no more than 20 MB.", 400);
    }
    const body = new Uint8Array(await file.arrayBuffer());
    if (!matchesFileSignature(mimeType, body)) {
      throw new SupportChatAttachmentError("An attachment does not match its file type.", 400);
    }
    prepared.push({
      key: `${objectPrefix}/${randomUUID()}`,
      fileName: safeFileName(file.name),
      mimeType,
      size: file.size,
      body,
    });
  }

  if (prepared.length && !getMongoClient()) {
    throw new SupportChatAttachmentError(
      "MongoDB chat file storage is not configured.",
      503,
    );
  }

  const uploaded: UploadedSupportChatAttachment[] = [];
  try {
    for (const attachment of prepared) {
      const mongoId = await uploadMongoMedia(
        `${objectPrefix}/${randomUUID()}-${attachment.fileName}`,
        attachment.mimeType,
        attachment.body,
        {
          threadId: objectPrefix.split("/").at(-1) ?? "",
          originalName: attachment.fileName,
        },
      );
      uploaded.push({
        key: `mongo:${mongoId}`,
        fileName: attachment.fileName,
        mimeType: attachment.mimeType,
        size: attachment.size,
      });
    }
  } catch (error) {
    await deleteSupportChatUploads(uploaded.map((attachment) => attachment.key));
    if (error instanceof Error && error.message === "MongoDB media storage is not configured.") {
      throw new SupportChatAttachmentError(
        "MongoDB chat file storage is not configured.",
        503,
      );
    }
    throw error;
  }
  return uploaded;
}

export async function uploadPreparedSupportChatAttachments(
  files: PreparedSupportChatAttachment[],
  objectPrefix: string,
): Promise<UploadedSupportChatAttachment[]> {
  if (files.length && !getMongoClient()) {
    throw new SupportChatAttachmentError(
      "MongoDB chat file storage is not configured.",
      503,
    );
  }
  const uploaded: UploadedSupportChatAttachment[] = [];
  try {
    for (const file of files) {
      const mongoId = await uploadMongoMedia(
        `${objectPrefix}/${randomUUID()}-${file.fileName}`,
        file.mimeType,
        file.body,
        { originalName: file.fileName },
      );
      uploaded.push({
        key: `mongo:${mongoId}`,
        fileName: file.fileName,
        mimeType: file.mimeType,
        size: file.size,
      });
    }
  } catch (error) {
    await deleteSupportChatUploads(uploaded.map((attachment) => attachment.key));
    if (error instanceof Error && error.message === "MongoDB media storage is not configured.") {
      throw new SupportChatAttachmentError(
        "MongoDB chat file storage is not configured.",
        503,
      );
    }
    throw error;
  }
  return uploaded;
}

export async function getMongoSupportAttachment(key: string) {
  if (!key.startsWith("mongo:")) return null;
  return readMongoMedia(key.slice("mongo:".length));
}

export async function createMongoSupportAttachmentResponse(
  key: string,
  fileName: string,
  disposition: "attachment" | "inline" = "attachment",
) {
  const file = await getMongoSupportAttachment(key);
  if (!file) return null;
  const asciiName = fileName
    .replace(/[\r\n"\\]/g, "_")
    .replace(/[^\x20-\x7e]/g, "_");
  const encodedName = encodeURIComponent(fileName).replace(
    /[!'()*]/g,
    (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return new Response(file.body, {
    headers: {
      "Cache-Control": "private, no-store",
      "Content-Disposition": `${disposition}; filename="${asciiName}"; filename*=UTF-8''${encodedName}`,
      "Content-Length": String(file.body.byteLength),
      "Content-Type": file.mimeType,
      "X-Content-Type-Options": "nosniff",
    },
  });
}

import { NextRequest, NextResponse } from "next/server";
import { getPublicAccountSession } from "@/lib/account-auth";
import { isSameOriginMutation } from "@/lib/listing-media";
import {
  isValidKycDocument,
  MAX_KYC_DOCUMENT_BYTES,
  MAX_KYC_DOCUMENT_COUNT,
  MAX_KYC_RECORD_BYTES,
  safeKycFileName,
} from "@/lib/kyc-document";
import { getPrisma } from "@/lib/prisma";

const MAX_REQUEST_BYTES = MAX_KYC_DOCUMENT_BYTES + 64 * 1024;

function jsonError(error: string, status: number) {
  return NextResponse.json(
    { error },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: NextRequest) {
  const account = await getPublicAccountSession();
  if (!account) return jsonError("Sign in to submit identity documents.", 401);

  if (!isSameOriginMutation(request)) {
    return jsonError("This upload request is not allowed.", 403);
  }
  const contentLength = Number(request.headers.get("content-length"));
  if (!Number.isSafeInteger(contentLength) || contentLength < 1) {
    return jsonError("A valid upload size is required.", 411);
  }
  if (contentLength > MAX_REQUEST_BYTES) {
    return jsonError("The upload is too large.", 413);
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return jsonError("Choose a valid identity document.", 400);
  }
  const file = formData.get("file");
  const documentType = formData.get("documentType");
  const documentNumber = formData.get("documentNumber");
  if (
    formData.getAll("file").length !== 1 ||
    !(file instanceof File) ||
    typeof documentType !== "string" ||
    !["NATIONAL_ID", "PASSPORT", "OTHER"].includes(documentType)
  ) {
    return jsonError("Choose a document type and one file.", 400);
  }
  if (
    documentNumber !== null &&
    (typeof documentNumber !== "string" || documentNumber.trim().length > 100)
  ) {
    return jsonError("ID or passport number must be 100 characters or fewer.", 400);
  }
  const normalizedDocumentNumber =
    typeof documentNumber === "string" ? documentNumber.trim() : "";
  if (
    account.type === "agent" &&
    documentType !== "OTHER" &&
    !normalizedDocumentNumber
  ) {
    return jsonError("Enter the national ID or passport number.", 400);
  }
  if (!file.size || file.size > MAX_KYC_DOCUMENT_BYTES) {
    return jsonError("Identity files must be 5 MB or smaller.", 413);
  }
  const bytes = Buffer.from(await file.arrayBuffer());
  if (!isValidKycDocument(file.type, bytes)) {
    return jsonError("Upload a valid PDF, JPEG, or PNG file.", 415);
  }

  const prisma = getPrisma();
  try {
    const result = await prisma.$transaction(
      async (transaction) => {
        const kyc = await (account.type === "agent"
          ? transaction.kycRecord.upsert({
              where: { agentId: account.id },
              create: { agentId: account.id, legalName: account.name },
              update: {},
              select: { id: true, status: true },
            })
          : transaction.kycRecord.upsert({
              where: { marketplaceUserId: account.id },
              create: {
                marketplaceUserId: account.id,
                legalName: account.name,
              },
              update: {},
              select: { id: true, status: true },
            }));
        if (kyc.status === "VERIFIED" || kyc.status === "BLOCKED") {
          return {
            ok: false as const,
            error: "This identity record is not accepting new documents.",
            status: 409,
          };
        }

        const [count, total] = await Promise.all([
          transaction.kycDocument.count({ where: { kycRecordId: kyc.id } }),
          transaction.kycDocument.aggregate({
            where: { kycRecordId: kyc.id },
            _sum: { size: true },
          }),
        ]);
        if (count >= MAX_KYC_DOCUMENT_COUNT) {
          return {
            ok: false as const,
            error: "This record already has the maximum number of files.",
            status: 409,
          };
        }
        if ((total._sum.size ?? 0) + bytes.length > MAX_KYC_RECORD_BYTES) {
          return {
            ok: false as const,
            error: "This identity record has reached its 20 MB file limit.",
            status: 409,
          };
        }

        const document = await transaction.kycDocument.create({
          data: {
            kycRecordId: kyc.id,
            fileName: safeKycFileName(file.name, file.type),
            mimeType: file.type,
            size: bytes.length,
            content: bytes,
          },
          select: { id: true },
        });
        await transaction.kycRecord.update({
          where: { id: kyc.id },
          data: {
            status: "PENDING",
            documentType,
            ...(normalizedDocumentNumber
              ? { documentNumber: normalizedDocumentNumber }
              : {}),
            submittedAt: new Date(),
            reviewedAt: null,
            reviewedByAdminId: null,
            reviewerNotes: null,
          },
        });
        await transaction.adminAuditEvent.create({
          data: {
            actorName: account.name,
            action: "KYC_DOCUMENT_SUBMITTED",
            resourceType: "KycRecord",
            resourceId: kyc.id,
            details: { documentId: document.id, documentType },
          },
        });
        return { ok: true as const };
      },
      { isolationLevel: "Serializable" },
    );
    if (!result.ok) return jsonError(result.error, result.status);
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2034"
    ) {
      return jsonError("This identity record changed. Refresh and retry.", 409);
    }
    throw error;
  }

  return NextResponse.json(
    { success: true },
    { status: 201, headers: { "Cache-Control": "no-store" } },
  );
}

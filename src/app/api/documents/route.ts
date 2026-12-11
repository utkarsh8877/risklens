import { NextRequest, NextResponse } from "next/server";
import { sha256Hex } from "@/lib/crypto";
import { repository } from "@/lib/db";
import { extractPayloadFromDocumentText } from "@/lib/pipeline/stage1-intake";

export async function POST(req: NextRequest) {
  try {
    const contentType = req.headers.get("content-type") || "";
    let fileName = "application.json";
    let mimeType = "application/json";
    let rawBuffer: Buffer;
    let rawText = "";

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      const file = formData.get("file");
      if (!(file instanceof File)) {
        return NextResponse.json(
          { error: "Missing 'file' field in multipart upload." },
          { status: 400 }
        );
      }
      fileName = file.name || "uploaded-document.txt";
      mimeType = file.type || "text/plain";
      const arrayBuf = await file.arrayBuffer();
      rawBuffer = Buffer.from(arrayBuf);
      rawText = rawBuffer.toString("utf-8");
    } else {
      const body = (await req.json()) as {
        fileName?: string;
        mimeType?: string;
        content?: string | Record<string, unknown>;
      };
      if (!body.content) {
        return NextResponse.json(
          { error: "Request body must include 'content'." },
          { status: 400 }
        );
      }
      fileName = body.fileName || "intake-payload.json";
      mimeType = body.mimeType || "application/json";
      rawText =
        typeof body.content === "string"
          ? body.content
          : JSON.stringify(body.content, null, 2);
      rawBuffer = Buffer.from(rawText, "utf-8");
    }

    const sha256Hash = sha256Hex(rawBuffer);
    const extractedPayload = extractPayloadFromDocumentText(rawText, fileName);
    const storagePath = `private/${sha256Hash.slice(0, 12)}-${fileName.replace(/[^a-zA-Z0-9._-]/g, "_")}`;

    const storedDoc = await repository.savePrivateDocument(
      {
        sha256Hash,
        fileName,
        mimeType,
        fileSizeBytes: rawBuffer.byteLength,
        storagePath,
        isPrivate: true,
        extractedPayload,
        rawPreview: rawText.slice(0, 400),
      },
      rawBuffer
    );

    await repository.appendAuditLog({
      eventType: "DOCUMENT_UPLOADED",
      actor: "underwriter-api",
      resourceType: "document",
      resourceId: storedDoc.id,
      sha256Digest: sha256Hash,
      metadata: {
        fileName,
        fileSizeBytes: rawBuffer.byteLength,
        storageBackend: repository.getStorageBackend(),
        isPrivate: true,
      },
    });

    return NextResponse.json(
      {
        document: storedDoc,
        extractedPayload,
      },
      { status: 201 }
    );
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Document intake failed." },
      { status: 500 }
    );
  }
}

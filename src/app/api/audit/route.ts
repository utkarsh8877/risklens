import { NextRequest, NextResponse } from "next/server";
import { repository } from "@/lib/db";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const limit = Math.min(200, Math.max(1, Number(searchParams.get("limit") || 50)));
    const logs = await repository.listAuditLogs(limit);
    return NextResponse.json({ logs }, { status: 200 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to fetch audit logs." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      analysisId?: string;
      format?: string;
      sha256Digest?: string;
    };

    const entry = await repository.appendAuditLog({
      eventType: "REPORT_EXPORTED",
      actor: "underwriter-dashboard",
      resourceType: "report",
      resourceId: body.analysisId || "portfolio",
      sha256Digest: body.sha256Digest,
      metadata: {
        format: body.format || "json",
      },
    });

    return NextResponse.json({ auditEntry: entry }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Audit log write failed." },
      { status: 500 }
    );
  }
}

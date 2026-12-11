import { NextRequest, NextResponse } from "next/server";
import { repository } from "@/lib/db";
import { ensureSeededPortfolio } from "@/lib/pipeline/orchestrator";

export async function GET(req: NextRequest) {
  try {
    if (process.env.NODE_ENV !== "test" && !process.env.VITEST) {
      await ensureSeededPortfolio();
    }

    const { searchParams } = new URL(req.url);
    const decisionFilter = searchParams.get("decision");
    const limit = Math.min(200, Math.max(1, Number(searchParams.get("limit") || 50)));

    let analyses = await repository.listAnalyses(limit);
    if (decisionFilter && ["Approve", "Review", "Decline"].includes(decisionFilter)) {
      analyses = analyses.filter((a) => a.decision === decisionFilter);
    }

    const kpis = await repository.getKpis();

    return NextResponse.json(
      {
        kpis,
        analyses,
        storageBackend: repository.getStorageBackend(),
      },
      { status: 200 }
    );
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to load history." },
      { status: 500 }
    );
  }
}

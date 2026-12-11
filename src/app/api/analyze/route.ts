import { NextRequest, NextResponse } from "next/server";
import { executeRiskPipeline } from "@/lib/pipeline/orchestrator";
import { LoanApplicationInput } from "@/lib/types";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as Partial<LoanApplicationInput> & {
      skipCache?: boolean;
    };

    if (
      typeof body.creditScore !== "number" ||
      typeof body.annualIncome !== "number" ||
      typeof body.loanAmount !== "number"
    ) {
      return NextResponse.json(
        {
          error:
            "Missing required numeric fields: creditScore, annualIncome, loanAmount.",
        },
        { status: 400 }
      );
    }

    const input: LoanApplicationInput = {
      applicantName: body.applicantName || "Unnamed Applicant",
      loanPurpose: body.loanPurpose || "Personal Loan",
      loanAmount: body.loanAmount,
      annualIncome: body.annualIncome,
      creditScore: body.creditScore,
      dtiRatio: typeof body.dtiRatio === "number" ? body.dtiRatio : 30,
      employmentYears:
        typeof body.employmentYears === "number" ? body.employmentYears : 2,
      recentDelinquencies:
        typeof body.recentDelinquencies === "number" ? body.recentDelinquencies : 0,
      collateralValue:
        typeof body.collateralValue === "number" ? body.collateralValue : 0,
      notes: body.notes || "",
      documentId: body.documentId,
      demographics: {
        ageGroup: body.demographics?.ageGroup || "26-40",
        gender: body.demographics?.gender || "Prefer Not to Say",
        ethnicity: body.demographics?.ethnicity || "Undisclosed",
        geographicRegion: body.demographics?.geographicRegion || "Metro Prime",
      },
    };

    const result = await executeRiskPipeline(input, {
      actor: "underwriter-api",
      skipCache: Boolean(body.skipCache),
    });

    return NextResponse.json({ analysis: result }, { status: 200 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Analysis failed." },
      { status: 500 }
    );
  }
}

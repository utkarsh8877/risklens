import { beforeEach, describe, expect, it } from "vitest";
import { resetInMemoryStoreForTests } from "@/lib/db";
import { executeRiskPipeline } from "@/lib/pipeline/orchestrator";
import { extractPayloadFromDocumentText } from "@/lib/pipeline/stage1-intake";
import { mapScoreToDecision, runStage2RuleEngine } from "@/lib/pipeline/stage2-rules";
import { clampAiAdjustment } from "@/lib/pipeline/stage3-ai";
import { runStage4FairnessAudit } from "@/lib/pipeline/stage4-fairness";
import { LoanApplicationInput } from "@/lib/types";

const BASE_PRIME: LoanApplicationInput = {
  applicantName: "Test Prime Applicant",
  loanPurpose: "Home Improvement",
  loanAmount: 25000,
  annualIncome: 120000,
  creditScore: 790,
  dtiRatio: 18,
  employmentYears: 6,
  recentDelinquencies: 0,
  collateralValue: 40000,
  notes: "Verified cash reserves and stable income.",
  demographics: {
    ageGroup: "26-40",
    gender: "Female",
    ethnicity: "Group A",
    geographicRegion: "Metro Prime",
  },
};

describe("RiskLens 4-Stage Pipeline", () => {
  beforeEach(() => {
    resetInMemoryStoreForTests();
  });

  it("clamps AI adjustment strictly within [-15, +15] points", () => {
    expect(clampAiAdjustment(42)).toBe(15);
    expect(clampAiAdjustment(-31.5)).toBe(-15);
    expect(clampAiAdjustment(7.25)).toBe(7.25);
    expect(clampAiAdjustment(Number.NaN)).toBe(0);
  });

  it("maps 0-100 risk scores to 3-tier decisions accurately", () => {
    expect(mapScoreToDecision(0)).toBe("Approve");
    expect(mapScoreToDecision(35)).toBe("Approve");
    expect(mapScoreToDecision(36)).toBe("Review");
    expect(mapScoreToDecision(69)).toBe("Review");
    expect(mapScoreToDecision(70)).toBe("Decline");
    expect(mapScoreToDecision(100)).toBe("Decline");
  });

  it("extracts structured fields from JSON and key-value text documents", () => {
    const jsonExtracted = extractPayloadFromDocumentText(
      JSON.stringify({
        applicantName: "Sanya Kapoor",
        creditScore: 755,
        loanAmount: 30000,
        annualIncome: 110000,
        dtiRatio: 22,
      }),
      "loan.json"
    );
    expect(jsonExtracted.applicantName).toBe("Sanya Kapoor");
    expect(jsonExtracted.creditScore).toBe(755);

    const txtExtracted = extractPayloadFromDocumentText(
      "Applicant Name: Kabir Das\nCredit Score: 690\nLoan Amount: $45,000\nDTI Ratio: 34%",
      "intake.txt"
    );
    expect(txtExtracted.applicantName).toBe("Kabir Das");
    expect(txtExtracted.creditScore).toBe(690);
    expect(txtExtracted.loanAmount).toBe(45000);
    expect(txtExtracted.dtiRatio).toBe(34);
  });

  it("scores prime vs high-risk profiles and executes SHA-256 caching", async () => {
    const first = await executeRiskPipeline(BASE_PRIME);
    expect(first.cacheHit).toBe(false);
    expect(first.decision).toBe("Approve");
    expect(first.finalRiskScore).toBeLessThanOrEqual(35);
    expect(first.aiAdjustment).toBeGreaterThanOrEqual(-15);
    expect(first.aiAdjustment).toBeLessThanOrEqual(15);

    // Second identical call should hit SHA-256 cache without redundant AI execution
    const second = await executeRiskPipeline(BASE_PRIME);
    expect(second.cacheHit).toBe(true);
    expect(second.id).toBe(first.id);
    expect(second.inputSha256).toBe(first.inputSha256);
  });

  it("audits 4 demographic factors and flags disparate impact patterns", () => {
    const stage2 = runStage2RuleEngine(BASE_PRIME);
    expect(stage2.ruleScore).toBeGreaterThanOrEqual(0);

    const flaggedApp: LoanApplicationInput = {
      ...BASE_PRIME,
      creditScore: 600,
      dtiRatio: 48,
      demographics: {
        ageGroup: "18-25",
        gender: "Non-Binary",
        ethnicity: "Group C",
        geographicRegion: "Emerging Zip",
      },
    };

    const fairness = runStage4FairnessAudit(flaggedApp, 65, []);
    expect(fairness.factorAudits).toHaveLength(4);
    expect(fairness.biasFlagged).toBe(true);
    expect(fairness.flaggedDimensions).toContain("ethnicity");
    expect(fairness.flaggedDimensions).toContain("geographicRegion");
  });
});

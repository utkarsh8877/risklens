import { randomUUID } from "crypto";
import { repository } from "../db";
import { LoanAnalysisRecord, LoanApplicationInput } from "../types";
import { runStage1Intake } from "./stage1-intake";
import { runStage2RuleEngine } from "./stage2-rules";
import { runStage3BoundedAi } from "./stage3-ai";
import { runStage4FairnessAudit } from "./stage4-fairness";

export async function executeRiskPipeline(
  rawInput: LoanApplicationInput,
  options?: { actor?: string; skipCache?: boolean }
): Promise<LoanAnalysisRecord> {
  const startedAt = Date.now();
  const actor = options?.actor || "underwriter-api";

  // Stage 1: Intake & canonical SHA-256 fingerprint
  const stage1 = runStage1Intake(rawInput);

  // Check SHA-256 cache to eliminate redundant Gemini AI calls
  if (!options?.skipCache) {
    const cached = await repository.findCachedAnalysisBySha256(stage1.inputSha256);
    if (cached) {
      await repository.appendAuditLog({
        eventType: "CACHE_HIT",
        actor,
        resourceType: "analysis",
        resourceId: cached.id,
        sha256Digest: stage1.inputSha256,
        metadata: {
          applicantName: stage1.normalizedInput.applicantName,
          savedModelCall: cached.modelUsed,
        },
      });
      return cached;
    }
  }

  // Stage 2: Deterministic Rule-Based Scoring
  const stage2 = runStage2RuleEngine(stage1.normalizedInput);

  // Stage 3: Bounded Google Gemini AI Adjustment (±15 pts)
  const stage3 = await runStage3BoundedAi(stage1.normalizedInput, stage2);

  // Stage 4: 4-Factor Fairness & Bias Detection
  const cohort = await repository.listAnalyses(100);
  const stage4 = runStage4FairnessAudit(
    stage1.normalizedInput,
    stage3.finalRiskScore,
    cohort
  );

  const record: LoanAnalysisRecord = {
    id: randomUUID(),
    documentId: stage1.normalizedInput.documentId,
    inputSha256: stage1.inputSha256,
    applicantName: stage1.normalizedInput.applicantName,
    loanPurpose: stage1.normalizedInput.loanPurpose,
    loanAmount: stage1.normalizedInput.loanAmount,
    annualIncome: stage1.normalizedInput.annualIncome,
    creditScore: stage1.normalizedInput.creditScore,
    dtiRatio: stage1.normalizedInput.dtiRatio,
    employmentYears: stage1.normalizedInput.employmentYears,
    demographics: stage1.normalizedInput.demographics,
    ruleScore: stage2.ruleScore,
    aiAdjustment: stage3.boundedAdjustment,
    finalRiskScore: stage3.finalRiskScore,
    decision: stage3.decision,
    fairnessScore: stage4.fairnessScore,
    biasFlagged: stage4.biasFlagged,
    stageBreakdown: {
      stage1,
      stage2,
      stage3,
      stage4,
    },
    fairnessReport: stage4,
    modelUsed: stage3.modelUsed,
    cacheHit: false,
    processingMs: Math.max(1, Date.now() - startedAt),
    createdAt: new Date().toISOString(),
  };

  await repository.saveAnalysis(record);

  await repository.appendAuditLog({
    eventType: "ANALYSIS_EXECUTED",
    actor,
    resourceType: "analysis",
    resourceId: record.id,
    sha256Digest: record.inputSha256,
    metadata: {
      applicantName: record.applicantName,
      decision: record.decision,
      finalRiskScore: record.finalRiskScore,
      aiAdjustment: record.aiAdjustment,
      fairnessScore: record.fairnessScore,
    },
  });

  if (record.biasFlagged) {
    await repository.appendAuditLog({
      eventType: "BIAS_ALERT_TRIGGERED",
      actor: "fairness-layer",
      resourceType: "analysis",
      resourceId: record.id,
      sha256Digest: record.inputSha256,
      metadata: {
        flaggedDimensions: stage4.flaggedDimensions,
        fairnessScore: stage4.fairnessScore,
      },
    });
  }

  return record;
}

const DEMO_APPLICATIONS: LoanApplicationInput[] = [
  {
    applicantName: "Elena Vance",
    loanPurpose: "Home Renovation",
    loanAmount: 32000,
    annualIncome: 128000,
    creditScore: 785,
    dtiRatio: 18,
    employmentYears: 7,
    recentDelinquencies: 0,
    collateralValue: 50000,
    notes: "Verified liquid cash reserves covering 14 months of debt service.",
    demographics: {
      ageGroup: "26-40",
      gender: "Female",
      ethnicity: "Group A",
      geographicRegion: "Metro Prime",
    },
  },
  {
    applicantName: "Marcus Sterling",
    loanPurpose: "Small Business Expansion",
    loanAmount: 65000,
    annualIncome: 92000,
    creditScore: 685,
    dtiRatio: 39,
    employmentYears: 3.5,
    recentDelinquencies: 0,
    collateralValue: 30000,
    notes: "Consistent quarterly revenue; variable income seasonality noted.",
    demographics: {
      ageGroup: "41-60",
      gender: "Male",
      ethnicity: "Group B",
      geographicRegion: "Suburban",
    },
  },
  {
    applicantName: "Amina Patel",
    loanPurpose: "Medical & Debt Consolidation",
    loanAmount: 42000,
    annualIncome: 58000,
    creditScore: 642,
    dtiRatio: 44,
    employmentYears: 2.2,
    recentDelinquencies: 1,
    collateralValue: 0,
    notes: "Applicant resides in Emerging Zip; verified co-signer support available.",
    demographics: {
      ageGroup: "18-25",
      gender: "Female",
      ethnicity: "Group C",
      geographicRegion: "Emerging Zip",
    },
  },
  {
    applicantName: "Derek Thornton",
    loanPurpose: "Personal Unsecured Loan",
    loanAmount: 55000,
    annualIncome: 46000,
    creditScore: 540,
    dtiRatio: 56,
    employmentYears: 0.8,
    recentDelinquencies: 2,
    collateralValue: 0,
    notes: "Multiple overdrafts and recent employment gap in intake statements.",
    demographics: {
      ageGroup: "60+",
      gender: "Male",
      ethnicity: "Group D",
      geographicRegion: "Rural",
    },
  },
];

export async function ensureSeededPortfolio(): Promise<void> {
  if (await repository.isSeeded()) return;
  for (const app of DEMO_APPLICATIONS) {
    await executeRiskPipeline(app, { actor: "seed-initializer" });
  }
  repository.markSeeded();
}

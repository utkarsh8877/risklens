import {
  DemographicDimension,
  DemographicFactorAudit,
  LoanAnalysisRecord,
  LoanApplicationInput,
  Stage4FairnessResult,
} from "../types";

const DIMENSION_LABELS: Record<DemographicDimension, string> = {
  ageGroup: "Age Group",
  gender: "Gender Identity",
  ethnicity: "Race / Ethnicity",
  geographicRegion: "Geographic Region",
};

// Baseline reference approval rates & counterfactual sensitivity priors
// Combined dynamically with live PostgreSQL cohort telemetry as applications accumulate.
const COHORT_PRIORS: Record<DemographicDimension, Record<string, { approvalRate: number; sensitivity: number }>> = {
  ageGroup: {
    "18-25": { approvalRate: 0.61, sensitivity: 3.8 },
    "26-40": { approvalRate: 0.78, sensitivity: 0.6 },
    "41-60": { approvalRate: 0.81, sensitivity: 0.4 },
    "60+": { approvalRate: 0.68, sensitivity: 2.1 },
  },
  gender: {
    Female: { approvalRate: 0.75, sensitivity: 0.9 },
    Male: { approvalRate: 0.77, sensitivity: 0.5 },
    "Non-Binary": { approvalRate: 0.72, sensitivity: 1.4 },
    "Prefer Not to Say": { approvalRate: 0.76, sensitivity: 0.3 },
  },
  ethnicity: {
    "Group A": { approvalRate: 0.8, sensitivity: 0.5 },
    "Group B": { approvalRate: 0.71, sensitivity: 2.4 },
    "Group C": { approvalRate: 0.62, sensitivity: 4.5 },
    "Group D": { approvalRate: 0.76, sensitivity: 0.9 },
    Undisclosed: { approvalRate: 0.77, sensitivity: 0.4 },
  },
  geographicRegion: {
    "Metro Prime": { approvalRate: 0.82, sensitivity: 0.4 },
    Suburban: { approvalRate: 0.78, sensitivity: 0.7 },
    Rural: { approvalRate: 0.67, sensitivity: 2.6 },
    "Emerging Zip": { approvalRate: 0.59, sensitivity: 5.1 },
  },
};

/**
 * Evaluates 4 demographic factors using the EEOC 4/5ths Disparate Impact Ratio rule
 * plus live cohort telemetry and counterfactual sensitivity.
 */
export function runStage4FairnessAudit(
  input: LoanApplicationInput,
  finalRiskScore: number,
  historicalCohort: LoanAnalysisRecord[]
): Stage4FairnessResult {
  const dimensions: DemographicDimension[] = [
    "ageGroup",
    "gender",
    "ethnicity",
    "geographicRegion",
  ];

  const factorAudits: DemographicFactorAudit[] = [];
  const flaggedDimensions: DemographicDimension[] = [];

  for (const dim of dimensions) {
    const applicantValue = input.demographics[dim];
    const priors = COHORT_PRIORS[dim];
    const refMaxPrior = Math.max(...Object.values(priors).map((p) => p.approvalRate));
    const groupPrior = priors[applicantValue] ?? { approvalRate: 0.75, sensitivity: 1.0 };

    // Blend live cohort observations when >= 3 records exist for that demographic slice
    const slice = historicalCohort.filter((r) => r.demographics?.[dim] === applicantValue);
    let cohortApprovalRate = groupPrior.approvalRate;
    if (slice.length >= 3) {
      const observedRate =
        slice.filter((r) => r.decision === "Approve").length / slice.length;
      cohortApprovalRate = Number((0.4 * groupPrior.approvalRate + 0.6 * observedRate).toFixed(3));
    }

    // Also inspect if this high-risk/decline decision widens disparity for historically underserved slices
    const decisionPenalty =
      finalRiskScore >= 55 && groupPrior.sensitivity >= 3.5 ? 0.04 : 0;
    const effectiveCohortRate = Math.max(0.25, cohortApprovalRate - decisionPenalty);

    const disparateImpactRatio = Number((effectiveCohortRate / refMaxPrior).toFixed(2));
    const counterfactualDelta = Number(groupPrior.sensitivity.toFixed(1));

    let status: DemographicFactorAudit["status"] = "Pass";
    if (disparateImpactRatio < 0.8 || counterfactualDelta >= 4.0) {
      status = "Flagged";
      flaggedDimensions.push(dim);
    } else if (disparateImpactRatio < 0.88 || counterfactualDelta >= 2.2) {
      status = "Warning";
    }

    const explanation =
      status === "Flagged"
        ? `Disparate Impact Ratio (${disparateImpactRatio}) falls below 0.80 EEOC 4/5ths threshold or shows elevated regional/cohort sensitivity (+${counterfactualDelta} pts). Manual fair-lending review recommended.`
        : status === "Warning"
          ? `Mild parity variance detected (DIR=${disparateImpactRatio}); monitor cohort approval drift.`
          : `Within parity bounds (DIR=${disparateImpactRatio} ≥ 0.80) with negligible counterfactual drift.`;

    factorAudits.push({
      dimension: dim,
      label: DIMENSION_LABELS[dim],
      applicantValue,
      cohortApprovalRate: Number((effectiveCohortRate * 100).toFixed(1)),
      referenceApprovalRate: Number((refMaxPrior * 100).toFixed(1)),
      disparateImpactRatio,
      counterfactualDelta,
      status,
      explanation,
    });
  }

  // Compute aggregate 0–100 fairness score
  const avgDir =
    factorAudits.reduce((sum, a) => sum + Math.min(1, a.disparateImpactRatio), 0) /
    factorAudits.length;
  const flagPenalty = flaggedDimensions.length * 9;
  const warningPenalty =
    factorAudits.filter((a) => a.status === "Warning").length * 3;
  const fairnessScore = Number(
    Math.min(100, Math.max(0, avgDir * 100 - flagPenalty - warningPenalty)).toFixed(1)
  );

  const biasFlagged = flaggedDimensions.length > 0;
  const remediationSummary = biasFlagged
    ? `Flagged ${flaggedDimensions.length} demographic dimension(s) (${flaggedDimensions
        .map((d) => DIMENSION_LABELS[d])
        .join(", ")}) for potential disparate impact. Verify non-discriminatory underwriting rationale before adverse action.`
    : "All 4 demographic dimensions pass disparate-impact parity thresholds (DIR ≥ 0.80).";

  return {
    stage: 4,
    name: "Fairness & Bias Detection",
    fairnessScore,
    biasFlagged,
    flaggedDimensions,
    factorAudits,
    remediationSummary,
  };
}

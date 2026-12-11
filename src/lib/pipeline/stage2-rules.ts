import { DecisionTier, LoanApplicationInput, RuleFactorDetail, Stage2RuleResult } from "../types";

export function mapScoreToDecision(score: number): DecisionTier {
  if (score <= 35) return "Approve";
  if (score <= 69) return "Review";
  return "Decline";
}

/**
 * Deterministic rule-based baseline scorer producing a 0–100 risk score
 * (0 = lowest credit risk, 100 = highest credit risk).
 */
export function runStage2RuleEngine(input: LoanApplicationInput): Stage2RuleResult {
  const factors: RuleFactorDetail[] = [];

  // 1. Credit Score (Weight: 35%)
  const normalizedCreditRisk = Math.min(
    100,
    Math.max(0, ((850 - input.creditScore) / (850 - 300)) * 100)
  );
  factors.push({
    factor: "Credit Score Band",
    weight: 0.35,
    rawValue: `${input.creditScore} FICO`,
    riskContribution: Number((normalizedCreditRisk * 0.35).toFixed(2)),
    rationale:
      input.creditScore >= 740
        ? "Prime credit tier minimizes historical default likelihood."
        : input.creditScore >= 660
          ? "Near-prime bureau tier requires moderate risk weighting."
          : "Subprime credit tier carries elevated default probability.",
  });

  // 2. Debt-to-Income Ratio (Weight: 25%)
  const dtiRisk = Math.min(100, Math.max(0, (input.dtiRatio / 60) * 100));
  factors.push({
    factor: "Debt-to-Income (DTI)",
    weight: 0.25,
    rawValue: `${input.dtiRatio.toFixed(1)}%`,
    riskContribution: Number((dtiRisk * 0.25).toFixed(2)),
    rationale:
      input.dtiRatio <= 28
        ? "Healthy debt servicing headroom below 28% threshold."
        : input.dtiRatio <= 43
          ? "Moderate leverage within qualified mortgage DTI corridor."
          : "High debt burden (>43%) strains monthly repayment capacity.",
  });

  // 3. Loan-to-Income Ratio (Weight: 20%)
  const lti = input.loanAmount / Math.max(1, input.annualIncome);
  const ltiRisk = Math.min(100, Math.max(0, (lti / 1.2) * 100));
  factors.push({
    factor: "Loan-to-Income (LTI)",
    weight: 0.2,
    rawValue: `${lti.toFixed(2)}x`,
    riskContribution: Number((ltiRisk * 0.2).toFixed(2)),
    rationale:
      lti <= 0.35
        ? "Conservative principal relative to gross annual income."
        : "Elevated principal exposure relative to annual earnings.",
  });

  // 4. Employment Tenure (Weight: 10%)
  const tenureRisk =
    input.employmentYears >= 5
      ? 10
      : input.employmentYears >= 2
        ? 35
        : input.employmentYears >= 1
          ? 65
          : 90;
  factors.push({
    factor: "Employment Stability",
    weight: 0.1,
    rawValue: `${input.employmentYears.toFixed(1)} yrs`,
    riskContribution: Number((tenureRisk * 0.1).toFixed(2)),
    rationale:
      input.employmentYears >= 2
        ? "Consistent income continuity verified across multi-year tenure."
        : "Limited job tenure (<2 yrs) increases income disruption risk.",
  });

  // 5. Bureau Delinquencies (Weight: 10%)
  const delinquencies = input.recentDelinquencies ?? 0;
  const delinqRisk = Math.min(100, delinquencies * 40);
  factors.push({
    factor: "Recent Delinquencies",
    weight: 0.1,
    rawValue: `${delinquencies} event(s)`,
    riskContribution: Number((delinqRisk * 0.1).toFixed(2)),
    rationale:
      delinquencies === 0
        ? "Clean recent payment record with zero 30+ day delinquencies."
        : "Recent missed payments weigh directly on underwriting risk.",
  });

  const rawRuleSum = factors.reduce((sum, f) => sum + f.riskContribution, 0);
  const ruleScore = Number(Math.min(100, Math.max(0, rawRuleSum)).toFixed(2));

  return {
    stage: 2,
    name: "Rule-Based Risk Scoring",
    ruleScore,
    preliminaryDecision: mapScoreToDecision(ruleScore),
    factors,
  };
}

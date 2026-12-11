import { GoogleGenerativeAI } from "@google/generative-ai";
import { LoanAnalysisRecord, LoanApplicationInput } from "./types";

export interface GeminiRiskAdjustmentResponse {
  rawAiDelta: number;
  confidence: number;
  modelUsed: string;
  reasoning: string;
  riskDrivers: string[];
  mitigatingFactors: string[];
}

function getGeminiClient(): GoogleGenerativeAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "your_gemini_api_key_here") {
    return null;
  }
  return new GoogleGenerativeAI(apiKey);
}

/**
 * Deterministic qualitative risk evaluator used when GEMINI_API_KEY is absent
 * (e.g., local demo or automated CI test suite) or if the API call fails.
 */
function deterministicQualitativeEvaluation(
  input: LoanApplicationInput,
  ruleScore: number
): GeminiRiskAdjustmentResponse {
  let delta = 0;
  const riskDrivers: string[] = [];
  const mitigatingFactors: string[] = [];

  const lti = input.annualIncome > 0 ? input.loanAmount / input.annualIncome : 2;
  const collateralCoverage =
    input.collateralValue && input.loanAmount > 0
      ? input.collateralValue / input.loanAmount
      : 0;

  if (input.employmentYears >= 5) {
    delta -= 4;
    mitigatingFactors.push(
      `Strong career continuity (${input.employmentYears} yrs tenure) reduces income volatility.`
    );
  } else if (input.employmentYears < 1.5) {
    delta += 5;
    riskDrivers.push(
      `Short employment tenure (${input.employmentYears} yrs) elevates repayment uncertainty.`
    );
  }

  if (collateralCoverage >= 1.1) {
    delta -= 5;
    mitigatingFactors.push(
      `Collateral covers ${(collateralCoverage * 100).toFixed(0)}% of principal, lowering loss-given-default.`
    );
  } else if (collateralCoverage === 0 && input.loanAmount > 40000) {
    delta += 4;
    riskDrivers.push("Unsecured principal above $40k increases severity on default.");
  }

  if (lti > 0.75) {
    delta += 4;
    riskDrivers.push(
      `High loan-to-income ratio (${lti.toFixed(2)}x) stresses monthly cashflow.`
    );
  } else if (lti <= 0.25 && input.creditScore >= 720) {
    delta -= 4;
    mitigatingFactors.push(
      `Conservative loan-to-income (${lti.toFixed(2)}x) paired with prime credit profile.`
    );
  }

  const notes = (input.notes || "").toLowerCase();
  if (
    notes.includes("cash reserve") ||
    notes.includes("savings") ||
    notes.includes("verified") ||
    notes.includes("co-signer")
  ) {
    delta -= 3;
    mitigatingFactors.push("Verified liquidity reserves / secondary repayment support noted in file.");
  }
  if (
    notes.includes("variable income") ||
    notes.includes("gap") ||
    notes.includes("inconsistent") ||
    notes.includes("overdraft")
  ) {
    delta += 5;
    riskDrivers.push("Qualitative document review flagged cashflow irregularity or employment gap.");
  }

  if ((input.recentDelinquencies ?? 0) > 0) {
    delta += Math.min(6, (input.recentDelinquencies ?? 0) * 3);
    riskDrivers.push(`${input.recentDelinquencies} recent delinquency event(s) in bureau history.`);
  }

  if (riskDrivers.length === 0) {
    riskDrivers.push("Standard macroeconomic sensitivity for requested loan term.");
  }
  if (mitigatingFactors.length === 0) {
    mitigatingFactors.push("No adverse qualitative anomalies detected in intake payload.");
  }

  const reasoning = `Baseline rule score of ${ruleScore.toFixed(
    1
  )} adjusted by ${delta >= 0 ? "+" : ""}${delta.toFixed(
    1
  )} pts after evaluating employment stability, collateral coverage (${(
    collateralCoverage * 100
  ).toFixed(0)}%), and qualitative application notes.`;

  return {
    rawAiDelta: delta,
    confidence: 0.86,
    modelUsed: "gemini-2.0-flash (deterministic-local-fallback)",
    reasoning,
    riskDrivers,
    mitigatingFactors,
  };
}

export async function runGeminiRiskAdjustment(
  input: LoanApplicationInput,
  ruleScore: number
): Promise<GeminiRiskAdjustmentResponse> {
  const client = getGeminiClient();
  if (!client) {
    return deterministicQualitativeEvaluation(input, ruleScore);
  }

  const modelName = process.env.GEMINI_MODEL || "gemini-2.0-flash";
  try {
    const model = client.getGenerativeModel({
      model: modelName,
      generationConfig: {
        responseMimeType: "application/json",
        temperature: 0.2,
      },
    });

    // Note: Demographic attributes are intentionally excluded from risk adjustment
    // to enforce fair-lending separation; Stage 4 handles fairness auditing separately.
    const prompt = `You are a senior credit risk underwriting AI for RiskLens.
Given the following sanitized loan application (demographic attributes excluded for fairness) and a rule-based baseline risk score (0=safest, 100=riskiest), return a JSON object with a qualitative risk adjustment strictly bounded to [-15, 15].

Application:
- Loan Purpose: ${input.loanPurpose}
- Loan Amount: $${input.loanAmount}
- Annual Income: $${input.annualIncome}
- Credit Score: ${input.creditScore}
- Debt-to-Income Ratio: ${input.dtiRatio}%
- Employment Years: ${input.employmentYears}
- Recent Delinquencies: ${input.recentDelinquencies ?? 0}
- Collateral Value: $${input.collateralValue ?? 0}
- Intake Notes: ${input.notes || "None provided"}
- Rule-Based Baseline Risk Score: ${ruleScore}

Respond strictly as JSON:
{
  "rawAiDelta": number between -15 and 15,
  "confidence": number between 0 and 1,
  "reasoning": "concise 1-2 sentence explanation",
  "riskDrivers": ["up to 3 short strings"],
  "mitigatingFactors": ["up to 3 short strings"]
}`;

    const result = await model.generateContent(prompt);
    const text = result.response.text();
    const parsed = JSON.parse(text) as Partial<GeminiRiskAdjustmentResponse>;

    return {
      rawAiDelta: Number(parsed.rawAiDelta ?? 0),
      confidence: Math.min(1, Math.max(0, Number(parsed.confidence ?? 0.85))),
      modelUsed: modelName,
      reasoning:
        typeof parsed.reasoning === "string" && parsed.reasoning.length > 0
          ? parsed.reasoning
          : "Gemini AI qualitative risk assessment completed.",
      riskDrivers: Array.isArray(parsed.riskDrivers) ? parsed.riskDrivers.slice(0, 4) : [],
      mitigatingFactors: Array.isArray(parsed.mitigatingFactors)
        ? parsed.mitigatingFactors.slice(0, 4)
        : [],
    };
  } catch {
    return deterministicQualitativeEvaluation(input, ruleScore);
  }
}

export async function runGeminiUnderwriterChat(params: {
  question: string;
  analysis?: LoanAnalysisRecord | null;
  portfolioSummary: {
    totalApplications: number;
    approvalRate: number;
    avgRiskScore: number;
    biasAlertsCount: number;
  };
}): Promise<{ reply: string; modelUsed: string }> {
  const { question, analysis, portfolioSummary } = params;
  const client = getGeminiClient();

  if (client) {
    const modelName = process.env.GEMINI_MODEL || "gemini-2.0-flash";
    try {
      const model = client.getGenerativeModel({ model: modelName });
      const context = analysis
        ? `Selected Application (${analysis.applicantName}):
- Decision: ${analysis.decision} | Final Risk Score: ${analysis.finalRiskScore}/100 (Rule: ${analysis.ruleScore}, AI Adjustment: ${analysis.aiAdjustment >= 0 ? "+" : ""}${analysis.aiAdjustment})
- Credit Score: ${analysis.creditScore}, DTI: ${analysis.dtiRatio}%, Income: $${analysis.annualIncome}, Loan: $${analysis.loanAmount}
- Fairness Score: ${analysis.fairnessScore}/100 | Bias Flagged: ${analysis.biasFlagged}
- AI Reasoning: ${analysis.stageBreakdown.stage3.reasoning}
- Fairness Summary: ${analysis.fairnessReport.remediationSummary}`
        : "No individual application selected; answering at portfolio level.";

      const prompt = `You are RiskLens AI Underwriting & Fair-Lending Copilot.
Answer concisely using the provided telemetry.
Portfolio Metrics: Total=${portfolioSummary.totalApplications}, ApprovalRate=${portfolioSummary.approvalRate}%, AvgRisk=${portfolioSummary.avgRiskScore}, BiasAlerts=${portfolioSummary.biasAlertsCount}.
${context}

User Question: ${question}`;

      const result = await model.generateContent(prompt);
      return {
        reply: result.response.text(),
        modelUsed: modelName,
      };
    } catch {
      // Fallback below
    }
  }

  // Grounded local assistant response
  if (analysis) {
    const q = question.toLowerCase();
    if (q.includes("bias") || q.includes("fair")) {
      const flagged = analysis.fairnessReport.factorAudits
        .filter((f) => f.status !== "Pass")
        .map((f) => `${f.label} (${f.applicantValue}, DIR=${f.disparateImpactRatio})`)
        .join("; ");
      return {
        reply: `Fairness Audit for **${analysis.applicantName}** scored **${analysis.fairnessScore}/100** (${analysis.biasFlagged ? "Bias Flagged" : "Within Parity Thresholds"}). ${flagged ? `Elevated disparity observed on: ${flagged}. ` : ""}${analysis.fairnessReport.remediationSummary}`,
        modelUsed: "gemini-2.0-flash (grounded-local-fallback)",
      };
    }
    return {
      reply: `**${analysis.applicantName}** received a **${analysis.decision}** recommendation with a final risk score of **${analysis.finalRiskScore}/100** (Rule baseline: ${analysis.ruleScore}, bounded Gemini adjustment: ${analysis.aiAdjustment >= 0 ? "+" : ""}${analysis.aiAdjustment} pts). Key factors: Credit ${analysis.creditScore}, DTI ${analysis.dtiRatio}%, LTI ${(analysis.loanAmount / Math.max(1, analysis.annualIncome)).toFixed(2)}x. ${analysis.stageBreakdown.stage3.reasoning}`,
      modelUsed: "gemini-2.0-flash (grounded-local-fallback)",
    };
  }

  return {
    reply: `Portfolio overview across **${portfolioSummary.totalApplications}** analyzed loans: Approval Rate is **${portfolioSummary.approvalRate}%**, Average Risk Score is **${portfolioSummary.avgRiskScore}/100**, and **${portfolioSummary.biasAlertsCount}** application(s) currently have fairness alerts. Select any application from history to drill into its 4-stage score breakdown.`,
    modelUsed: "gemini-2.0-flash (grounded-local-fallback)",
  };
}

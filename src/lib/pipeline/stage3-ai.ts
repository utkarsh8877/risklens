import { runGeminiRiskAdjustment } from "../gemini";
import { LoanApplicationInput, Stage2RuleResult, Stage3AiResult } from "../types";
import { mapScoreToDecision } from "./stage2-rules";

export const MAX_AI_ADJUSTMENT = 15;

export function clampAiAdjustment(rawDelta: number): number {
  if (!Number.isFinite(rawDelta)) return 0;
  return Number(Math.min(MAX_AI_ADJUSTMENT, Math.max(-MAX_AI_ADJUSTMENT, rawDelta)).toFixed(2));
}

export async function runStage3BoundedAi(
  input: LoanApplicationInput,
  stage2: Stage2RuleResult
): Promise<Stage3AiResult> {
  const aiResponse = await runGeminiRiskAdjustment(input, stage2.ruleScore);
  const boundedAdjustment = clampAiAdjustment(aiResponse.rawAiDelta);
  const finalRiskScore = Number(
    Math.min(100, Math.max(0, stage2.ruleScore + boundedAdjustment)).toFixed(2)
  );

  return {
    stage: 3,
    name: "Bounded Gemini AI Adjustment",
    rawAiDelta: Number(aiResponse.rawAiDelta.toFixed(2)),
    boundedAdjustment,
    finalRiskScore,
    decision: mapScoreToDecision(finalRiskScore),
    confidence: aiResponse.confidence,
    modelUsed: aiResponse.modelUsed,
    reasoning: aiResponse.reasoning,
    riskDrivers: aiResponse.riskDrivers,
    mitigatingFactors: aiResponse.mitigatingFactors,
  };
}

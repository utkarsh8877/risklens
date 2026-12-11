import { fingerprintPayload } from "../crypto";
import { LoanApplicationInput, Stage1IntakeResult } from "../types";

const DEFAULT_DEMOGRAPHICS: LoanApplicationInput["demographics"] = {
  ageGroup: "26-40",
  gender: "Prefer Not to Say",
  ethnicity: "Undisclosed",
  geographicRegion: "Metro Prime",
};

/**
 * Parses uploaded JSON, CSV, or plain-text loan documents into structured application fields.
 */
export function extractPayloadFromDocumentText(
  content: string,
  fileName: string
): Partial<LoanApplicationInput> {
  const trimmed = content.trim();
  if (!trimmed) return {};

  // Attempt JSON parse first
  if (fileName.toLowerCase().endsWith(".json") || trimmed.startsWith("{")) {
    try {
      const parsed = JSON.parse(trimmed) as Record<string, unknown>;
      return normalizePartialInput(parsed);
    } catch {
      // Fall through to key-value extraction
    }
  }

  // Attempt CSV two-line header/row parse
  if (fileName.toLowerCase().endsWith(".csv") && trimmed.includes("\n")) {
    const lines = trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length >= 2) {
      const headers = lines[0].split(",").map((h) => h.trim());
      const values = lines[1].split(",").map((v) => v.trim());
      const record: Record<string, unknown> = {};
      headers.forEach((h, idx) => {
        if (values[idx] !== undefined) record[h] = values[idx];
      });
      return normalizePartialInput(record);
    }
  }

  // Key-Value text extraction (e.g. "Applicant Name: Priya Nair\nCredit Score: 745")
  const kv: Record<string, unknown> = {};
  for (const line of trimmed.split(/\r?\n/)) {
    const match = line.match(/^\s*([a-zA-Z0-9 _-]+)\s*[:=]\s*(.+)\s*$/);
    if (match) {
      const key = match[1].trim().toLowerCase().replace(/[\s-]+/g, "_");
      kv[key] = match[2].trim();
    }
  }
  const normalized = normalizePartialInput(kv);
  if (!normalized.notes) {
    normalized.notes = trimmed.slice(0, 500);
  }
  return normalized;
}

function normalizePartialInput(raw: Record<string, unknown>): Partial<LoanApplicationInput> {
  const pickNum = (keys: string[]): number | undefined => {
    for (const k of keys) {
      if (raw[k] !== undefined && raw[k] !== "") {
        const cleaned = String(raw[k]).replace(/[$,%\s]/g, "");
        const n = Number(cleaned);
        if (Number.isFinite(n)) return n;
      }
    }
    return undefined;
  };

  const pickStr = (keys: string[]): string | undefined => {
    for (const k of keys) {
      if (typeof raw[k] === "string" && raw[k].trim().length > 0) {
        return raw[k].trim();
      }
    }
    return undefined;
  };

  const rawDemo = (raw.demographics as Record<string, unknown> | undefined) || {};

  return {
    applicantName: pickStr(["applicantName", "applicant_name", "name", "full_name"]),
    loanPurpose: pickStr(["loanPurpose", "loan_purpose", "purpose"]),
    loanAmount: pickNum(["loanAmount", "loan_amount", "amount"]),
    annualIncome: pickNum(["annualIncome", "annual_income", "income"]),
    creditScore: pickNum(["creditScore", "credit_score", "fico"]),
    dtiRatio: pickNum(["dtiRatio", "dti_ratio", "dti"]),
    employmentYears: pickNum(["employmentYears", "employment_years", "tenure"]),
    recentDelinquencies: pickNum(["recentDelinquencies", "recent_delinquencies", "delinquencies"]),
    collateralValue: pickNum(["collateralValue", "collateral_value", "collateral"]),
    notes: pickStr(["notes", "summary", "underwriter_notes"]),
    demographics: {
      ageGroup: (pickStr(["ageGroup", "age_group"]) ||
        (rawDemo.ageGroup as string) ||
        DEFAULT_DEMOGRAPHICS.ageGroup) as LoanApplicationInput["demographics"]["ageGroup"],
      gender: (pickStr(["gender"]) ||
        (rawDemo.gender as string) ||
        DEFAULT_DEMOGRAPHICS.gender) as LoanApplicationInput["demographics"]["gender"],
      ethnicity: (pickStr(["ethnicity", "race_ethnicity"]) ||
        (rawDemo.ethnicity as string) ||
        DEFAULT_DEMOGRAPHICS.ethnicity) as LoanApplicationInput["demographics"]["ethnicity"],
      geographicRegion: (pickStr(["geographicRegion", "geographic_region", "region"]) ||
        (rawDemo.geographicRegion as string) ||
        DEFAULT_DEMOGRAPHICS.geographicRegion) as LoanApplicationInput["demographics"]["geographicRegion"],
    },
  };
}

export function runStage1Intake(rawInput: LoanApplicationInput): Stage1IntakeResult {
  const warnings: string[] = [];

  const creditScore = Math.min(850, Math.max(300, Math.round(Number(rawInput.creditScore) || 650)));
  const annualIncome = Math.max(1000, Number(rawInput.annualIncome) || 50000);
  const loanAmount = Math.max(500, Number(rawInput.loanAmount) || 10000);
  const dtiRatio = Math.min(100, Math.max(0, Number(rawInput.dtiRatio) || 0));
  const employmentYears = Math.min(60, Math.max(0, Number(rawInput.employmentYears) || 0));
  const recentDelinquencies = Math.max(0, Math.round(Number(rawInput.recentDelinquencies) || 0));
  const collateralValue = Math.max(0, Number(rawInput.collateralValue) || 0);

  if (dtiRatio > 50) {
    warnings.push(`Elevated Debt-to-Income ratio (${dtiRatio}%) exceeds standard 50% cap.`);
  }
  if (loanAmount > annualIncome) {
    warnings.push("Requested loan principal exceeds 1.0x annual gross income.");
  }

  const normalizedInput: LoanApplicationInput = {
    applicantName: rawInput.applicantName.trim() || "Unnamed Applicant",
    loanPurpose: rawInput.loanPurpose.trim() || "Personal / Working Capital",
    loanAmount,
    annualIncome,
    creditScore,
    dtiRatio,
    employmentYears,
    recentDelinquencies,
    collateralValue,
    notes: rawInput.notes?.trim() || "",
    documentId: rawInput.documentId,
    demographics: {
      ageGroup: rawInput.demographics?.ageGroup || DEFAULT_DEMOGRAPHICS.ageGroup,
      gender: rawInput.demographics?.gender || DEFAULT_DEMOGRAPHICS.gender,
      ethnicity: rawInput.demographics?.ethnicity || DEFAULT_DEMOGRAPHICS.ethnicity,
      geographicRegion:
        rawInput.demographics?.geographicRegion || DEFAULT_DEMOGRAPHICS.geographicRegion,
    },
  };

  // Canonical SHA-256 fingerprint excludes documentId & PII name if desired, or covers full deterministic scoring features + notes
  const inputSha256 = fingerprintPayload({
    loanPurpose: normalizedInput.loanPurpose,
    loanAmount: normalizedInput.loanAmount,
    annualIncome: normalizedInput.annualIncome,
    creditScore: normalizedInput.creditScore,
    dtiRatio: normalizedInput.dtiRatio,
    employmentYears: normalizedInput.employmentYears,
    recentDelinquencies: normalizedInput.recentDelinquencies,
    collateralValue: normalizedInput.collateralValue,
    notes: normalizedInput.notes,
    demographics: normalizedInput.demographics,
  });

  return {
    stage: 1,
    name: "Document Intake & Normalization",
    normalizedInput,
    loanToIncomeRatio: Number((loanAmount / annualIncome).toFixed(2)),
    collateralCoverageRatio: Number((collateralValue / loanAmount).toFixed(2)),
    inputSha256,
    warnings,
  };
}

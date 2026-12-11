export type DecisionTier = "Approve" | "Review" | "Decline";

export interface DemographicFactors {
  ageGroup: "18-25" | "26-40" | "41-60" | "60+";
  gender: "Female" | "Male" | "Non-Binary" | "Prefer Not to Say";
  ethnicity: "Group A" | "Group B" | "Group C" | "Group D" | "Undisclosed";
  geographicRegion: "Metro Prime" | "Suburban" | "Rural" | "Emerging Zip";
}

export interface LoanApplicationInput {
  applicantName: string;
  loanPurpose: string;
  loanAmount: number;
  annualIncome: number;
  creditScore: number;
  dtiRatio: number; // Debt-to-Income percentage 0-100
  employmentYears: number;
  recentDelinquencies?: number;
  collateralValue?: number;
  notes?: string;
  documentId?: string;
  demographics: DemographicFactors;
}

export interface RuleFactorDetail {
  factor: string;
  weight: number;
  rawValue: string;
  riskContribution: number; // 0-100 scaled contribution
  rationale: string;
}

export interface Stage1IntakeResult {
  stage: 1;
  name: "Document Intake & Normalization";
  normalizedInput: LoanApplicationInput;
  loanToIncomeRatio: number;
  collateralCoverageRatio: number;
  inputSha256: string;
  warnings: string[];
}

export interface Stage2RuleResult {
  stage: 2;
  name: "Rule-Based Risk Scoring";
  ruleScore: number; // 0-100 (higher = riskier)
  preliminaryDecision: DecisionTier;
  factors: RuleFactorDetail[];
}

export interface Stage3AiResult {
  stage: 3;
  name: "Bounded Gemini AI Adjustment";
  rawAiDelta: number;
  boundedAdjustment: number; // Strictly clamped to [-15, +15]
  finalRiskScore: number; // Clamped to [0, 100]
  decision: DecisionTier;
  confidence: number; // 0-1
  modelUsed: string;
  reasoning: string;
  riskDrivers: string[];
  mitigatingFactors: string[];
}

export type DemographicDimension =
  | "ageGroup"
  | "gender"
  | "ethnicity"
  | "geographicRegion";

export interface DemographicFactorAudit {
  dimension: DemographicDimension;
  label: string;
  applicantValue: string;
  cohortApprovalRate: number;
  referenceApprovalRate: number;
  disparateImpactRatio: number; // cohortRate / referenceRate (4/5ths rule < 0.80 flags bias)
  counterfactualDelta: number; // score sensitivity across group
  status: "Pass" | "Warning" | "Flagged";
  explanation: string;
}

export interface Stage4FairnessResult {
  stage: 4;
  name: "Fairness & Bias Detection";
  fairnessScore: number; // 0-100 (100 = maximally fair)
  biasFlagged: boolean;
  flaggedDimensions: DemographicDimension[];
  factorAudits: DemographicFactorAudit[];
  remediationSummary: string;
}

export interface PipelineBreakdown {
  stage1: Stage1IntakeResult;
  stage2: Stage2RuleResult;
  stage3: Stage3AiResult;
  stage4: Stage4FairnessResult;
}

export interface StoredDocument {
  id: string;
  sha256Hash: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  storagePath: string;
  isPrivate: boolean;
  extractedPayload: Partial<LoanApplicationInput>;
  rawPreview: string;
  createdAt: string;
}

export interface LoanAnalysisRecord {
  id: string;
  documentId?: string;
  inputSha256: string;
  applicantName: string;
  loanPurpose: string;
  loanAmount: number;
  annualIncome: number;
  creditScore: number;
  dtiRatio: number;
  employmentYears: number;
  demographics: DemographicFactors;
  ruleScore: number;
  aiAdjustment: number;
  finalRiskScore: number;
  decision: DecisionTier;
  fairnessScore: number;
  biasFlagged: boolean;
  stageBreakdown: PipelineBreakdown;
  fairnessReport: Stage4FairnessResult;
  modelUsed: string;
  cacheHit: boolean;
  processingMs: number;
  createdAt: string;
}

export interface AuditLogEntry {
  id: string;
  eventType:
    | "DOCUMENT_UPLOADED"
    | "ANALYSIS_EXECUTED"
    | "CACHE_HIT"
    | "BIAS_ALERT_TRIGGERED"
    | "AI_CHAT_QUERY"
    | "REPORT_EXPORTED";
  actor: string;
  resourceType: "document" | "analysis" | "chat" | "report";
  resourceId: string;
  sha256Digest?: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface ChatMessageRecord {
  id: string;
  analysisId?: string;
  role: "user" | "assistant";
  content: string;
  modelUsed?: string;
  createdAt: string;
}

export interface DashboardKpis {
  totalApplications: number;
  approvalRate: number;
  avgRiskScore: number;
  biasAlertsCount: number;
  cacheHitsCount: number;
  avgFairnessScore: number;
}

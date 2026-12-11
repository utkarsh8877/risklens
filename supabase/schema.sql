-- RiskLens PostgreSQL / Supabase Schema
-- Supports document intake, 4-stage AI risk analysis, SHA-256 caching,
-- 4-factor demographic fairness auditing, AI chat, and full audit logging.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Private Loan Documents (Supabase private bucket metadata + SHA-256 hash)
CREATE TABLE IF NOT EXISTS loan_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sha256_hash CHAR(64) NOT NULL,
  file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  file_size_bytes INTEGER NOT NULL CHECK (file_size_bytes >= 0),
  storage_path TEXT NOT NULL,
  extracted_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_private BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_loan_documents_sha256 ON loan_documents (sha256_hash);

-- 2. Loan Applications & 4-Stage Risk + Fairness Analysis Results
CREATE TABLE IF NOT EXISTS loan_analyses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID REFERENCES loan_documents(id) ON DELETE SET NULL,
  input_sha256 CHAR(64) NOT NULL,
  applicant_name TEXT NOT NULL,
  loan_purpose TEXT NOT NULL,
  loan_amount NUMERIC(14, 2) NOT NULL,
  annual_income NUMERIC(14, 2) NOT NULL,
  credit_score INTEGER NOT NULL CHECK (credit_score BETWEEN 300 AND 850),
  dti_ratio NUMERIC(5, 2) NOT NULL,
  employment_years NUMERIC(5, 2) NOT NULL,
  demographics JSONB NOT NULL,
  rule_score NUMERIC(5, 2) NOT NULL CHECK (rule_score BETWEEN 0 AND 100),
  ai_adjustment NUMERIC(5, 2) NOT NULL CHECK (ai_adjustment BETWEEN -15 AND 15),
  final_risk_score NUMERIC(5, 2) NOT NULL CHECK (final_risk_score BETWEEN 0 AND 100),
  decision TEXT NOT NULL CHECK (decision IN ('Approve', 'Review', 'Decline')),
  fairness_score NUMERIC(5, 2) NOT NULL CHECK (fairness_score BETWEEN 0 AND 100),
  bias_flagged BOOLEAN NOT NULL DEFAULT FALSE,
  stage_breakdown JSONB NOT NULL,
  fairness_report JSONB NOT NULL,
  model_used TEXT NOT NULL,
  cache_hit BOOLEAN NOT NULL DEFAULT FALSE,
  processing_ms INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_loan_analyses_sha256 ON loan_analyses (input_sha256);
CREATE INDEX IF NOT EXISTS idx_loan_analyses_decision ON loan_analyses (decision);
CREATE INDEX IF NOT EXISTS idx_loan_analyses_created_at ON loan_analyses (created_at DESC);

-- 3. SHA-256 AI Response Cache (eliminates redundant Gemini API calls)
CREATE TABLE IF NOT EXISTS ai_analysis_cache (
  sha256_hash CHAR(64) PRIMARY KEY,
  analysis_id UUID NOT NULL REFERENCES loan_analyses(id) ON DELETE CASCADE,
  hit_count INTEGER NOT NULL DEFAULT 0,
  last_hit_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. AI Underwriter Chat History
CREATE TABLE IF NOT EXISTS ai_chat_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  analysis_id UUID REFERENCES loan_analyses(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
  content TEXT NOT NULL,
  model_used TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ai_chat_analysis ON ai_chat_messages (analysis_id, created_at ASC);

-- 5. Immutable Audit Log
CREATE TABLE IF NOT EXISTS audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type TEXT NOT NULL,
  actor TEXT NOT NULL DEFAULT 'system',
  resource_type TEXT NOT NULL,
  resource_id TEXT NOT NULL,
  sha256_digest CHAR(64),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_event_type ON audit_logs (event_type);

-- Enable Row-Level Security (service role bypasses RLS; public anon access denied)
ALTER TABLE loan_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE loan_analyses ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_analysis_cache ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_chat_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

-- Private storage bucket setup for Supabase Storage
INSERT INTO storage.buckets (id, name, public)
VALUES ('loan-documents', 'loan-documents', false)
ON CONFLICT (id) DO NOTHING;

import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { randomUUID } from "crypto";
import fs from "fs";
import path from "path";
import {
  AuditLogEntry,
  ChatMessageRecord,
  DashboardKpis,
  LoanAnalysisRecord,
  StoredDocument,
} from "./types";

interface LocalStoreState {
  documents: StoredDocument[];
  analyses: LoanAnalysisRecord[];
  cache: Record<string, { analysisId: string; hitCount: number; lastHitAt: string | null }>;
  auditLogs: AuditLogEntry[];
  chatMessages: ChatMessageRecord[];
  seeded: boolean;
}

const DATA_DIR = path.join(process.cwd(), ".risklens-data");
const STORE_PATH = path.join(DATA_DIR, "store.json");
const PRIVATE_DOCS_DIR = path.join(DATA_DIR, "private-docs");

function isTestEnv(): boolean {
  return process.env.NODE_ENV === "test" || Boolean(process.env.VITEST);
}

function getSupabaseAdmin(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key || url.includes("your-project") || key.includes("your_supabase")) {
    return null;
  }
  return createClient(url, key, { auth: { persistSession: false } });
}

declare global {
  var __risklensStore: LocalStoreState | undefined;
}

function createEmptyStore(): LocalStoreState {
  return {
    documents: [],
    analyses: [],
    cache: {},
    auditLogs: [],
    chatMessages: [],
    seeded: false,
  };
}

function loadLocalStore(): LocalStoreState {
  if (globalThis.__risklensStore) {
    return globalThis.__risklensStore;
  }
  if (!isTestEnv() && fs.existsSync(STORE_PATH)) {
    try {
      const raw = fs.readFileSync(STORE_PATH, "utf-8");
      const parsed = JSON.parse(raw) as LocalStoreState;
      globalThis.__risklensStore = parsed;
      return parsed;
    } catch {
      // Fall back to fresh store if corrupted
    }
  }
  const fresh = createEmptyStore();
  globalThis.__risklensStore = fresh;
  return fresh;
}

function persistLocalStore(state: LocalStoreState): void {
  if (isTestEnv()) return;
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(STORE_PATH, JSON.stringify(state, null, 2), "utf-8");
  } catch {
    // Ignore disk persistence errors in read-only environments
  }
}

export function resetInMemoryStoreForTests(): void {
  globalThis.__risklensStore = createEmptyStore();
}

export class RiskLensRepository {
  private supabase: SupabaseClient | null;
  private bucket: string;

  constructor() {
    this.supabase = getSupabaseAdmin();
    this.bucket = process.env.PRIVATE_STORAGE_BUCKET || "loan-documents";
  }

  public getStorageBackend(): "supabase" | "local-store" {
    return this.supabase ? "supabase" : "local-store";
  }

  async savePrivateDocument(
    doc: Omit<StoredDocument, "id" | "createdAt">,
    rawBuffer?: Buffer
  ): Promise<StoredDocument> {
    const record: StoredDocument = {
      ...doc,
      id: randomUUID(),
      createdAt: new Date().toISOString(),
    };

    if (this.supabase) {
      if (rawBuffer) {
        await this.supabase.storage
          .from(this.bucket)
          .upload(record.storagePath, rawBuffer, {
            contentType: record.mimeType,
            upsert: true,
          });
      }
      await this.supabase.from("loan_documents").insert({
        id: record.id,
        sha256_hash: record.sha256Hash,
        file_name: record.fileName,
        mime_type: record.mimeType,
        file_size_bytes: record.fileSizeBytes,
        storage_path: record.storagePath,
        extracted_payload: record.extractedPayload,
        is_private: record.isPrivate,
        created_at: record.createdAt,
      });
      return record;
    }

    if (!isTestEnv() && rawBuffer) {
      try {
        fs.mkdirSync(PRIVATE_DOCS_DIR, { recursive: true });
        const safeName = path.basename(record.storagePath);
        fs.writeFileSync(path.join(PRIVATE_DOCS_DIR, safeName), rawBuffer);
      } catch {
        // Non-fatal in ephemeral environments
      }
    }

    const store = loadLocalStore();
    store.documents.unshift(record);
    persistLocalStore(store);
    return record;
  }

  async getDocumentById(id: string): Promise<StoredDocument | null> {
    if (this.supabase) {
      const { data } = await this.supabase
        .from("loan_documents")
        .select("*")
        .eq("id", id)
        .maybeSingle();
      if (!data) return null;
      return {
        id: data.id,
        sha256Hash: data.sha256_hash,
        fileName: data.file_name,
        mimeType: data.mime_type,
        fileSizeBytes: data.file_size_bytes,
        storagePath: data.storage_path,
        isPrivate: data.is_private,
        extractedPayload: data.extracted_payload,
        rawPreview: "",
        createdAt: data.created_at,
      };
    }
    const store = loadLocalStore();
    return store.documents.find((d) => d.id === id) ?? null;
  }

  async findCachedAnalysisBySha256(sha256: string): Promise<LoanAnalysisRecord | null> {
    if (this.supabase) {
      const { data: cacheRow } = await this.supabase
        .from("ai_analysis_cache")
        .select("analysis_id, hit_count")
        .eq("sha256_hash", sha256)
        .maybeSingle();
      if (!cacheRow) return null;

      await this.supabase
        .from("ai_analysis_cache")
        .update({
          hit_count: (cacheRow.hit_count || 0) + 1,
          last_hit_at: new Date().toISOString(),
        })
        .eq("sha256_hash", sha256);

      const { data: row } = await this.supabase
        .from("loan_analyses")
        .select("*")
        .eq("id", cacheRow.analysis_id)
        .maybeSingle();

      return row ? this.mapDbAnalysis(row, true) : null;
    }

    const store = loadLocalStore();
    const cached = store.cache[sha256];
    if (!cached) return null;

    cached.hitCount += 1;
    cached.lastHitAt = new Date().toISOString();
    const found = store.analyses.find((a) => a.id === cached.analysisId);
    if (!found) return null;
    persistLocalStore(store);
    return { ...found, cacheHit: true };
  }

  async saveAnalysis(record: LoanAnalysisRecord): Promise<LoanAnalysisRecord> {
    if (this.supabase) {
      await this.supabase.from("loan_analyses").insert({
        id: record.id,
        document_id: record.documentId ?? null,
        input_sha256: record.inputSha256,
        applicant_name: record.applicantName,
        loan_purpose: record.loanPurpose,
        loan_amount: record.loanAmount,
        annual_income: record.annualIncome,
        credit_score: record.creditScore,
        dti_ratio: record.dtiRatio,
        employment_years: record.employmentYears,
        demographics: record.demographics,
        rule_score: record.ruleScore,
        ai_adjustment: record.aiAdjustment,
        final_risk_score: record.finalRiskScore,
        decision: record.decision,
        fairness_score: record.fairnessScore,
        bias_flagged: record.biasFlagged,
        stage_breakdown: record.stageBreakdown,
        fairness_report: record.fairnessReport,
        model_used: record.modelUsed,
        cache_hit: record.cacheHit,
        processing_ms: record.processingMs,
        created_at: record.createdAt,
      });

      await this.supabase.from("ai_analysis_cache").upsert({
        sha256_hash: record.inputSha256,
        analysis_id: record.id,
        hit_count: 0,
        created_at: record.createdAt,
      });
      return record;
    }

    const store = loadLocalStore();
    store.analyses.unshift(record);
    store.cache[record.inputSha256] = {
      analysisId: record.id,
      hitCount: 0,
      lastHitAt: null,
    };
    persistLocalStore(store);
    return record;
  }

  async listAnalyses(limit = 50): Promise<LoanAnalysisRecord[]> {
    if (this.supabase) {
      const { data } = await this.supabase
        .from("loan_analyses")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(limit);
      return (data || []).map((row) => this.mapDbAnalysis(row, Boolean(row.cache_hit)));
    }
    const store = loadLocalStore();
    return store.analyses.slice(0, limit);
  }

  async getAnalysisById(id: string): Promise<LoanAnalysisRecord | null> {
    if (this.supabase) {
      const { data } = await this.supabase
        .from("loan_analyses")
        .select("*")
        .eq("id", id)
        .maybeSingle();
      return data ? this.mapDbAnalysis(data, Boolean(data.cache_hit)) : null;
    }
    const store = loadLocalStore();
    return store.analyses.find((a) => a.id === id) ?? null;
  }

  async appendAuditLog(
    entry: Omit<AuditLogEntry, "id" | "createdAt">
  ): Promise<AuditLogEntry> {
    const record: AuditLogEntry = {
      ...entry,
      id: randomUUID(),
      createdAt: new Date().toISOString(),
    };

    if (this.supabase) {
      await this.supabase.from("audit_logs").insert({
        id: record.id,
        event_type: record.eventType,
        actor: record.actor,
        resource_type: record.resourceType,
        resource_id: record.resourceId,
        sha256_digest: record.sha256Digest ?? null,
        metadata: record.metadata,
        created_at: record.createdAt,
      });
      return record;
    }

    const store = loadLocalStore();
    store.auditLogs.unshift(record);
    persistLocalStore(store);
    return record;
  }

  async listAuditLogs(limit = 50): Promise<AuditLogEntry[]> {
    if (this.supabase) {
      const { data } = await this.supabase
        .from("audit_logs")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(limit);
      return (data || []).map((row) => ({
        id: row.id,
        eventType: row.event_type,
        actor: row.actor,
        resourceType: row.resource_type,
        resourceId: row.resource_id,
        sha256Digest: row.sha256_digest ?? undefined,
        metadata: row.metadata || {},
        createdAt: row.created_at,
      }));
    }
    const store = loadLocalStore();
    return store.auditLogs.slice(0, limit);
  }

  async saveChatMessage(
    msg: Omit<ChatMessageRecord, "id" | "createdAt">
  ): Promise<ChatMessageRecord> {
    const record: ChatMessageRecord = {
      ...msg,
      id: randomUUID(),
      createdAt: new Date().toISOString(),
    };
    if (this.supabase) {
      await this.supabase.from("ai_chat_messages").insert({
        id: record.id,
        analysis_id: record.analysisId ?? null,
        role: record.role,
        content: record.content,
        model_used: record.modelUsed ?? null,
        created_at: record.createdAt,
      });
      return record;
    }
    const store = loadLocalStore();
    store.chatMessages.push(record);
    persistLocalStore(store);
    return record;
  }

  async listChatMessages(analysisId?: string): Promise<ChatMessageRecord[]> {
    if (this.supabase) {
      let q = this.supabase
        .from("ai_chat_messages")
        .select("*")
        .order("created_at", { ascending: true });
      if (analysisId) {
        q = q.eq("analysis_id", analysisId);
      }
      const { data } = await q.limit(50);
      return (data || []).map((row) => ({
        id: row.id,
        analysisId: row.analysis_id ?? undefined,
        role: row.role,
        content: row.content,
        modelUsed: row.model_used ?? undefined,
        createdAt: row.created_at,
      }));
    }
    const store = loadLocalStore();
    return store.chatMessages
      .filter((m) => (!analysisId ? true : m.analysisId === analysisId))
      .slice(-50);
  }

  async getKpis(): Promise<DashboardKpis> {
    const analyses = await this.listAnalyses(200);
    const total = analyses.length;
    if (total === 0) {
      return {
        totalApplications: 0,
        approvalRate: 0,
        avgRiskScore: 0,
        biasAlertsCount: 0,
        cacheHitsCount: 0,
        avgFairnessScore: 100,
      };
    }
    const approved = analyses.filter((a) => a.decision === "Approve").length;
    const avgRisk =
      analyses.reduce((sum, a) => sum + a.finalRiskScore, 0) / total;
    const avgFairness =
      analyses.reduce((sum, a) => sum + a.fairnessScore, 0) / total;
    const biasAlerts = analyses.filter((a) => a.biasFlagged).length;

    let cacheHits = 0;
    if (this.supabase) {
      const { data } = await this.supabase
        .from("ai_analysis_cache")
        .select("hit_count");
      cacheHits = (data || []).reduce((s, r) => s + (r.hit_count || 0), 0);
    } else {
      const store = loadLocalStore();
      cacheHits = Object.values(store.cache).reduce((s, c) => s + c.hitCount, 0);
    }

    return {
      totalApplications: total,
      approvalRate: Number(((approved / total) * 100).toFixed(1)),
      avgRiskScore: Number(avgRisk.toFixed(1)),
      biasAlertsCount: biasAlerts,
      cacheHitsCount: cacheHits,
      avgFairnessScore: Number(avgFairness.toFixed(1)),
    };
  }

  async isSeeded(): Promise<boolean> {
    if (this.supabase) {
      const { count } = await this.supabase
        .from("loan_analyses")
        .select("id", { count: "exact", head: true });
      return (count ?? 0) > 0;
    }
    const store = loadLocalStore();
    return store.seeded || store.analyses.length > 0;
  }

  markSeeded(): void {
    if (this.supabase) return;
    const store = loadLocalStore();
    store.seeded = true;
    persistLocalStore(store);
  }

  private mapDbAnalysis(row: Record<string, unknown>, cacheHit: boolean): LoanAnalysisRecord {
    return {
      id: String(row.id),
      documentId: row.document_id ? String(row.document_id) : undefined,
      inputSha256: String(row.input_sha256),
      applicantName: String(row.applicant_name),
      loanPurpose: String(row.loan_purpose),
      loanAmount: Number(row.loan_amount),
      annualIncome: Number(row.annual_income),
      creditScore: Number(row.credit_score),
      dtiRatio: Number(row.dti_ratio),
      employmentYears: Number(row.employment_years),
      demographics: row.demographics as LoanAnalysisRecord["demographics"],
      ruleScore: Number(row.rule_score),
      aiAdjustment: Number(row.ai_adjustment),
      finalRiskScore: Number(row.final_risk_score),
      decision: row.decision as LoanAnalysisRecord["decision"],
      fairnessScore: Number(row.fairness_score),
      biasFlagged: Boolean(row.bias_flagged),
      stageBreakdown: row.stage_breakdown as LoanAnalysisRecord["stageBreakdown"],
      fairnessReport: row.fairness_report as LoanAnalysisRecord["fairnessReport"],
      modelUsed: String(row.model_used),
      cacheHit,
      processingMs: Number(row.processing_ms || 0),
      createdAt: String(row.created_at),
    };
  }
}

export const repository = new RiskLensRepository();

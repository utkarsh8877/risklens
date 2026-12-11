"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ShieldCheck } from "lucide-react";
import { AiChatPanel } from "@/components/AiChatPanel";
import { AnalysisResultView } from "@/components/AnalysisResultView";
import { FairnessPanel } from "@/components/FairnessPanel";
import { HistoryAuditPanel } from "@/components/HistoryAuditPanel";
import { KpiGrid } from "@/components/KpiGrid";
import { PipelineStepper } from "@/components/PipelineStepper";
import { UploadPanel } from "@/components/UploadPanel";
import {
  AuditLogEntry,
  DashboardKpis,
  LoanAnalysisRecord,
  LoanApplicationInput,
} from "@/lib/types";

const EMPTY_KPIS: DashboardKpis = {
  totalApplications: 0,
  approvalRate: 0,
  avgRiskScore: 0,
  biasAlertsCount: 0,
  cacheHitsCount: 0,
  avgFairnessScore: 100,
};

export default function RiskLensDashboardPage() {
  const [kpis, setKpis] = useState<DashboardKpis>(EMPTY_KPIS);
  const [analyses, setAnalyses] = useState<LoanAnalysisRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [selected, setSelected] = useState<LoanAnalysisRecord | null>(null);
  const [storageBackend, setStorageBackend] = useState<string>("local-store");
  const [isRunning, setIsRunning] = useState(false);

  const loadPortfolio = useCallback(async () => {
    const [histRes, auditRes] = await Promise.all([
      fetch("/api/history"),
      fetch("/api/audit"),
    ]);
    if (histRes.ok) {
      const histJson = await histRes.json();
      setKpis(histJson.kpis || EMPTY_KPIS);
      setAnalyses(histJson.analyses || []);
      setStorageBackend(histJson.storageBackend || "local-store");
      setSelected((prev) => prev || histJson.analyses?.[0] || null);
    }
    if (auditRes.ok) {
      const auditJson = await auditRes.json();
      setAuditLogs(auditJson.logs || []);
    }
  }, []);

  useEffect(() => {
    void loadPortfolio();
  }, [loadPortfolio]);

  async function handleAnalyze(input: LoanApplicationInput) {
    setIsRunning(true);
    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      const json = await res.json();
      if (res.ok && json.analysis) {
        setSelected(json.analysis);
        await loadPortfolio();
      }
    } finally {
      setIsRunning(false);
    }
  }

  async function handleExportReport(analysis: LoanAnalysisRecord) {
    const reportPayload = {
      platform: "RiskLens AI Underwriting & Fairness Report",
      generatedAt: new Date().toISOString(),
      applicant: analysis.applicantName,
      decision: analysis.decision,
      riskScoring: {
        ruleBaseline: analysis.ruleScore,
        boundedAiAdjustment: analysis.aiAdjustment,
        finalRiskScore: analysis.finalRiskScore,
        modelUsed: analysis.modelUsed,
        inputSha256: analysis.inputSha256,
      },
      fairnessAudit: analysis.fairnessReport,
      stageBreakdown: analysis.stageBreakdown,
    };

    const blob = new Blob([JSON.stringify(reportPayload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `risklens-report-${analysis.applicantName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")}.json`;
    link.click();
    URL.revokeObjectURL(url);

    await fetch("/api/audit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        analysisId: analysis.id,
        format: "json",
        sha256Digest: analysis.inputSha256,
      }),
    });
    await loadPortfolio();
  }

  return (
    <div className="min-h-screen bg-[#090d16] text-slate-100">
      <header className="border-b border-slate-800/80 bg-slate-950/70 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-400">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-slate-100">
                RiskLens
              </h1>
              <p className="text-xs text-slate-400">
                AI-Powered Loan Risk &amp; 4-Factor Fairness Analysis Platform
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <span className="rounded-full border border-slate-700 bg-slate-900 px-3 py-1 text-slate-300">
              Backend:{" "}
              <strong className="text-emerald-400">
                {storageBackend === "supabase" ? "Supabase PostgreSQL" : "Local Store (PostgreSQL-ready)"}
              </strong>
            </span>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-6 py-6">
        <KpiGrid kpis={kpis} />

        <PipelineStepper analysis={selected} isRunning={isRunning} />

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-8">
            <UploadPanel onAnalyze={handleAnalyze} isRunning={isRunning} />
            {selected && (
              <>
                <AnalysisResultView
                  analysis={selected}
                  onExportReport={handleExportReport}
                />
                <FairnessPanel fairness={selected.fairnessReport} />
              </>
            )}
          </div>

          <div className="lg:col-span-4">
            <AiChatPanel selectedAnalysis={selected} />
          </div>
        </div>

        <HistoryAuditPanel
          analyses={analyses}
          auditLogs={auditLogs}
          selectedId={selected?.id}
          onSelect={(row) => setSelected(row)}
        />
      </main>
    </div>
  );
}

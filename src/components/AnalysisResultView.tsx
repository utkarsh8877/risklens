"use client";

import React from "react";
import { Download, Info, ShieldAlert, ShieldCheck, Sparkles } from "lucide-react";
import { LoanAnalysisRecord } from "@/lib/types";

interface AnalysisResultViewProps {
  analysis: LoanAnalysisRecord;
  onExportReport: (analysis: LoanAnalysisRecord) => Promise<void>;
}

export function AnalysisResultView({
  analysis,
  onExportReport,
}: AnalysisResultViewProps) {
  const decisionStyles =
    analysis.decision === "Approve"
      ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
      : analysis.decision === "Review"
        ? "border-amber-500/40 bg-amber-500/15 text-amber-300"
        : "border-rose-500/40 bg-rose-500/15 text-rose-300";

  const scoreColor =
    analysis.finalRiskScore <= 35
      ? "text-emerald-400"
      : analysis.finalRiskScore <= 69
        ? "text-amber-400"
        : "text-rose-400";

  const { stage2, stage3 } = analysis.stageBreakdown;

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
      {/* Header + 1-Click Report Export */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800 pb-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h3 className="text-base font-bold text-slate-100">
              {analysis.applicantName}
            </h3>
            <span
              className={`rounded-full border px-3 py-0.5 text-xs font-bold ${decisionStyles}`}
            >
              {analysis.decision}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-400">
            {analysis.loanPurpose} · ${analysis.loanAmount.toLocaleString()} requested ·{" "}
            {analysis.creditScore} FICO · {analysis.dtiRatio}% DTI
          </p>
        </div>

        <button
          type="button"
          onClick={() => void onExportReport(analysis)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-emerald-500/50 hover:text-emerald-300"
        >
          <Download className="h-3.5 w-3.5" />
          1-Click Report Export
        </button>
      </div>

      {/* Score Decomposition Cards */}
      <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
        <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-4">
          <span className="text-[11px] uppercase tracking-wider text-slate-400">
            Final Risk Score (0–100)
          </span>
          <div className={`mt-1 text-3xl font-extrabold ${scoreColor}`}>
            {analysis.finalRiskScore}
            <span className="text-sm font-normal text-slate-500"> / 100</span>
          </div>
          <p className="mt-1 text-[11px] text-slate-400">
            0–35 Approve · 36–69 Review · 70–100 Decline
          </p>
        </div>

        <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-4">
          <span className="text-[11px] uppercase tracking-wider text-slate-400">
            Rule Baseline (Stage 2)
          </span>
          <div className="mt-1 text-2xl font-bold text-slate-200">
            {analysis.ruleScore}
          </div>
          <p className="mt-1 text-[11px] text-slate-400">
            Preliminary rule decision: {stage2.preliminaryDecision}
          </p>
        </div>

        <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-4">
          <span className="text-[11px] uppercase tracking-wider text-slate-400">
            Bounded Gemini AI Delta
          </span>
          <div className="mt-1 flex items-baseline gap-2">
            <span
              className={`text-2xl font-bold ${
                analysis.aiAdjustment <= 0 ? "text-emerald-400" : "text-amber-400"
              }`}
            >
              {analysis.aiAdjustment >= 0 ? "+" : ""}
              {analysis.aiAdjustment} pts
            </span>
            <span className="text-[11px] text-slate-500">(cap ±15)</span>
          </div>
          <p className="mt-1 truncate text-[11px] text-slate-400">
            Model: {analysis.modelUsed}
          </p>
        </div>
      </div>

      {/* Explainable Rule Factor Breakdown */}
      <div className="mt-5">
        <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
          <Info className="h-3.5 w-3.5 text-sky-400" />
          Explainable Rule Factor Contributions
        </h4>
        <div className="mt-2.5 space-y-2">
          {stage2.factors.map((f) => (
            <div
              key={f.factor}
              className="rounded-lg border border-slate-800/80 bg-slate-950/40 px-3 py-2"
            >
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-200">
                  {f.factor}{" "}
                  <span className="text-slate-400">({f.rawValue})</span>
                </span>
                <span className="font-mono text-slate-300">
                  +{f.riskContribution} pts (wt {(f.weight * 100).toFixed(0)}%)
                </span>
              </div>
              <p className="mt-0.5 text-[11px] text-slate-400">{f.rationale}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Gemini AI Qualitative Explanation */}
      <div className="mt-5 rounded-lg border border-slate-800 bg-slate-950/50 p-4">
        <div className="flex items-center gap-2 text-xs font-semibold text-indigo-300">
          <Sparkles className="h-3.5 w-3.5" />
          Gemini AI Qualitative Assessment
        </div>
        <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
          {stage3.reasoning}
        </p>
        <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
          <div>
            <p className="flex items-center gap-1 text-[11px] font-semibold text-amber-300">
              <ShieldAlert className="h-3.5 w-3.5" /> Risk Drivers
            </p>
            <ul className="mt-1 list-disc space-y-1 pl-4 text-[11px] text-slate-400">
              {stage3.riskDrivers.map((d, i) => (
                <li key={i}>{d}</li>
              ))}
            </ul>
          </div>
          <div>
            <p className="flex items-center gap-1 text-[11px] font-semibold text-emerald-300">
              <ShieldCheck className="h-3.5 w-3.5" /> Mitigating Factors
            </p>
            <ul className="mt-1 list-disc space-y-1 pl-4 text-[11px] text-slate-400">
              {stage3.mitigatingFactors.map((m, i) => (
                <li key={i}>{m}</li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}

"use client";

import React from "react";
import { Check, Cpu, FileSearch, Scale, ShieldCheck } from "lucide-react";
import { LoanAnalysisRecord } from "@/lib/types";

interface PipelineStepperProps {
  analysis: LoanAnalysisRecord | null;
  isRunning: boolean;
}

export function PipelineStepper({ analysis, isRunning }: PipelineStepperProps) {
  const stages = [
    {
      id: 1,
      title: "Stage 1: Document Intake",
      detail: analysis
        ? `SHA-256 ${analysis.inputSha256.slice(0, 10)}…`
        : "Normalization & Hashing",
      icon: FileSearch,
    },
    {
      id: 2,
      title: "Stage 2: Rule Baseline",
      detail: analysis
        ? `Score ${analysis.ruleScore}/100`
        : "Weighted Financial Rules",
      icon: ShieldCheck,
    },
    {
      id: 3,
      title: "Stage 3: Bounded Gemini AI",
      detail: analysis
        ? `${analysis.aiAdjustment >= 0 ? "+" : ""}${analysis.aiAdjustment} pts (cap ±15)`
        : "Qualitative ±15 pt Delta",
      icon: Cpu,
    },
    {
      id: 4,
      title: "Stage 4: Fairness Layer",
      detail: analysis
        ? `${analysis.fairnessScore}/100 (${analysis.biasFlagged ? "Flagged" : "Pass"})`
        : "4-Factor Bias Audit",
      icon: Scale,
    },
  ];

  return (
    <div className="rounded-xl border border-slate-800/80 bg-slate-900/60 p-4">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
          4-Stage AI Risk &amp; Fairness Pipeline
        </h2>
        {analysis?.cacheHit && (
          <span className="rounded-full border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-0.5 text-xs font-medium text-cyan-300">
            SHA-256 Cache Hit (0 redundant AI calls)
          </span>
        )}
        {isRunning && (
          <span className="animate-pulse text-xs font-medium text-emerald-400">
            Executing 4-stage pipeline…
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
        {stages.map((s) => {
          const Icon = s.icon;
          const completed = Boolean(analysis) && !isRunning;
          return (
            <div
              key={s.id}
              className={`flex items-start gap-3 rounded-lg border p-3 transition ${
                completed
                  ? "border-emerald-500/30 bg-emerald-950/20"
                  : isRunning
                    ? "border-sky-500/30 bg-sky-950/20"
                    : "border-slate-800 bg-slate-950/40"
              }`}
            >
              <div
                className={`mt-0.5 rounded-md p-1.5 ${
                  completed
                    ? "bg-emerald-500/20 text-emerald-400"
                    : "bg-slate-800 text-slate-400"
                }`}
              >
                {completed ? <Check className="h-4 w-4" /> : <Icon className="h-4 w-4" />}
              </div>
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-slate-200">
                  {s.title}
                </p>
                <p className="mt-0.5 truncate text-xs text-slate-400">{s.detail}</p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

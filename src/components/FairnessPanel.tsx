"use client";

import React from "react";
import { AlertOctagon, CheckCircle2, Scale } from "lucide-react";
import { Stage4FairnessResult } from "@/lib/types";

interface FairnessPanelProps {
  fairness: Stage4FairnessResult;
}

export function FairnessPanel({ fairness }: FairnessPanelProps) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="rounded-lg bg-indigo-500/15 p-2 text-indigo-400">
            <Scale className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-100">
              Fairness &amp; Bias Detection Layer (4 Demographic Factors)
            </h3>
            <p className="text-xs text-slate-400">
              EEOC 4/5ths Disparate Impact Ratio (DIR ≥ 0.80) &amp; Counterfactual Drift
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-400">Fairness Score</span>
          <span
            className={`rounded-full border px-3 py-1 text-xs font-bold ${
              fairness.biasFlagged
                ? "border-rose-500/30 bg-rose-500/15 text-rose-300"
                : "border-emerald-500/30 bg-emerald-500/15 text-emerald-300"
            }`}
          >
            {fairness.fairnessScore}/100 ·{" "}
            {fairness.biasFlagged ? "Bias Pattern Flagged" : "Parity Passed"}
          </span>
        </div>
      </div>

      <p
        className={`mt-3 rounded-lg border px-3 py-2 text-xs ${
          fairness.biasFlagged
            ? "border-rose-500/25 bg-rose-950/30 text-rose-200"
            : "border-emerald-500/20 bg-emerald-950/20 text-emerald-200"
        }`}
      >
        {fairness.remediationSummary}
      </p>

      <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
        {fairness.factorAudits.map((item) => {
          const badgeCls =
            item.status === "Flagged"
              ? "border-rose-500/40 bg-rose-500/15 text-rose-300"
              : item.status === "Warning"
                ? "border-amber-500/40 bg-amber-500/15 text-amber-300"
                : "border-emerald-500/30 bg-emerald-500/15 text-emerald-300";

          return (
            <div
              key={item.dimension}
              className="rounded-lg border border-slate-800 bg-slate-950/50 p-3.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-semibold text-slate-200">
                    {item.label}
                  </span>
                  <span className="ml-2 rounded bg-slate-800 px-1.5 py-0.5 text-[11px] text-slate-300">
                    {item.applicantValue}
                  </span>
                </div>
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${badgeCls}`}
                >
                  {item.status === "Flagged" ? (
                    <AlertOctagon className="h-3 w-3" />
                  ) : (
                    <CheckCircle2 className="h-3 w-3" />
                  )}
                  {item.status}
                </span>
              </div>

              <div className="mt-2.5 flex items-center justify-between text-xs text-slate-400">
                <span>
                  Cohort Approval:{" "}
                  <strong className="text-slate-200">
                    {item.cohortApprovalRate}%
                  </strong>{" "}
                  (ref {item.referenceApprovalRate}%)
                </span>
                <span>
                  DIR:{" "}
                  <strong
                    className={
                      item.disparateImpactRatio < 0.8
                        ? "text-rose-400"
                        : "text-emerald-400"
                    }
                  >
                    {item.disparateImpactRatio.toFixed(2)}
                  </strong>
                </span>
              </div>

              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className={`h-full rounded-full ${
                    item.status === "Flagged"
                      ? "bg-rose-500"
                      : item.status === "Warning"
                        ? "bg-amber-400"
                        : "bg-emerald-500"
                  }`}
                  style={{
                    width: `${Math.min(100, item.disparateImpactRatio * 100)}%`,
                  }}
                />
              </div>

              <p className="mt-2 text-[11px] leading-relaxed text-slate-400">
                {item.explanation}
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
}

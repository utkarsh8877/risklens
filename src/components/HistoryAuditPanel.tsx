"use client";

import React, { useState } from "react";
import { Database, History, Shield } from "lucide-react";
import { AuditLogEntry, LoanAnalysisRecord } from "@/lib/types";

interface HistoryAuditPanelProps {
  analyses: LoanAnalysisRecord[];
  auditLogs: AuditLogEntry[];
  selectedId?: string;
  onSelect: (record: LoanAnalysisRecord) => void;
}

export function HistoryAuditPanel({
  analyses,
  auditLogs,
  selectedId,
  onSelect,
}: HistoryAuditPanelProps) {
  const [tab, setTab] = useState<"history" | "audit">("history");

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setTab("history")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              tab === "history"
                ? "bg-emerald-500/20 text-emerald-300"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <History className="h-3.5 w-3.5" />
            Analysis History ({analyses.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("audit")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              tab === "audit"
                ? "bg-indigo-500/20 text-indigo-300"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <Shield className="h-3.5 w-3.5" />
            Audit Trail ({auditLogs.length})
          </button>
        </div>

        <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
          <Database className="h-3.5 w-3.5 text-sky-400" />
          SHA-256 Deduplicated Store
        </span>
      </div>

      {tab === "history" ? (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-[11px] uppercase text-slate-400">
                <th className="py-2 pr-3">Applicant</th>
                <th className="py-2 pr-3">Loan / Income</th>
                <th className="py-2 pr-3">Rule → Final</th>
                <th className="py-2 pr-3">Decision</th>
                <th className="py-2 pr-3">Fairness</th>
                <th className="py-2">SHA-256</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {analyses.map((row) => {
                const isSelected = row.id === selectedId;
                const badge =
                  row.decision === "Approve"
                    ? "bg-emerald-500/15 text-emerald-300"
                    : row.decision === "Review"
                      ? "bg-amber-500/15 text-amber-300"
                      : "bg-rose-500/15 text-rose-300";

                return (
                  <tr
                    key={row.id}
                    onClick={() => onSelect(row)}
                    className={`cursor-pointer transition hover:bg-slate-800/40 ${
                      isSelected ? "bg-slate-800/60" : ""
                    }`}
                  >
                    <td className="py-2.5 pr-3 font-medium text-slate-100">
                      {row.applicantName}
                      <div className="text-[11px] font-normal text-slate-400">
                        {row.loanPurpose}
                      </div>
                    </td>
                    <td className="py-2.5 pr-3 text-slate-300">
                      ${row.loanAmount.toLocaleString()}
                      <div className="text-[11px] text-slate-400">
                        Income ${row.annualIncome.toLocaleString()}
                      </div>
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-slate-200">
                      {row.ruleScore} → <strong>{row.finalRiskScore}</strong>
                      <span className="ml-1 text-[11px] text-slate-400">
                        ({row.aiAdjustment >= 0 ? "+" : ""}
                        {row.aiAdjustment})
                      </span>
                    </td>
                    <td className="py-2.5 pr-3">
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${badge}`}>
                        {row.decision}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3">
                      <span
                        className={`text-xs font-semibold ${
                          row.biasFlagged ? "text-rose-400" : "text-emerald-400"
                        }`}
                      >
                        {row.fairnessScore}/100
                      </span>
                      {row.biasFlagged && (
                        <span className="ml-1.5 rounded bg-rose-500/20 px-1.5 py-0.5 text-[10px] text-rose-300">
                          Bias Flag
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 font-mono text-[11px] text-slate-400">
                      {row.inputSha256.slice(0, 10)}…
                      {row.cacheHit && (
                        <span className="ml-1 rounded bg-cyan-500/15 px-1.5 py-0.5 text-[10px] text-cyan-300">
                          HIT
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="mt-3 max-h-[300px] space-y-2 overflow-y-auto">
          {auditLogs.map((log) => (
            <div
              key={log.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2 text-xs"
            >
              <div>
                <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-emerald-300">
                  {log.eventType}
                </span>
                <span className="ml-2 text-slate-300">
                  {log.resourceType}:{log.resourceId.slice(0, 8)}
                </span>
                {log.sha256Digest && (
                  <span className="ml-2 font-mono text-[11px] text-slate-500">
                    sha256:{log.sha256Digest.slice(0, 10)}
                  </span>
                )}
              </div>
              <span className="text-[11px] text-slate-500">
                {new Date(log.createdAt).toLocaleString()}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

"use client";

import React from "react";
import { Activity, AlertTriangle, CheckCircle2, Gauge } from "lucide-react";
import { DashboardKpis } from "@/lib/types";

interface KpiGridProps {
  kpis: DashboardKpis;
}

export function KpiGrid({ kpis }: KpiGridProps) {
  const cards = [
    {
      label: "Total Applications",
      value: String(kpis.totalApplications),
      sub: `${kpis.cacheHitsCount} SHA-256 cache hits saved`,
      icon: Activity,
      accent: "text-sky-400 bg-sky-500/10 border-sky-500/20",
    },
    {
      label: "Approval Rate",
      value: `${kpis.approvalRate}%`,
      sub: "3-tier automated underwriting",
      icon: CheckCircle2,
      accent: "text-emerald-400 bg-emerald-500/10 border-emerald-500/20",
    },
    {
      label: "Mean Risk Score",
      value: `${kpis.avgRiskScore}`,
      sub: "0–100 scale (bounded ±15 AI)",
      icon: Gauge,
      accent: "text-amber-400 bg-amber-500/10 border-amber-500/20",
    },
    {
      label: "Bias / Fairness Alerts",
      value: String(kpis.biasAlertsCount),
      sub: `Avg fairness ${kpis.avgFairnessScore}/100`,
      icon: AlertTriangle,
      accent:
        kpis.biasAlertsCount > 0
          ? "text-rose-400 bg-rose-500/10 border-rose-500/20"
          : "text-emerald-400 bg-emerald-500/10 border-emerald-500/20",
    },
  ];

  return (
    <section
      aria-label="Live Portfolio KPIs"
      className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
    >
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <div
            key={card.label}
            className="rounded-xl border border-slate-800/80 bg-slate-900/70 p-4 shadow-sm backdrop-blur"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
                {card.label}
              </span>
              <span className={`rounded-lg border p-2 ${card.accent}`}>
                <Icon className="h-4 w-4" />
              </span>
            </div>
            <div className="mt-3 text-2xl font-bold tracking-tight text-slate-100">
              {card.value}
            </div>
            <p className="mt-1 text-xs text-slate-400">{card.sub}</p>
          </div>
        );
      })}
    </section>
  );
}

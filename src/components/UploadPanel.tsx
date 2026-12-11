"use client";

import React, { useRef, useState } from "react";
import { FileUp, Play, Sparkles, UploadCloud } from "lucide-react";
import { LoanApplicationInput } from "@/lib/types";

interface UploadPanelProps {
  onAnalyze: (input: LoanApplicationInput) => Promise<void>;
  isRunning: boolean;
}

const DEFAULT_INPUT: LoanApplicationInput = {
  applicantName: "Rohan Verma",
  loanPurpose: "Home Equity Expansion",
  loanAmount: 45000,
  annualIncome: 115000,
  creditScore: 735,
  dtiRatio: 26,
  employmentYears: 5.5,
  recentDelinquencies: 0,
  collateralValue: 75000,
  notes: "Verified liquid cash reserve; stable salaried engineering lead.",
  demographics: {
    ageGroup: "26-40",
    gender: "Male",
    ethnicity: "Group A",
    geographicRegion: "Metro Prime",
  },
};

const PRESETS: { label: string; data: LoanApplicationInput }[] = [
  {
    label: "Prime Approve",
    data: DEFAULT_INPUT,
  },
  {
    label: "Borderline Review",
    data: {
      applicantName: "Nadia Chen",
      loanPurpose: "Business Equipment",
      loanAmount: 68000,
      annualIncome: 95000,
      creditScore: 672,
      dtiRatio: 41,
      employmentYears: 2.5,
      recentDelinquencies: 0,
      collateralValue: 25000,
      notes: "Variable income quarters; verified client retainer agreements.",
      demographics: {
        ageGroup: "26-40",
        gender: "Female",
        ethnicity: "Group B",
        geographicRegion: "Suburban",
      },
    },
  },
  {
    label: "Bias Flag + High Risk",
    data: {
      applicantName: "Jordan Brooks",
      loanPurpose: "Debt Consolidation",
      loanAmount: 52000,
      annualIncome: 54000,
      creditScore: 590,
      dtiRatio: 49,
      employmentYears: 1.2,
      recentDelinquencies: 1,
      collateralValue: 0,
      notes: "Recent employment gap; overdraft noted in checking ledger.",
      demographics: {
        ageGroup: "18-25",
        gender: "Non-Binary",
        ethnicity: "Group C",
        geographicRegion: "Emerging Zip",
      },
    },
  },
];

export function UploadPanel({ onAnalyze, isRunning }: UploadPanelProps) {
  const [form, setForm] = useState<LoanApplicationInput>(DEFAULT_INPUT);
  const [dragOver, setDragOver] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  async function handleFileIntake(file: File) {
    setUploadStatus(`Uploading "${file.name}" to private storage…`);
    const body = new FormData();
    body.append("file", file);

    try {
      const res = await fetch("/api/documents", {
        method: "POST",
        body,
      });
      const json = await res.json();
      if (!res.ok) {
        setUploadStatus(`Upload error: ${json.error}`);
        return;
      }
      const extracted = (json.extractedPayload || {}) as Partial<LoanApplicationInput>;
      setForm((prev) => ({
        ...prev,
        ...extracted,
        documentId: json.document?.id,
        demographics: {
          ...prev.demographics,
          ...(extracted.demographics || {}),
        },
      }));
      setUploadStatus(
        `Private intake stored (SHA-256: ${String(json.document?.sha256Hash || "").slice(0, 12)}…)`
      );
    } catch {
      setUploadStatus("Document intake failed.");
    }
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void handleFileIntake(file);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    await onAnalyze(form);
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-xl border border-slate-800 bg-slate-900/70 p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <FileUp className="h-4 w-4 text-emerald-400" />
          <h2 className="text-sm font-semibold text-slate-100">
            Loan Document Intake &amp; Live Underwriting
          </h2>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {PRESETS.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => setForm(p.data)}
              className="rounded-md border border-slate-700 bg-slate-800/80 px-2.5 py-1 text-[11px] font-medium text-slate-300 transition hover:border-emerald-500/40 hover:text-emerald-300"
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* Drag & Drop Zone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
        className={`mt-4 flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed p-4 text-center transition ${
          dragOver
            ? "border-emerald-400 bg-emerald-500/10"
            : "border-slate-700 bg-slate-950/50 hover:border-slate-500"
        }`}
      >
        <UploadCloud className="h-6 w-6 text-slate-400" />
        <p className="mt-1.5 text-xs font-medium text-slate-200">
          Drag &amp; drop a loan application (<code className="text-emerald-400">.json</code>,{" "}
          <code className="text-emerald-400">.csv</code>,{" "}
          <code className="text-emerald-400">.txt</code>) or click to browse
        </p>
        <p className="mt-0.5 text-[11px] text-slate-400">
          Files are hashed via SHA-256 and saved in private document storage with audit logging
        </p>
        <input
          ref={fileInputRef}
          type="file"
          accept=".json,.csv,.txt"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void handleFileIntake(f);
          }}
        />
      </div>

      {uploadStatus && (
        <p className="mt-2 rounded bg-slate-950 px-3 py-1.5 text-xs text-cyan-300">
          {uploadStatus}
        </p>
      )}

      {/* Structured Application Fields */}
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <label className="block text-xs">
          <span className="text-slate-400">Applicant Name</span>
          <input
            type="text"
            value={form.applicantName}
            onChange={(e) => setForm({ ...form, applicantName: e.target.value })}
            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
            required
          />
        </label>

        <label className="block text-xs">
          <span className="text-slate-400">Loan Purpose</span>
          <input
            type="text"
            value={form.loanPurpose}
            onChange={(e) => setForm({ ...form, loanPurpose: e.target.value })}
            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
            required
          />
        </label>

        <label className="block text-xs">
          <span className="text-slate-400">Credit Score (300–850)</span>
          <input
            type="number"
            min={300}
            max={850}
            value={form.creditScore}
            onChange={(e) => setForm({ ...form, creditScore: Number(e.target.value) })}
            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
            required
          />
        </label>

        <label className="block text-xs">
          <span className="text-slate-400">Loan Amount ($)</span>
          <input
            type="number"
            min={500}
            value={form.loanAmount}
            onChange={(e) => setForm({ ...form, loanAmount: Number(e.target.value) })}
            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
            required
          />
        </label>

        <label className="block text-xs">
          <span className="text-slate-400">Annual Income ($)</span>
          <input
            type="number"
            min={1000}
            value={form.annualIncome}
            onChange={(e) => setForm({ ...form, annualIncome: Number(e.target.value) })}
            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
            required
          />
        </label>

        <label className="block text-xs">
          <span className="text-slate-400">Debt-to-Income (%)</span>
          <input
            type="number"
            min={0}
            max={100}
            step="0.5"
            value={form.dtiRatio}
            onChange={(e) => setForm({ ...form, dtiRatio: Number(e.target.value) })}
            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
            required
          />
        </label>

        <label className="block text-xs">
          <span className="text-slate-400">Employment Tenure (yrs)</span>
          <input
            type="number"
            min={0}
            step="0.5"
            value={form.employmentYears}
            onChange={(e) => setForm({ ...form, employmentYears: Number(e.target.value) })}
            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
            required
          />
        </label>

        <label className="block text-xs">
          <span className="text-slate-400">Collateral Value ($)</span>
          <input
            type="number"
            min={0}
            value={form.collateralValue ?? 0}
            onChange={(e) => setForm({ ...form, collateralValue: Number(e.target.value) })}
            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
          />
        </label>

        <label className="block text-xs">
          <span className="text-slate-400">Recent Delinquencies</span>
          <input
            type="number"
            min={0}
            value={form.recentDelinquencies ?? 0}
            onChange={(e) =>
              setForm({ ...form, recentDelinquencies: Number(e.target.value) })
            }
            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
          />
        </label>
      </div>

      {/* 4 Demographic Factors for Fairness Layer */}
      <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <label className="block text-xs">
          <span className="text-slate-400">Age Group (Audit)</span>
          <select
            value={form.demographics.ageGroup}
            onChange={(e) =>
              setForm({
                ...form,
                demographics: {
                  ...form.demographics,
                  ageGroup: e.target.value as LoanApplicationInput["demographics"]["ageGroup"],
                },
              })
            }
            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100"
          >
            <option value="18-25">18-25</option>
            <option value="26-40">26-40</option>
            <option value="41-60">41-60</option>
            <option value="60+">60+</option>
          </select>
        </label>

        <label className="block text-xs">
          <span className="text-slate-400">Gender (Audit)</span>
          <select
            value={form.demographics.gender}
            onChange={(e) =>
              setForm({
                ...form,
                demographics: {
                  ...form.demographics,
                  gender: e.target.value as LoanApplicationInput["demographics"]["gender"],
                },
              })
            }
            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100"
          >
            <option value="Female">Female</option>
            <option value="Male">Male</option>
            <option value="Non-Binary">Non-Binary</option>
            <option value="Prefer Not to Say">Prefer Not to Say</option>
          </select>
        </label>

        <label className="block text-xs">
          <span className="text-slate-400">Ethnicity (Audit)</span>
          <select
            value={form.demographics.ethnicity}
            onChange={(e) =>
              setForm({
                ...form,
                demographics: {
                  ...form.demographics,
                  ethnicity: e.target.value as LoanApplicationInput["demographics"]["ethnicity"],
                },
              })
            }
            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100"
          >
            <option value="Group A">Group A</option>
            <option value="Group B">Group B</option>
            <option value="Group C">Group C</option>
            <option value="Group D">Group D</option>
            <option value="Undisclosed">Undisclosed</option>
          </select>
        </label>

        <label className="block text-xs">
          <span className="text-slate-400">Region (Audit)</span>
          <select
            value={form.demographics.geographicRegion}
            onChange={(e) =>
              setForm({
                ...form,
                demographics: {
                  ...form.demographics,
                  geographicRegion: e.target
                    .value as LoanApplicationInput["demographics"]["geographicRegion"],
                },
              })
            }
            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100"
          >
            <option value="Metro Prime">Metro Prime</option>
            <option value="Suburban">Suburban</option>
            <option value="Rural">Rural</option>
            <option value="Emerging Zip">Emerging Zip</option>
          </select>
        </label>
      </div>

      <div className="mt-3">
        <label className="block text-xs">
          <span className="text-slate-400">Qualitative Underwriter / Document Notes</span>
          <textarea
            rows={2}
            value={form.notes || ""}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
            placeholder="Cash reserves, seasonal revenue, co-signer verification..."
          />
        </label>
      </div>

      <div className="mt-4 flex items-center justify-end gap-3">
        <button
          type="submit"
          disabled={isRunning}
          className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
        >
          {isRunning ? <Sparkles className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
          {isRunning ? "Running 4-Stage Pipeline…" : "Run Live Risk & Fairness Analysis"}
        </button>
      </div>
    </form>
  );
}

"use client";

import React, { useState } from "react";
import { Bot, Send } from "lucide-react";
import { ChatMessageRecord, LoanAnalysisRecord } from "@/lib/types";

interface AiChatPanelProps {
  selectedAnalysis: LoanAnalysisRecord | null;
}

export function AiChatPanel({ selectedAnalysis }: AiChatPanelProps) {
  const [messages, setMessages] = useState<ChatMessageRecord[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);

  const quickPrompts = [
    "Why did this application receive this risk score?",
    "Are there any demographic fairness or bias flags?",
    "Summarize the portfolio approval rate and alerts.",
  ];

  async function sendQuestion(questionText: string) {
    const trimmed = questionText.trim();
    if (!trimmed || sending) return;
    setSending(true);
    setInput("");

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: trimmed,
          analysisId: selectedAnalysis?.id,
        }),
      });
      const json = await res.json();
      if (res.ok && json.userMessage && json.assistantMessage) {
        setMessages((prev) => [...prev, json.userMessage, json.assistantMessage]);
      }
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="flex h-full flex-col rounded-xl border border-slate-800 bg-slate-900/70 p-4">
      <div className="flex items-center justify-between border-b border-slate-800 pb-3">
        <div className="flex items-center gap-2">
          <div className="rounded-lg bg-emerald-500/15 p-1.5 text-emerald-400">
            <Bot className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-100">
              AI Underwriter Copilot
            </h3>
            <p className="text-[11px] text-slate-400">
              Context:{" "}
              {selectedAnalysis
                ? selectedAnalysis.applicantName
                : "Portfolio Overview"}
            </p>
          </div>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-1.5">
        {quickPrompts.map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => void sendQuestion(q)}
            className="rounded-full border border-slate-700 bg-slate-950 px-2.5 py-1 text-[11px] text-slate-300 hover:border-emerald-500/40 hover:text-emerald-300"
          >
            {q}
          </button>
        ))}
      </div>

      <div className="mt-3 flex-1 space-y-2.5 overflow-y-auto rounded-lg border border-slate-800/80 bg-slate-950/60 p-3 min-h-[220px] max-h-[340px]">
        {messages.length === 0 ? (
          <p className="text-xs text-slate-500">
            Ask Gemini AI about risk drivers, bounded ±15 adjustments, or demographic
            fairness parity for the selected application.
          </p>
        ) : (
          messages.map((m) => (
            <div
              key={m.id}
              className={`rounded-lg px-3 py-2 text-xs leading-relaxed ${
                m.role === "user"
                  ? "ml-6 bg-emerald-500/15 text-emerald-100"
                  : "mr-4 border border-slate-800 bg-slate-900 text-slate-200"
              }`}
            >
              <div className="mb-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                {m.role === "user" ? "Underwriter" : "RiskLens Gemini AI"}
              </div>
              {m.content}
            </div>
          ))
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void sendQuestion(input);
        }}
        className="mt-3 flex gap-2"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about risk factors or bias parity…"
          className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
        />
        <button
          type="submit"
          disabled={sending}
          className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
        >
          <Send className="h-3.5 w-3.5" />
          Ask
        </button>
      </form>
    </div>
  );
}

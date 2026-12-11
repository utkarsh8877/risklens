import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it } from "vitest";
import { POST as analyzePost } from "@/app/api/analyze/route";
import { GET as auditGet, POST as auditPost } from "@/app/api/audit/route";
import { POST as chatPost } from "@/app/api/chat/route";
import { POST as documentsPost } from "@/app/api/documents/route";
import { GET as historyGet } from "@/app/api/history/route";
import { resetInMemoryStoreForTests } from "@/lib/db";

describe("RiskLens 5 REST API Endpoints", () => {
  beforeEach(() => {
    resetInMemoryStoreForTests();
  });

  it("supports document intake, live analysis, SHA-256 caching, history, chat, and audit logs", async () => {
    // 1. POST /api/documents
    const docReq = new NextRequest("http://localhost:3000/api/documents", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fileName: "applicant.json",
        content: {
          applicantName: "Meera Iyer",
          loanPurpose: "Education",
          loanAmount: 20000,
          annualIncome: 95000,
          creditScore: 760,
          dtiRatio: 20,
          employmentYears: 4,
        },
      }),
    });
    const docRes = await documentsPost(docReq);
    expect(docRes.status).toBe(201);
    const docJson = await docRes.json();
    expect(docJson.document.isPrivate).toBe(true);
    expect(docJson.document.sha256Hash).toHaveLength(64);

    // 2. POST /api/analyze (initial + cached repeat)
    const payload = {
      applicantName: "Meera Iyer",
      loanPurpose: "Education",
      loanAmount: 20000,
      annualIncome: 95000,
      creditScore: 760,
      dtiRatio: 20,
      employmentYears: 4,
      documentId: docJson.document.id,
      demographics: {
        ageGroup: "26-40",
        gender: "Female",
        ethnicity: "Group A",
        geographicRegion: "Metro Prime",
      },
    };

    const analyzeRes1 = await analyzePost(
      new NextRequest("http://localhost:3000/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
    );
    expect(analyzeRes1.status).toBe(200);
    const a1 = await analyzeRes1.json();
    expect(a1.analysis.cacheHit).toBe(false);
    expect(a1.analysis.decision).toBe("Approve");

    const analyzeRes2 = await analyzePost(
      new NextRequest("http://localhost:3000/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
    );
    const a2 = await analyzeRes2.json();
    expect(a2.analysis.cacheHit).toBe(true);

    // 3. GET /api/history (with 4 KPIs)
    const histRes = await historyGet(
      new NextRequest("http://localhost:3000/api/history")
    );
    expect(histRes.status).toBe(200);
    const histJson = await histRes.json();
    expect(histJson.analyses).toHaveLength(1);
    expect(histJson.kpis.totalApplications).toBe(1);
    expect(histJson.kpis.cacheHitsCount).toBe(1);

    // 4. POST /api/chat
    const chatRes = await chatPost(
      new NextRequest("http://localhost:3000/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          analysisId: a1.analysis.id,
          question: "Why was this application approved?",
        }),
      })
    );
    expect(chatRes.status).toBe(200);
    const chatJson = await chatRes.json();
    expect(chatJson.assistantMessage.content).toContain("Meera Iyer");

    // 5. POST & GET /api/audit
    const exportAuditRes = await auditPost(
      new NextRequest("http://localhost:3000/api/audit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          analysisId: a1.analysis.id,
          format: "json",
          sha256Digest: a1.analysis.inputSha256,
        }),
      })
    );
    expect(exportAuditRes.status).toBe(201);

    const auditRes = await auditGet(
      new NextRequest("http://localhost:3000/api/audit")
    );
    expect(auditRes.status).toBe(200);
    const auditJson = await auditRes.json();
    expect(auditJson.logs.length).toBeGreaterThanOrEqual(4);
  });
});

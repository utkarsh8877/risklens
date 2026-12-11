# RiskLens — AI-Powered Loan Risk & Fairness Analysis Platform

RiskLens is a full-stack loan underwriting and fair-lending platform built with **Next.js**, **TypeScript**, **React**, **PostgreSQL (Supabase)**, **Google Gemini AI**, and **Tailwind CSS**.

It automates credit risk assessment through a deterministic + bounded AI **4-stage pipeline**, eliminates redundant AI calls via **SHA-256 caching**, secures private loan documents with **immutable audit logging**, and runs a **4-factor demographic fairness & bias detection layer**.

---

## Key Features

- **4-Stage Automated AI Pipeline**
  1. **Stage 1 — Document Intake & Normalization**: Parses `.json`, `.csv`, and `.txt` loan documents, validates financial metrics, and computes canonical SHA-256 fingerprints.
  2. **Stage 2 — Rule-Based Baseline Scoring**: Computes a transparent `0–100` credit risk score across 5 weighted rules (Credit Score, DTI, Loan-to-Income, Employment Tenure, Recent Delinquencies).
  3. **Stage 3 — Bounded Gemini AI Adjustment (±15 pts)**: Uses Google Gemini AI to assess qualitative document signals while strictly clamping adjustments to `[-15, +15]` points, producing a `0–100` final score and 3-tier decision (`Approve` / `Review` / `Decline`).
  4. **Stage 4 — Fairness & Bias Detection Layer**: Audits decisions across **4 demographic factors** (`Age Group`, `Gender`, `Ethnicity`, `Geographic Region`) using the EEOC 4/5ths Disparate Impact Ratio (`DIR < 0.80`) and counterfactual sensitivity to flag discriminatory patterns.

- **5 REST API Endpoints**
  - `POST /api/documents` — Private loan document intake, SHA-256 hashing, and field extraction
  - `POST /api/analyze` — Live 4-stage risk + fairness scoring with SHA-256 deduplication cache
  - `GET /api/history` — Analysis history and 4 live portfolio KPIs
  - `POST /api/chat` (`GET /api/chat`) — Contextual Gemini AI Underwriter Copilot
  - `GET /api/audit` (`POST /api/audit`) — Immutable audit log stream and compliance report export events

- **React Executive Dashboard**
  - 4 Live KPI cards (Total Applications, Approval Rate, Mean Risk Score, Bias/Fairness Alerts)
  - Drag-and-drop document upload + underwriting presets
  - Explainable score decomposition + 4-factor demographic parity breakdown
  - 1-click JSON compliance report export

---

## Architecture

```text
React Dashboard (Next.js App Router + Tailwind CSS)
  ├── POST /api/documents ──> Private Storage + SHA-256 Hash + Audit Log
  ├── POST /api/analyze   ──> SHA-256 Cache Check ──(miss)──> 4-Stage Pipeline (Rules + Bounded Gemini AI ±15 + 4-Factor Fairness)
  ├── GET  /api/history   ──> PostgreSQL / Supabase Queries + 4 Live KPIs
  ├── POST /api/chat      ──> Grounded Gemini AI Underwriter Copilot
  └── GET  /api/audit     ──> Immutable Audit Trail
```

---

## Setup & Local Development

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment (Optional for local demo)
Copy `.env.example` to `.env.local` and configure your keys:
```bash
cp .env.example .env.local
```
- Apply [`supabase/schema.sql`](./supabase/schema.sql) to your Supabase PostgreSQL instance to provision tables, RLS policies, and the private `loan-documents` bucket.
- Without Supabase/Gemini credentials, RiskLens automatically runs using a local store and deterministic qualitative fallback so all features and tests work out of the box.

### 3. Run Development Server, Tests & Build
```bash
npm run dev     # Start Next.js dashboard on http://localhost:3000
npm run lint    # TypeScript typecheck
npm test        # Run Vitest pipeline & API integration suite
npm run build   # Production Next.js build
```

---

## License
MIT

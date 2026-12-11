import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "RiskLens | AI-Powered Loan Risk & Fairness Analysis Platform",
  description:
    "4-stage Google Gemini AI loan risk scoring with bounded ±15 pt adjustments, SHA-256 caching, and 4-factor demographic fairness auditing.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased selection:bg-emerald-500/30">
        {children}
      </body>
    </html>
  );
}

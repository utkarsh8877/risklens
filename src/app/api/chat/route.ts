import { NextRequest, NextResponse } from "next/server";
import { repository } from "@/lib/db";
import { runGeminiUnderwriterChat } from "@/lib/gemini";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const analysisId = searchParams.get("analysisId") || undefined;
  const messages = await repository.listChatMessages(analysisId);
  return NextResponse.json({ messages }, { status: 200 });
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      question?: string;
      analysisId?: string;
    };

    const question = body.question?.trim();
    if (!question) {
      return NextResponse.json(
        { error: "A non-empty 'question' is required." },
        { status: 400 }
      );
    }

    const analysis = body.analysisId
      ? await repository.getAnalysisById(body.analysisId)
      : null;
    const kpis = await repository.getKpis();

    const userMsg = await repository.saveChatMessage({
      analysisId: analysis?.id,
      role: "user",
      content: question,
    });

    const { reply, modelUsed } = await runGeminiUnderwriterChat({
      question,
      analysis,
      portfolioSummary: kpis,
    });

    const assistantMsg = await repository.saveChatMessage({
      analysisId: analysis?.id,
      role: "assistant",
      content: reply,
      modelUsed,
    });

    await repository.appendAuditLog({
      eventType: "AI_CHAT_QUERY",
      actor: "underwriter-api",
      resourceType: "chat",
      resourceId: assistantMsg.id,
      metadata: {
        analysisId: analysis?.id ?? null,
        modelUsed,
      },
    });

    return NextResponse.json(
      {
        userMessage: userMsg,
        assistantMessage: assistantMsg,
      },
      { status: 200 }
    );
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "AI chat failed." },
      { status: 500 }
    );
  }
}

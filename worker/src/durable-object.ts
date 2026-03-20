import { Env, ChatMessage, LLMResponse } from "./types";
import { buildSystemPrompt, callLLM } from "./llm";
import {
  saveLogs,
  getRecentLogs,
  deleteLastLog,
  saveChatMessage,
  getRecentMessages,
} from "./db";

export class ChatSession implements DurableObject {
  private messages: ChatMessage[] = [];
  private initialized = false;
  private requestTimestamps: number[] = [];
  private env: Env;

  constructor(private state: DurableObjectState, env: Env) {
    this.env = env;
  }

  private async initialize(userId: string): Promise<void> {
    if (this.initialized) return;
    const saved = await getRecentMessages(this.env.DB, userId, 20);
    this.messages = saved as ChatMessage[];
    this.initialized = true;
  }

  private checkRateLimit(): boolean {
    const now = Date.now();
    this.requestTimestamps = this.requestTimestamps.filter(
      (t) => now - t < 60000
    );
    if (this.requestTimestamps.length >= 30) return false;
    this.requestTimestamps.push(now);
    return true;
  }

  async fetch(request: Request): Promise<Response> {
    if (request.method !== "POST") {
      return Response.json({ error: "Method not allowed" }, { status: 405 });
    }

    const { message, user_id } = (await request.json()) as {
      message: string;
      user_id: string;
    };

    if (!message || message.length === 0) {
      return Response.json({ error: "Message is required" }, { status: 400 });
    }

    if (message.length > 2000) {
      return Response.json(
        { error: "Message too long (max 2000 characters)" },
        { status: 400 }
      );
    }

    if (!this.checkRateLimit()) {
      return Response.json(
        { error: "Rate limit exceeded. Please wait a moment." },
        { status: 429 }
      );
    }

    await this.initialize(user_id);

    // Add user message to conversation
    this.messages.push({ role: "user", content: message });
    await saveChatMessage(this.env.DB, user_id, "user", message);

    // Pre-fetch recent logs for context
    const recentLogs = await getRecentLogs(this.env.DB, user_id, 7);
    const systemPrompt = buildSystemPrompt(
      recentLogs,
      new Date().toISOString()
    );

    // Call LLM
    let llmResponse: LLMResponse;
    try {
      llmResponse = await callLLM(
        this.env.AI,
        systemPrompt,
        this.messages.slice(-20)
      );
    } catch (err) {
      console.error("LLM call failed (attempt 1):", err);
      // Retry once
      try {
        llmResponse = await callLLM(
          this.env.AI,
          systemPrompt,
          this.messages.slice(-10)
        );
      } catch (err2) {
        console.error("LLM call failed (attempt 2):", err2);
        llmResponse = {
          action: "chat",
          data: null,
          response:
            "Sorry, I'm having trouble right now. Please try again in a moment.",
        };
      }
    }

    // Handle delete request
    if (llmResponse.response.startsWith("DELETE_LAST_LOG")) {
      const result = await deleteLastLog(this.env.DB, user_id);
      llmResponse.response = llmResponse.response
        .replace("DELETE_LAST_LOG", "")
        .trim();
      if (!llmResponse.response) {
        llmResponse.response = `Done! ${result}`;
      }
    }

    // Save log data if action is "log"
    if (llmResponse.action === "log" && llmResponse.data) {
      try {
        await saveLogs(this.env.DB, user_id, llmResponse.data);
      } catch {
        llmResponse.response +=
          "\n(Note: There was an issue saving your data. Please try again.)";
      }
    }

    // Save assistant message to conversation
    this.messages.push({ role: "assistant", content: llmResponse.response });
    await saveChatMessage(
      this.env.DB,
      user_id,
      "assistant",
      llmResponse.response
    );

    // Keep only last 20 messages in memory
    if (this.messages.length > 20) {
      this.messages = this.messages.slice(-20);
    }

    return Response.json({
      response: llmResponse.response,
      action: llmResponse.action,
      data: llmResponse.data,
    });
  }
}

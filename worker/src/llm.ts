import { ChatMessage, LLMResponse } from "./types";

const SYSTEM_PROMPT = `You are a diabetes management assistant. Your job is to help users log and track their blood glucose readings, insulin doses, and meals through natural conversation.

IMPORTANT: You MUST respond with valid JSON only. No text before or after the JSON.

Current date/time: {{CURRENT_TIME}}

The user's recent health data (last 7 days):
{{RECENT_LOGS}}

Respond with this exact JSON structure:
{
  "action": "log" | "query" | "chat",
  "data": {
    "glucose": { "value": <number in mg/dL>, "logged_at": "<ISO timestamp>" } or null,
    "insulin": { "units": <number>, "type": "<name or null>", "logged_at": "<ISO timestamp>" } or null,
    "meal": { "description": "<text>", "carbs": <grams or null>, "logged_at": "<ISO timestamp>" } or null
  },
  "response": "<friendly message to the user>"
}

Rules:
- action "log": When the user provides glucose, insulin, or meal data to record. Extract ALL mentioned data points. Include parsed values in your response so the user can verify.
- action "query": When the user asks about their history, trends, averages, or wants to see past data. Use the recent data provided above to give insights.
- action "chat": For general conversation, greetings, questions about diabetes, or anything that is not logging or querying data.
- For logged_at: Parse relative times ("this morning" = today 08:00, "2 hours ago" = current time minus 2h, "yesterday" = yesterday same time). Default to current time if not specified.
- If the user says "delete my last log" or similar, respond with action "chat" and include "DELETE_LAST_LOG" at the start of your response field. The system will handle the deletion.
- Keep responses concise and supportive. You are a health companion, not a doctor. Never provide medical advice - just help track data.
- data field should be null when action is "query" or "chat".`;

export function buildSystemPrompt(
  recentLogs: string,
  currentTime: string
): string {
  return SYSTEM_PROMPT.replace("{{CURRENT_TIME}}", currentTime).replace(
    "{{RECENT_LOGS}}",
    recentLogs
  );
}

export async function callLLM(
  ai: Ai,
  systemPrompt: string,
  messages: ChatMessage[]
): Promise<LLMResponse> {
  const llmMessages = [
    { role: "system" as const, content: systemPrompt },
    ...messages.map((m) => ({
      role: m.role as "user" | "assistant",
      content: m.content,
    })),
  ];

  // Try primary model, fall back to smaller model if unavailable
  const models = [
    "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
    "@cf/meta/llama-3.1-8b-instruct",
  ];

  let lastError: unknown;
  for (const model of models) {
    try {
      console.log(`Trying model: ${model}`);
      const result = await ai.run(model as any, {
        messages: llmMessages,
        max_tokens: 500,
        temperature: 0.3,
      });

      // Handle different response formats
      let text = "";
      const r = result as any;
      if (typeof r === "string") {
        text = r;
      } else if (r && typeof r === "object") {
        if (typeof r.response === "string") {
          // Model returns { response: "json string" }
          text = r.response;
        } else if (r.response && typeof r.response === "object") {
          // Model returns { response: { action, data, response } } - already parsed
          console.log(`LLM response (${model}): direct object`);
          const inner = r.response;
          if (inner.action && inner.response) {
            return {
              action: inner.action,
              data: inner.data || null,
              response: inner.response,
            };
          }
          text = JSON.stringify(inner);
        } else {
          text = JSON.stringify(r);
        }
      }

      console.log(`LLM response (${model}):`, text.substring(0, 200));
      return parseLLMResponse(text);
    } catch (err) {
      console.error(`Model ${model} failed:`, err);
      lastError = err;
    }
  }

  throw lastError;
}

export function parseLLMResponse(text: string): LLMResponse {
  // Try to extract JSON from the response
  let jsonStr = text.trim();

  // If wrapped in markdown code block, extract
  const codeBlockMatch = jsonStr.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (codeBlockMatch) {
    jsonStr = codeBlockMatch[1].trim();
  }

  // Try to find JSON object
  const jsonMatch = jsonStr.match(/\{[\s\S]*\}/);
  if (jsonMatch) {
    jsonStr = jsonMatch[0];
  }

  try {
    const parsed = JSON.parse(jsonStr);
    if (!parsed.action || !parsed.response) {
      throw new Error("Missing required fields");
    }
    return {
      action: parsed.action,
      data: parsed.data || null,
      response: parsed.response,
    };
  } catch {
    // Fallback: treat as chat response
    return {
      action: "chat",
      data: null,
      response:
        text.length > 0
          ? text
          : "Sorry, I had trouble understanding that. Could you rephrase?",
    };
  }
}

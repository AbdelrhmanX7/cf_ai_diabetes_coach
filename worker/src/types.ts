export interface Env {
  DB: D1Database;
  AI: Ai;
  CHAT_SESSION: DurableObjectNamespace;
  JWT_SECRET: string;
}

export interface LLMResponse {
  action: "log" | "query" | "chat";
  data: {
    glucose?: { value: number; logged_at: string };
    insulin?: { units: number; type?: string; logged_at: string };
    meal?: { description: string; carbs?: number; logged_at: string };
  } | null;
  response: string;
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface JWTPayload {
  user_id: string;
  email: string;
  exp: number;
}

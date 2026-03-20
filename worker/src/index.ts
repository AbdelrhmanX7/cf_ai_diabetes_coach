import { Env } from "./types";
import { handleSignup, handleLogin, verifyJWT } from "./auth";
import { getRecentMessages } from "./db";
export { ChatSession } from "./durable-object";

function corsHeaders(origin: string): Record<string, string> {
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
  };
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin") || "*";

    // CORS preflight
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders(origin) });
    }

    let response: Response;

    try {
      // Auth routes (no JWT required)
      if (url.pathname === "/auth/signup" && request.method === "POST") {
        response = await handleSignup(request, env);
      } else if (url.pathname === "/auth/login" && request.method === "POST") {
        response = await handleLogin(request, env);
      }
      // Protected routes
      else if (url.pathname === "/chat/history" && request.method === "GET") {
        const authHeader = request.headers.get("Authorization");
        if (!authHeader?.startsWith("Bearer ")) {
          response = Response.json({ error: "Unauthorized" }, { status: 401 });
        } else {
          const token = authHeader.slice(7);
          const payload = await verifyJWT(token, env.JWT_SECRET);
          if (!payload) {
            response = Response.json({ error: "Invalid or expired token" }, { status: 401 });
          } else {
            const messages = await getRecentMessages(env.DB, payload.user_id, 50);
            response = Response.json({ messages });
          }
        }
      } else if (url.pathname === "/chat" && request.method === "POST") {
        const authHeader = request.headers.get("Authorization");
        if (!authHeader?.startsWith("Bearer ")) {
          response = Response.json(
            { error: "Unauthorized" },
            { status: 401 }
          );
        } else {
          const token = authHeader.slice(7);
          const payload = await verifyJWT(token, env.JWT_SECRET);
          if (!payload) {
            response = Response.json(
              { error: "Invalid or expired token" },
              { status: 401 }
            );
          } else {
            // Route to Durable Object
            const id = env.CHAT_SESSION.idFromName(payload.user_id);
            const stub = env.CHAT_SESSION.get(id);

            const body = (await request.json()) as Record<string, unknown>;
            const doRequest = new Request(request.url, {
              method: "POST",
              body: JSON.stringify({
                ...body,
                user_id: payload.user_id,
              }),
            });

            response = await stub.fetch(doRequest);
          }
        }
      } else {
        response = Response.json({ error: "Not found" }, { status: 404 });
      }
    } catch (err) {
      console.error("Worker error:", err);
      response = Response.json(
        { error: "Internal server error", details: String(err) },
        { status: 500 }
      );
    }

    // Add CORS headers to all responses
    const headers = new Headers(response.headers);
    for (const [key, value] of Object.entries(corsHeaders(origin))) {
      headers.set(key, value);
    }
    return new Response(response.body, {
      status: response.status,
      headers,
    });
  },
};

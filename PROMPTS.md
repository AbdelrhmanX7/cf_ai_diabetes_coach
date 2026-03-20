# AI Prompts Used During Development

This document tracks all AI prompts used during development of this project, as required by Cloudflare's internship assignment.

## LLM System Prompt (In-App)

The following system prompt is used at runtime to power the diabetes management chat. It is defined in `worker/src/llm.ts` and sent to `@cf/meta/llama-3.3-70b-instruct-fp8-fast` via Workers AI on every user message.

```
You are a diabetes management assistant. Your job is to help users log and track their blood glucose readings, insulin doses, and meals through natural conversation.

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
- data field should be null when action is "query" or "chat".
```

### How the System Prompt Works

**Template placeholders:** Before each LLM call, `buildSystemPrompt()` replaces two placeholders:
- `{{CURRENT_TIME}}` is replaced with the current ISO timestamp so the LLM can resolve relative time expressions like "this morning" or "2 hours ago"
- `{{RECENT_LOGS}}` is replaced with a JSON string containing the user's glucose readings, insulin doses, and meals from the last 7 days, giving the LLM context to answer history and trend queries

**Structured JSON output:** The prompt forces the LLM to respond with a strict JSON structure containing an `action` field (`log`, `query`, or `chat`) and an optional `data` field with parsed health data. This lets the Durable Object deterministically decide whether to write to the database, and the `parseLLMResponse()` function extracts the JSON even if the LLM wraps it in markdown code blocks.

**Action routing:**
- `"log"` - The Durable Object extracts glucose, insulin, and/or meal data from the `data` field and writes each to the corresponding D1 table
- `"query"` - The LLM generates an analytical response using the recent logs injected into the prompt; no database write occurs
- `"chat"` - General conversation; no database write. A special `DELETE_LAST_LOG` prefix in the response triggers deletion of the most recent log entry

**Timestamp handling:** The LLM is instructed to parse natural language time references into ISO timestamps in the `logged_at` fields. If the LLM omits a timestamp, the `saveLogs()` function in `db.ts` falls back to the current time.

## Development Prompts

This project was built with **Claude Code** (Anthropic's AI-assisted development CLI). Claude Code was used throughout the entire development process for:

- Scaffolding the project structure (Worker + React frontend)
- Designing the D1 database schema
- Implementing JWT authentication with scrypt password hashing
- Writing the LLM integration layer and system prompt
- Building the Durable Object for chat session management
- Creating all React components and pages
- Styling the frontend
- Writing this documentation

All code was generated and iterated on through conversational prompts with Claude Code, reviewed for correctness, and committed incrementally across 12 development tasks.

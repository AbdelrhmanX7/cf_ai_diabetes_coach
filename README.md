# Diabetes Coach - AI-Powered Diabetes Management Chat

A conversational diabetes management app that lets you log glucose readings, insulin doses, and meals through natural language. Built entirely on the Cloudflare developer platform using Workers AI, Durable Objects, D1, and Pages.

## Architecture

```
+-------------------+        +---------------------+        +---------------------------+
|                   |  HTTP  |                     |  D.O.  |                           |
|   React Frontend  +------->+  Cloudflare Worker  +------->+  ChatSession              |
|   (Cloudflare     |        |  (API Router +      |        |  (Durable Object)         |
|    Pages)         |<-------+   Auth)             |<-------+                           |
|                   |        |                     |        |  - Rate limiting           |
+-------------------+        +----------+----------+        |  - Conversation memory     |
                                        |                   |  - Orchestrates LLM + DB   |
                                        |                   +------+----------+----------+
                                        |                          |          |
                                   +----v----+              +------v---+ +---v----------+
                                   |         |              |          | |              |
                                   |   D1    |              | Workers  | | D1 Database  |
                                   | (Auth)  |              |   AI     | | (Health Logs)|
                                   |         |              | (LLM)   | |              |
                                   +---------+              +----------+ +--------------+
```

**Request flow:**

1. User types a natural language message in the React frontend
2. Frontend sends the message to the Worker API with a JWT bearer token
3. Worker verifies the JWT and routes the request to the user's Durable Object
4. Durable Object loads conversation history and recent health logs from D1
5. Durable Object calls Workers AI (Llama 3.3 70B) with the system prompt, context, and conversation
6. LLM responds with structured JSON indicating whether to log data, query history, or chat
7. Durable Object saves any logged data to D1 and returns the response to the frontend
8. Frontend renders the response with optional visual log cards for logged data

## Tech Stack

| Layer     | Technology                              |
| --------- | --------------------------------------- |
| Frontend  | React 19, TypeScript, Vite              |
| Backend   | Cloudflare Workers (TypeScript)         |
| AI Model  | `@cf/meta/llama-3.3-70b-instruct-fp8-fast` via Workers AI |
| Database  | Cloudflare D1 (SQLite)                  |
| State     | Durable Objects (per-user chat session) |
| Auth      | Custom JWT (HS256) + scrypt password hashing |
| Hosting   | Cloudflare Pages (frontend) + Workers (API) |

## Cloudflare Features Used

- **Workers AI** - Runs Meta Llama 3.3 70B for natural language understanding and structured data extraction from user messages
- **Durable Objects** - Maintains per-user chat session state with in-memory conversation history, rate limiting (30 req/min), and orchestration of LLM calls and database writes
- **D1** - SQLite database storing users, glucose logs, insulin logs, meal logs, and chat message history
- **Pages** - Hosts the React single-page application frontend

## Prerequisites

- Node.js 18+
- Wrangler CLI (`npm install -g wrangler`)
- Cloudflare account with Workers AI access

## Local Development Setup

1. **Clone the repository**

   ```bash
   git clone <repo-url>
   cd cf_ai_diabetes_coach
   ```

2. **Install worker dependencies**

   ```bash
   cd worker && npm install
   ```

3. **Create the D1 database**

   ```bash
   npx wrangler d1 create diabetes-coach-db
   ```

   Copy the `database_id` from the output and update it in `worker/wrangler.toml`.

4. **Initialize the database schema**

   ```bash
   npx wrangler d1 execute diabetes-coach-db --local --file=../schema.sql
   ```

5. **Set the JWT secret**

   ```bash
   npx wrangler secret put JWT_SECRET
   ```

   Enter a secure random string when prompted.

6. **Start the worker dev server**

   ```bash
   npx wrangler dev
   ```

7. **In another terminal, start the frontend**

   ```bash
   cd frontend && npm install && npm run dev
   ```

   The frontend runs on `http://localhost:5173` and proxies API requests to the worker at `http://localhost:8787`.

## Deployment

### Deploy the Worker

```bash
cd worker
npx wrangler d1 execute diabetes-coach-db --remote --file=../schema.sql   # first time only
npx wrangler deploy
```

### Deploy the Frontend

```bash
cd frontend
npm run build
npx wrangler pages deploy dist --project-name=diabetes-coach
```

Set the `VITE_API_URL` environment variable to your deployed Worker URL before building:

```bash
VITE_API_URL=https://cf-ai-diabetes-coach.<your-subdomain>.workers.dev npm run build
```

## Usage Examples

The app understands natural language for diabetes management tasks:

**Logging health data:**

> "glucose 140, took 5 units novolog, had oatmeal 45g carbs"

Logs a glucose reading (140 mg/dL), insulin dose (5 units Novolog), and a meal (oatmeal, 45g carbs) all in one message.

**Viewing history:**

> "show me today's readings"

Returns your glucose, insulin, and meal logs from today.

**Getting insights:**

> "how has my glucose been this week?"

Analyzes your recent glucose readings and provides a summary with averages and trends.

**Deleting a log:**

> "delete my last log"

Removes the most recently created log entry across all log types.

**Relative timestamps:**

> "my glucose was 180 this morning"

Logs the reading with a timestamp of today at 08:00.

## API Endpoints

| Method | Path            | Auth     | Description                          |
| ------ | --------------- | -------- | ------------------------------------ |
| POST   | `/auth/signup`  | None     | Create account. Body: `{ email, password }`. Returns `{ token, user_id }`. |
| POST   | `/auth/login`   | None     | Log in. Body: `{ email, password }`. Returns `{ token, user_id }`. |
| POST   | `/chat`         | Bearer JWT | Send a message. Body: `{ message }`. Returns `{ response, action, data }`. |

All endpoints accept and return JSON. The `Authorization` header must contain `Bearer <token>` for protected routes.

## Project Structure

```
cf_ai_diabetes_coach/
├── schema.sql                    # D1 database schema (5 tables)
├── PROMPTS.md                    # LLM system prompt & development notes
├── README.md                     # This file
├── worker/
│   ├── wrangler.toml             # Cloudflare Worker configuration
│   ├── package.json
│   └── src/
│       ├── index.ts              # API router, CORS, JWT gate
│       ├── auth.ts               # Signup/login handlers, JWT create/verify, scrypt hashing
│       ├── db.ts                 # D1 queries (users, logs, chat messages)
│       ├── durable-object.ts     # ChatSession Durable Object (session state, rate limit, orchestration)
│       ├── llm.ts                # System prompt builder, Workers AI call, JSON response parser
│       └── types.ts              # TypeScript interfaces (Env, LLMResponse, ChatMessage, JWTPayload)
└── frontend/
    ├── package.json
    ├── vite.config.ts
    ├── index.html
    └── src/
        ├── main.tsx              # React entry point
        ├── App.tsx               # Auth-gated router (LoginPage / ChatPage)
        ├── index.css             # Global styles
        ├── lib/
        │   ├── api.ts            # HTTP client (signup, login, sendMessage)
        │   └── auth.ts           # Token storage (localStorage)
        ├── pages/
        │   ├── LoginPage.tsx     # Email/password sign-in/sign-up form
        │   └── ChatPage.tsx      # Chat view with message state management
        └── components/
            ├── ChatContainer.tsx  # Scrollable message list with welcome screen
            ├── ChatInput.tsx      # Message input form
            ├── MessageBubble.tsx  # User/assistant message bubble
            └── LogCard.tsx        # Visual card showing logged glucose/insulin/meal data
```

## License

MIT

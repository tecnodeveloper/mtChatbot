# Defending This Codebase — A Reading Guide

You did not write most of this code, and you do not know React or Next.js. That is a
fixable problem, because **defending a project is not the same as being able to build it
from scratch.** An examiner wants to know three things:

1. Can you explain what happens when a user does X? (trace a flow)
2. Can you point to the file where requirement FR-N lives? (map spec → code)
3. Can you justify a design decision, and admit a weakness honestly? (judgment)

None of those require you to know React. They require you to know **this repo's map**.
This guide gives you that map, plus the method professionals use to build one for any
unknown codebase.

---

## Part 0 — Where the code actually is

**Important:** this Claude session was opened on `/home/rdev/Projects/multiturn_chatbot`,
which is empty. The real project is:

```
/home/rdev/Projects/mtChatbot
```

Open your editor there. The repo has two halves:

| Folder | What it is | Language |
|---|---|---|
| `frontend/` | Next.js app — the UI **and** most of the server logic | TypeScript |
| `backend/` | Flask app — analytics processing + health check | Python |

And one database: **Supabase** (hosted PostgreSQL), schema defined in
`frontend/supabase/migrations/*.sql`.

So it is a **three-tier system**: Next.js (UI + API) → Supabase (data), with Flask as a
secondary analytics service. Memorise that sentence. It is the answer to "describe your
architecture".

---

## Part 1 — The method professionals use

When a senior engineer is dropped into an unknown repo, they do **not** read files
alphabetically. They do seven passes, each cheap, each answering one question. Here is
the method, and what each pass already told me about your repo.

### Pass 1 — "What kind of thing is this?" (5 minutes)

Read only: `package.json`, `README.md`, folder names at the top level.

You are looking for: the framework, the database, the external services, the scripts to
run it.

**Your answers:**
- Framework: **Next.js 16** with **React 18**, written in **TypeScript**
- Styling: **Tailwind CSS** + **Radix UI** (pre-built accessible components)
- Database/auth: **Supabase** (`@supabase/supabase-js`, `@supabase/ssr`)
- AI: **Vercel AI SDK** (`ai`, `@ai-sdk/google`, `@ai-sdk/openai`)
- Charts: **Recharts**
- Run it with: `npm run dev` in `frontend/`, `python app.py` in `backend/`

### Pass 2 — "Where does a user land?" (10 minutes)

Find the entry point. In Next.js the **folder structure IS the routing table** — this is
the single most useful fact for you, because it means you can read the URL map without
knowing React at all.

Rule: a file called `page.tsx` inside `app/some/path/` becomes the URL `/some/path`.
A folder in `(brackets)` is a *grouping* only — it does **not** appear in the URL.

**Your URL map:**

| URL | File |
|---|---|
| `/` | `app/page.tsx` |
| `/login` | `app/(auth)/login/page.tsx` |
| `/signup` | `app/(auth)/signup/page.tsx` |
| `/dashboard` | `app/(chat)/dashboard/page.tsx` ← **the main chat screen** |
| `/analytics` | `app/(chat)/analytics/page.tsx` |
| `/analytics/overview` | `app/(chat)/analytics/overview/page.tsx` |
| `/analytics/graphs` | `app/(chat)/analytics/graphs/page.tsx` |
| `/analytics/tables` | `app/(chat)/analytics/tables/page.tsx` |
| `/analytics/sessions` | `app/(chat)/analytics/sessions/page.tsx` |
| `/analytics/sessions/<id>` | `app/(chat)/analytics/sessions/[sessionId]/page.tsx` |
| `/templates` | `app/(chat)/templates/page.tsx` |
| `/account` | `app/account/page.tsx` |

### Pass 3 — "What are the server endpoints?" (10 minutes)

Same rule, different filename: a file called `route.ts` inside `app/api/...` becomes an
HTTP endpoint. This is your **backend inside the frontend** — the thing that confuses
people who expect Next.js to be "just the UI".

**Your API map (`frontend/app/api/`):**

| Endpoint | File | Purpose |
|---|---|---|
| `POST /api/chat` | `chat/route.ts` | **Sends the conversation to Gemini, streams the reply back** |
| `POST /api/chat/topic` | `chat/topic/route.ts` | Classifies a chat's topic (FR11) |
| `GET /api/analytics` | `analytics/route.ts` | Builds every analytics number (1510 lines — the biggest file in the repo) |
| `GET /api/analytics/summary` | `analytics/summary/route.ts` | Per-session summary rows |
| `POST /api/analytics/sessions/finalize-stale` | `analytics/sessions/finalize-stale/route.ts` | Closes abandoned sessions (FR14/FR17) |
| `GET /api/health` | `health/route.ts` | Proxies to the Flask backend's `/health` |
| `/api/auth/*` | `auth/login`, `auth/signup`, `auth/logout`, `auth/callback`, `auth/google`, `auth/google/callback` | Session handling via Supabase |

### Pass 4 — "What is the data?" (15 minutes)

Read the SQL. **The schema is the truest description of any system**, and SQL is the one
language in this repo you can read without learning a framework.

Files: `frontend/supabase/migrations/*.sql` (read them in date order; the later ones
amend the earlier ones).

**Your tables:**

| Table | Holds |
|---|---|
| `profiles` | One row per user (name, photo, settings) |
| `chats` | One row per conversation ("session") |
| `messages` | One row per message; has `role` (user/assistant), `content`, `response_time`, `topic_label`, `session_phase` |
| `feedback` | One row per user evaluation of an AI reply — rating, correctness, length preference |
| `domains` | The classified topic for a chat (one row per chat) |
| `analytics_summary` | Pre-computed per-session statistics |
| `prompts`, `presets`, `folders`, `files` | Sidebar / UI features |

Note how `messages` carries `response_time`, `topic_label` and `session_phase`. **That is
the analytics requirement showing up in the schema** — the data is captured at chat time,
not reconstructed later. That is a design decision you can defend.

### Pass 5 — "Trace one request end to end" (30 minutes — the highest-value hour you will spend)

Pick the single most important user action and follow it through every layer. If you can
do this for one flow, you can do it for the others, and this is what examiners probe.

**Do this for "user sends a message".** The full trace is in Part 3 below.

### Pass 6 — "What's unusual or broken here?" (20 minutes)

Every real codebase has scar tissue. Finding it *before* the examiner does turns a
weakness into evidence that you know your own system. Yours is in Part 5.

### Pass 7 — "Map the spec onto the files" (20 minutes)

Your requirements document is
`my-files/Functional requirement of Multi-chatbot using LLama3.pdf` — 22 FRs.
Whoever wrote this code left **`FR` tags in the comments**. Use them:

```bash
grep -rn "FR[0-9]" --include=*.ts --include=*.tsx --include=*.py frontend backend --exclude-dir=node_modules --exclude-dir=.next --exclude-dir=.venv
```

That command alone produces most of your spec→code table. Run it, paste the output into a
sheet, and fill the gaps by hand.

---

## Part 2 — The 18 files that matter

There are ~21,000 lines of source here. You do **not** need to read them all. These are
the ones worth knowing, in priority order. For each: what it does, and the one sentence
to say if an examiner opens it.

### Tier 1 — must know cold (read these properly)

**1. `frontend/app/(chat)/dashboard/page.tsx`** (~95 lines)
The chat screen. It is mostly *wiring*: it pulls state from two contexts, calls the
`useDashboard` hook for all the logic, and renders `<Sidebar>` and `<ChatUI>`.
*Say:* "This is the page component — it holds no business logic, it just composes the
sidebar and chat panel and passes the handlers down from the `useDashboard` hook."

**2. `frontend/hooks/use-dashboard.ts`** (634 lines) — **the brain of the chat side**
This is where sending a message actually happens: creating the chat row, saving the user
message, calculating session phase, calling `/api/chat`, streaming the reply, saving the
assistant message, and the feedback-lock logic.
*Say:* "All chat behaviour lives in this custom hook so the page component stays
presentational. `handleSendMessage` is the main entry point."
Read at minimum: `handleSendMessage`, `handleNewChat`, `handleFeedbackSubmitted`, and the
`isInputLocked` calculation at the top.

**3. `frontend/app/api/chat/route.ts`** (~110 lines) — **small, important, readable**
The server endpoint that talks to the AI. Picks a provider (Gemini by default, Ollama for
local Llama 3), defaults the model to `gemini-1.5-flash`, and streams the answer back.
*Say:* "This runs on the server so the API key never reaches the browser. It uses the
Vercel AI SDK's `streamText`, which is why replies appear word by word."
**Read this file line by line.** It is the single best file to be asked about.

**4. `frontend/app/api/analytics/route.ts`** (1510 lines) — the biggest file
Builds every analytics figure: ratings, accuracy by topic, response-time trends, phase
accuracy, length preference. Reads `feedback`, `messages`, `chats`, `domains` straight
from Supabase over REST and aggregates in JavaScript.
*Say:* "All analytics aggregation is done here in one route so the charts receive
ready-to-render JSON. It's long because each FR's metric is computed in its own block."
Do not read all 1510 lines. Read the first 80, then skim for the comment headers.

**5. `frontend/supabase/migrations/20260802000000_complete_fyp_and_ui_schema.sql`** (144 lines)
The main schema. Short, plain SQL, defines most of your tables.
*Say:* "This is the authoritative schema; the earlier migrations are the initial version
and the later ones are permission and enum fixes."

**6. `backend/app.py`** (396 lines)
The Flask service. Endpoints: `/health`, `/api/analytics`, `/api/templates`, `/api/chat`.
*Say:* "Flask runs the Python-side analytics pipeline and the health check the UI uses to
show the 'backend offline' state."
⚠️ **Know this:** the UI calls Next's `/api/chat`, **not** Flask's `/api/chat`. Flask's
chat endpoint exists but is not what the running app uses. See Part 5.

### Tier 2 — know what they do (skim)

**7. `frontend/context/chat-context.tsx`** (139 lines)
Holds the in-memory state shared across the UI: the list of chats, the current chat id,
the selected provider/model, whether a send is in flight.
*Say:* "React Context — it's the app-wide store for chat state, so any component can read
the current conversation without props being threaded through."

**8. `frontend/context/auth-context.tsx`** (237 lines)
Same idea for the logged-in user. Exposes `user`, loading state, login/logout.

**9. `frontend/db/chats.ts`** (136 lines)
Thin data-access layer: `getChats`, `createChat`, `createMessage`, `submitFeedback`,
`getUserFeedback`… all talking to Supabase from the browser.
*Say:* "This is the data access layer — every table read/write from the client goes
through here instead of being scattered through components."

**10. `frontend/lib/feedback-service.ts`**
Validates and writes a feedback row (rating, correctness, length preference).

**11. `frontend/lib/finalize-session.ts`** (255 lines)
Closes a chat session and writes its `analytics_summary` row (FR14/FR17).

**12. `frontend/lib/classify-topic.ts`**
The canonical topic list — `MachineLearning`, `DeepLearning`, `HealthcareAI`,
`PowerSystems`, `E-commerceAI`, `Other` — plus keyword heuristics (FR11/FR15/FR22).
Its Python twin is `backend/analytics/scripts/topics.py`. **Same list, two languages** —
that is a duplication you should be ready to acknowledge.

**13. `frontend/lib/ai-providers.ts`**
The provider/model dropdown data. Shows Gemini models **and** "Local Llama 3 (Ollama)".
This file is your evidence that Llama 3 support exists even though Gemini is the default.

**14. `frontend/hooks/use-analytics.ts`** (229 lines)
Fetches the analytics data for the dashboard, polls the health endpoint, falls back to the
Flask endpoint if the Next route fails.

**15. `backend/analytics/scripts/feedback_processor.py`** (286 lines)
The Python analytics aggregation — the Flask equivalent of the big Next analytics route.

### Tier 3 — know the shape only (do not read)

**16. `frontend/components/analytics/graphs/chart-*.tsx`** — eight Recharts charts, one
per metric. They all follow the same pattern: receive an array of objects, render a chart.
*Say:* "Each chart is a presentational component — it takes pre-computed data from the
analytics API and renders it with Recharts. No logic in them."

**17. `frontend/components/analytics/tables/table-*.tsx`** — same, but tables.

**18. `frontend/app/components/ui/*`** — buttons, dialogs, inputs. Generic Radix/Tailwind
wrappers, not specific to your project. *Say:* "Shared UI primitives."

---

## Part 3 — The three flows to memorise

### Flow A — "What happens when I type a message and press Enter?"

This is the question you are most likely to get. Learn it as a nine-step story:

1. `ChatInput` (`components/chat/chat-input.tsx`) captures the text and calls the
   `onSendMessage` prop.
2. That prop came from `app/(chat)/dashboard/page.tsx`, which got it from
   `hooks/use-dashboard.ts` → **`handleSendMessage(content)`**.
3. `handleSendMessage` creates a chat row first if this is a brand-new conversation
   (`createChat` in `db/chats.ts`).
4. It computes **session phase** from the message count — turns 1–2 = `start`, 3–5 =
   `middle`, 6+ = `end` (**FR16**).
5. It saves the user's message to the `messages` table (`createMessage`).
6. On the first message of a chat it classifies the topic and stores it in `domains`
   (**FR11/FR15**).
7. It `fetch`es **`POST /api/chat`** with the whole message array — *this is what makes it
   multi-turn: the full history is sent every time, not just the latest line.*
8. `app/api/chat/route.ts` picks the provider, calls Gemini through the AI SDK's
   `streamText`, and returns a streaming response. The hook reads that stream chunk by
   chunk and updates the UI as text arrives.
9. When the stream ends, the assistant message is saved to `messages` with its
   `response_time`, and the feedback panel for that reply appears — **the input locks
   until the user evaluates it** (`isInputLocked`).

**If you only memorise one thing, memorise step 7.** "Multi-turn" is the name of your
project, and the answer to "how is it multi-turn?" is: the client sends the entire
conversation array to the model on every request, so the model sees the full context.

### Flow B — "How does feedback get collected and stored?"

1. After each AI reply, `components/feedback/feedback-panel.tsx` renders under the message.
2. The user picks rating / correctness / length preference.
3. `lib/feedback-service.ts` → `submitFeedback()` validates and writes a row to the
   `feedback` table, carrying `chat_id` and `message_id`.
4. `handleFeedbackSubmitted` in `use-dashboard.ts` adds that message id to
   `evaluatedMessageIds`, which unlocks the input box.

### Flow C — "How does the analytics page get its numbers?"

1. `/analytics` → `app/(chat)/analytics/page.tsx` renders, calls `useAnalytics()`.
2. `hooks/use-analytics.ts` fetches `GET /api/analytics?user_id=...`.
3. `app/api/analytics/route.ts` queries Supabase for that user's `chats`, `messages`,
   `feedback`, `domains`, aggregates everything in memory, returns one JSON object.
4. That object is handed to the chart and table components, which just render it.
5. Separately, `use-analytics.ts` polls `/api/health`, which proxies to Flask. If Flask is
   down, the UI shows `backend-offline-view.tsx` instead of broken charts.

---

## Part 4 — The Next.js vocabulary you need (and nothing more)

You said you don't want to learn React. Fine. Here is the minimum set of ideas — about
twenty minutes of reading — that lets you talk about this code credibly.

| Term | What to say |
|---|---|
| **Component** | A function that returns the markup for a piece of UI. `ChatUI`, `Sidebar`, `FeedbackPanel` are components. |
| **Props** | The arguments passed into a component. `<ChatUI onSendMessage={...} />` passes `onSendMessage` as a prop. |
| **State** (`useState`) | A value a component remembers between redraws. When it changes, the UI redraws automatically. |
| **Hook** | A reusable function holding logic and state, named `use…`. `useDashboard` is a custom hook — it is just where the logic was moved to keep the page file small. |
| **Context** | App-wide shared state, so you don't pass props through ten levels. `chat-context.tsx`, `auth-context.tsx`. |
| **`"use client"`** | A line at the top of a file meaning "this runs in the browser". Files without it run on the server. **Learn to check this line** — it tells you *where* the code executes. |
| **App Router** | Next.js's routing: folders under `app/` become URLs; `page.tsx` = a page, `route.ts` = an API endpoint, `layout.tsx` = a wrapper shared by the pages inside. |
| **`(folder)`** | A route group — organisation only, invisible in the URL. |
| **`[folder]`** | A dynamic segment — `[sessionId]` matches any value and gives it to the page as a parameter. |
| **Server vs client** | API keys live in server files (`route.ts`) and never reach the browser. This is why `/api/chat` exists instead of calling Gemini from the UI. |
| **Streaming** | The server sends the answer in pieces so text appears progressively rather than all at once. |
| **`@/`** | An import shortcut for the project root, configured in `tsconfig.json`. |
| **Tailwind** | The `className="flex h-screen bg-background"` strings are utility CSS classes, not custom CSS. |
| **Supabase** | Hosted PostgreSQL + auth. The app talks to it over a REST API; `anon key` is the public key, `service role key` is the admin key (server only). |

That table is enough to answer "explain this file" for 90% of the repo.

---

## Part 5 — Landmines in *your* repo (find them before the examiner does)

These are real observations from reading your code. Each one is a trap **and** an
opportunity: raising it yourself reads as mastery.

### 1. There are two component folders, and both are live

You have `frontend/components/…` **and** `frontend/app/components/…`, with 44 overlapping
filenames. This is the single easiest way to embarrass yourself — explaining a file that
isn't the one running.

How it actually resolves: `tsconfig.json` maps `@/*` to `./app/*` **first**, then `./*`.
So `@/components/ui/button` finds `app/components/ui/button.tsx`.

But it is mixed:
- Many files in `app/components/` are **one-line re-export shims** that forward to
  `components/` (e.g. `app/components/chat/chat-ui.tsx` is literally
  `export { ChatUI } from "../../../components/chat/chat-ui";`).
- Some are **real, stale duplicates**. `app/components/feedback/feedback-panel.tsx` (193
  lines) and `components/feedback/feedback-panel.tsx` (199 lines) are *different files*,
  and the one actually running is the `components/` copy — because
  `components/chat/message-list.tsx` imports it with a **relative** path
  (`../feedback/feedback-panel`), which bypasses the alias entirely. The `app/components/`
  copy is dead code and still says "required every 2 turns" where the live one says
  "required after each response".

**Your rule when opening any component:** check whether the twin exists. If
`app/components/X` is one line, the real code is in `components/X`. If both are real, look
at how the *importing* file spells the import — relative paths win, `@/` goes to `app/`
first.

*If asked:* "The `app/components` tree is a legacy layer from an earlier structure; most
of it is re-export shims and a few stale duplicates. Consolidating it into a single
`components/` tree is the first cleanup I'd do."

### 2. The project is named for Llama 3 but runs on Gemini

`app/layout.tsx` still sets the title "MultiTurn AI - Chatbot using Llama 3", while
`app/api/chat/route.ts` defaults to `gemini-1.5-flash`.

*Say:* "The spec specified LLaMA 3; my supervisor approved Gemini as a substitute because
of hosting constraints. The provider layer is pluggable — `lib/ai-providers.ts` still
exposes a local Llama 3 option through Ollama, and `/api/chat` routes to it when selected.
Only the default changed."

That is a strong answer: it shows the substitution was an *architecture* decision, not a
shortcut. **Be able to point at the Ollama branch in `app/api/chat/route.ts` while saying
it.**

### 3. Flask has a `/api/chat` endpoint the UI never calls

`backend/app.py` has a full chat implementation. The frontend's `fetch("/api/chat")` hits
the **Next.js** route. So Flask's chat code is dormant.

*Say:* "The Python service was the original chat backend; chat later moved into the Next.js
route so the streaming and the API key handling live in one place. Flask now serves the
analytics pipeline and the health check — `hooks/use-analytics.ts` still falls back to the
Flask analytics endpoint if the Next route fails."

Don't claim it's unused *and* pretend you didn't notice. Owning it is the defence.

### 4. The topic classifier exists twice

`frontend/lib/classify-topic.ts` and `backend/analytics/scripts/topics.py` hold the same
topic codes and heuristics in two languages. A shared source would be better.
*Say:* "Known duplication — the two analytics paths needed the same canonical topic list.
In a production version I'd derive both from one JSON definition."

### 5. Security gaps (there is an audit in the repo)

`SECURITY-AUDIT.md` at the repo root documents 22 findings. The headline one, in your own
words:

> Several server routes — `/api/analytics`, `/api/analytics/summary`, `/api/chat` — take
> the `user_id` from the query string and trust it, while holding the Supabase **service
> role key**, which bypasses row-level security. So in principle one user could request
> another user's analytics by changing the id in the URL.

*Say:* "This is a known limitation for the prototype. The correct pattern already exists
in the codebase — `app/api/chat/topic/route.ts` and `lib/finalize-session.ts` authenticate
the caller server-side with `getUser()` instead of trusting a query parameter. Rolling that
out to the remaining routes, plus tightening the `profiles` row-level-security policy, is
the fix."

An examiner who hears that gets a student who understands authentication, not one who
forgot it. **This is the most valuable paragraph in this whole document.** Do not hide the
audit — it is evidence of rigour.

### 6. Smaller things worth knowing

- **Dual polling:** `use-analytics.ts` polls health every 6s and data every 5s — roughly
  72 database queries a minute per open analytics tab. Should be one interval, or
  server-pushed. *Known, not fixed.*
- **No `AbortController`** on the analytics fetch, so a fast filter change can race.
- **Flask CORS is fully open** and its `secret_key` regenerates on restart (sessions don't
  survive a restart). Fine for a demo, wrong for production.
- **Google OAuth is currently non-functional** — `package.json` pins
  `@supabase/ssr@^0.0.10`, which only calls `cookies.get/set/remove`, but
  `lib/supabase/server.ts`, `lib/supabase/middleware.ts` and `proxy.ts` supply only
  `getAll`/`setAll`. The adapters are never invoked, so no server-side session is read.
  `lib/supabase/route.ts` supplies **both** shapes and therefore works — it's the fix
  template. Email/password login is unaffected. **If OAuth is in your demo script, either
  fix this first or demo email login.**

---

## Part 6 — Questions you will be asked, and how to answer

**"Explain your architecture."**
> Three tiers. Next.js serves both the UI and the server API routes under `app/api/`.
> Supabase is the database and auth provider. A Flask service handles the Python analytics
> pipeline and a health endpoint. The browser never holds the AI API key — all model calls
> go through the server route.

**"What makes it multi-turn?"**
> Every request to `/api/chat` carries the full message array, not just the newest message,
> so the model receives the whole conversation as context. The history is also persisted in
> the `messages` table, so reopening a chat restores it. *(Open `use-dashboard.ts` and point
> at the `messages` array being built.)*

**"Why Gemini and not Llama 3?"**
> Approved substitution — see landmine 2 above. Mention the pluggable provider layer and
> the Ollama path.

**"Show me where requirement FR-N is implemented."**
> Run the `grep -rn "FR[0-9]"` command from Pass 7 **before** the viva and keep the table
> printed next to you. Most FRs are tagged in the comments.

**"Why is the analytics route 1500 lines?"**
> Honest answer: each metric is computed in its own block and they accumulated in one file.
> It works and is easy to trace, but it should be split into one module per metric. Say
> that — don't defend it as good design.

**"Did you write this code?"**
> Answer honestly in whatever way is true for you and your institution's rules. What
> protects you is not the answer to this question, it's being able to do the next thing
> they ask: trace a flow, find a file, explain a decision, change something live.

**"Add a field / change something" (live modification)**
> This is the real test. Practise two small changes end-to-end *before* the viva:
> 1. Add a new topic (e.g. `"Robotics"`) — `lib/classify-topic.ts`,
>    `backend/analytics/scripts/topics.py`, and the enum migration under
>    `supabase/migrations/`. You'll touch all three tiers, which is exactly the point.
> 2. Add a new field to the feedback form — `components/feedback/feedback-panel.tsx`,
>    `lib/feedback-service.ts`, and a SQL column.
> If you can do those two, you can survive any "change it" request.

---

## Part 7 — A five-day plan

**Day 1 — Make it run.** `npm run dev` in `frontend/`, `python app.py` in `backend/`. Fix
whatever breaks. Click every page. Open browser DevTools → Network tab, send a message,
and *watch the `/api/chat` request go out.* Seeing the actual request teaches more than
reading ten files.

**Day 2 — Routes and schema.** Build the URL table and the API table yourself (Passes 2
and 3) — don't just read mine. Then read all the `.sql` migrations and draw the tables and
their foreign keys on paper.

**Day 3 — Flow A.** Trace "send a message" with the file open, from `chat-input.tsx` to
the `messages` table. Put a `console.log` at each step and watch them fire in order. Write
the nine steps out from memory at the end of the day.

**Day 4 — Flows B and C, plus the FR grep.** Build the spec→code table.

**Day 5 — The two live modifications from Part 6, and rehearse the landmines in Part 5
out loud.** Each one should take you under 30 seconds to explain.

---

## The one-paragraph version

> This is a multi-turn AI chatbot with a feedback-driven analytics module. The frontend and
> the main API are a Next.js 16 app in `frontend/`; data and auth are Supabase; a Flask
> service in `backend/` runs the Python analytics pipeline and the health check. Sending a
> message goes `chat-input.tsx` → `use-dashboard.ts:handleSendMessage` → `POST /api/chat` →
> Gemini via the Vercel AI SDK, streamed back and saved to the `messages` table with its
> response time and session phase. After each reply the user must submit an evaluation,
> which writes to `feedback`; the analytics route aggregates those rows into the charts.
> Known limitations: a duplicated component tree, the server routes trust a client-supplied
> `user_id`, and the Google OAuth path is blocked by a `@supabase/ssr` version mismatch.

If you can say that paragraph fluently and then answer two follow-ups about any clause in
it, you can defend this project.

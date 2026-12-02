# Flask → Next.js Migration: Audit and Execution Plan

**Date:** 2 Dec 2026 · **Repo:** `mtChatbot` @ `d5fafef` (`feat/google-auth-and-provider-cleanup`)
**Status:** Phase 1 (audit) is complete. **No project file has been changed.** Waiting for your approval.

Every fact below was checked against the code or measured on the running app with your local database
(10 chats, 74 messages, 32 feedback rows, 10 topic rows, 6 summaries).

---

## 0. Verdict

The migration is **safe and small**. Flask contributes no number the dashboard displays. It has
**two live connections** to the frontend: the health check and an incomplete backup for analytics. The
real work is in three places your prompt already names: the health check, the dashboard's offline gating,
and the security and completeness of `/api/analytics`.

---

## 1. Corrections to the prompt's assumptions

| The prompt says | What the code shows | Effect on the plan |
|:--|:--|:--|
| `backend/feedback_processor.py` | It's at `backend/analytics/scripts/feedback_processor.py` | None |
| `app/analytics/page.tsx` | It's at `app/(chat)/analytics/page.tsx` | None |
| "`lib/analytics-metrics.ts` must remain the primary analytics engine" | The engine is `app/api/analytics/route.ts` (1,498 lines). `lib/analytics-metrics.ts` holds the shared formula and value checks it calls | **Both** are preserved; neither gets rewritten |
| Analytics has "4 tabs" | The page has 4 tabs (Overview, Tables, Graphs, Sessions). `topics_module` is in the response but **no component displays it** (it's only typed in `hooks/use-analytics.ts:69`) | Kept in the response anyway, as the prompt requires |
| The Flask fallback is a backup | It returns **6 of 10 sections**: no `tables`, `graphs`, `sessions` or `topics_module` | Removing it loses nothing the tabs can use |

---

## 2. Migration inventory

### 2.1 Flask endpoints (`backend/app.py`, port 5000)

| Endpoint | What it does | Used? | Replacement | Frontend depends on it? | Test |
|:--|:--|:--|:--|:--|:--|
| `GET /health`, `/api/health` (`:151`) | `api` is always `true` (`:155`). `chart_service` is true if a Python file imports. `data_source` asks Supabase for 1 row | **Yes**: Next.js `/api/health` calls it every 6 s per open tab | A real Supabase check inside Next.js `/api/health` | **Yes**: decides whether the dashboard is shown | Pipeline Suite 1 |
| `GET /api/analytics` (`:201`) | pandas version, 6 of 10 sections | **Only if** Next.js `/api/analytics` fails (`use-analytics.ts:153-161`) | Nothing (Next.js `/api/analytics` already produces all 10) | Backup only | `backend/tests/test_analytics.py` |
| `POST /api/chat` (`:226`) | Gemini streaming, saving, topic guessing | **No caller** | Already exists: Next.js `/api/chat` | No | None |
| `GET /api/templates` (`:212`) | 5 hardcoded templates | **No caller** | Already exists: `lib/template-service.ts` | No | None |
| `GET /` (`:147`) | Text banner | **No caller** | None needed | No | None |

**Capabilities only Python has:** none in use. Flask's Gemini-based topic guessing (`app.py:49-90`) is
only reachable through the unused `/api/chat`. The topic classifier and the AI-error taxonomy both have
TypeScript twins tested against the same `shared/*.json` fixtures (14 and 9 cases).

### 2.2 Next.js route handlers (12)

| Route | Methods | Who the request belongs to | Problem |
|:--|:--|:--|:--|
| `api/analytics` | GET | **`user_id` from the URL**, service-role key | 🔴 Any user's analytics can be read (Stage 5) |
| `api/analytics/summary` | GET | **`chat_id` from the URL**, service-role key | 🔴 Any chat's saved summary can be read (Stage 5) |
| `api/analytics/summary` | POST | `getUser()` + ownership check (`lib/finalize-session.ts`) | ✅ The pattern to copy |
| `api/analytics/sessions/finalize-stale` | POST | `getUser()` | ✅ |
| `api/chat/topic` | POST | `getUser()` | ✅ |
| `api/chat` | POST | **None** | 🟠 Anyone can use your Gemini key. Out of scope; reported only |
| `api/health` | GET | n/a | Calls Flask (Stage 1) |
| `api/auth/login`, `logout`, `signup` | POST | Route client | ✅ |
| `api/auth/callback`, `google`, `google/callback` | GET/POST | OAuth | Google sign-in is already broken (`@supabase/ssr` 0.0.10 cookie-adapter mismatch). Out of scope |

### 2.3 Frontend API calls (10)

| Caller | Endpoint | Touched by the migration? |
|:--|:--|:--|
| `hooks/use-analytics.ts:103` | `GET /api/health` (every 6 s) | **Yes**: new response format |
| `hooks/use-analytics.ts:151` | `GET /api/analytics?user_id=…` (every 5 s) | **Yes**: server checks the sign-in |
| `hooks/use-analytics.ts:156` | `GET localhost:5000/api/analytics` (backup) | **Removed** |
| `components/analytics/sessions/session-detail-view.tsx:57` | `POST /api/analytics/summary` | No |
| `hooks/use-dashboard.ts:191, 297, 334` | `finalize-stale`, `chat/topic`, `chat` | No |
| `lib/auth.ts:6, 23, 60, 77` | `auth/google`, `login`, `signup`, `logout` | No |

### 2.4 How code reaches Supabase

| Method | Where | Row-level security |
|:--|:--|:--|
| Browser client (`lib/supabase.ts`, `@supabase/ssr` 0.0.10 `createBrowserClient`) | Chat, messages, feedback writes, sidebar | Enforced |
| Route client (`lib/supabase/route.ts`) + `getUser()` | finalize-session, finalize-stale, chat/topic, auth routes | Enforced |
| Direct database calls with the **service-role key** | `api/analytics`, `api/analytics/summary` GET, part of finalize-session, **Flask** | **Bypassed.** Safe only if the server identifies the user itself |
| `lib/supabase/server.ts`, `middleware.ts`, `proxy.ts` | Supply only `getAll`/`setAll`, which 0.0.10 never calls | Broken already; **not used** by this plan |

### 2.5 The 10 analytics response sections (baseline, your data)

| Section | Contents | Displayed by |
|:--|:--|:--|
| `summary` | total_feedback 32, average_rating 3.34, last_updated | Overview cards |
| `stats` | ratings, correctness %, **accuracy** {81.3, strict 50.0, 32 rated}, length_distribution | Overview cards, insights |
| `trends` | 7 day-of-week points | Overview trend charts |
| `recent_feedback` | 10 rows | Overview feedback table and modal |
| `topics` | 6 rows | Overview topic chart |
| `raw_data_count` | 32 | Overview coverage |
| `tables` | 6 tables: topic_accuracy 6, reply_correctness 32, phase_accuracy 3, response_time_summary, rating_distribution 4, length_preference 3 | Tables tab (6 components) |
| `graphs` | 7 data sets: 6 / 6 / 3 / 32 / 32 / 4 / 3 points + totals | Graphs tab (7 Recharts components) |
| `sessions` | kpis (10 sessions), 10 session records with timelines, selected_session, 3 insights | Sessions tab (4 components) |
| `topics_module` | kpis, 6 topics, distribution, comparison, 3 insights | Not displayed; kept |

Baseline saved outside the repo (it contains your chat text): `/tmp/claude-1000/-home-rdev-Projects-mtChatbot/11299df9-3c44-4609-99f8-65893857b035/scratchpad/baseline/`.
It has 4 variants: all, `time_range=week`, `time_range=all`, and one session.

### 2.6 Health-state consumers (all change in Stages 1–2)

| File | Current behaviour |
|:--|:--|
| `app/api/health/route.ts` | Calls `localhost:5000/health`, 3 s timeout |
| `hooks/use-analytics.ts:85-138` | Expects `services.api / chart_service / data_source`; type `BackendHealthDetails` |
| `hooks/use-analytics.ts:219-224` | The 5 s refresh only runs while health = healthy |
| `app/(chat)/analytics/page.tsx:106-143` | Unhealthy → **all 4 tabs disabled and the offline screen shown, even when data is already loaded** |
| `components/analytics/header.tsx:64, 88` | Tooltips say "Python backend and chart services" |
| `components/analytics/backend-offline-view.tsx` | Receives `healthDetails` but never displays its fields |

### 2.7 Tests and fixtures

| Test | Covers | Baseline result |
|:--|:--|:--|
| `npm test` → `test-analytics-metrics.mjs` | Accuracy formula, value checks, failed-attempt rule | ✅ pass |
| `npm test` → `test-topic-fixtures.mjs` (`shared/topic-fixtures.json`) | TypeScript topic classifier | ✅ 14/14 |
| `npm test` → `test-ai-error-fixtures.mjs` (`shared/ai-error-fixtures.json`) | TypeScript error taxonomy | ✅ 9/9 |
| `scripts/test-analytics-pipeline.mjs` (9 suites, live app) | Health, auth, all tabs, summary, date filter | **69 passed, 4 failed.** All 4 failures are Suite 7 and predate the migration: the hard-coded `KNOWN_CHAT_ID` doesn't exist in your database, and it posts without a sign-in, so it gets 401 |
| `backend/tests/test_analytics.py` | The Python side of the shared fixtures | Removed with `backend/`; the TypeScript side keeps running in `npm test` |
| `npm run build` | Production build | **Not yet run.** It's the first step of Stage 0, so existing errors aren't blamed on the migration |

### 2.8 Flask and Python footprint

| Item | Action |
|:--|:--|
| `backend/` (9 tracked files: `app.py`, `analytics/scripts/*.py`, `tests/`, `pyproject.toml`, `uv.lock`) | Remove from git |
| `backend/.venv` (**286 MB**, untracked) | Delete. **Needs your OK** (D3) |
| `frontend/app/api/health/route.ts` (4 references) | Rewrite |
| `frontend/hooks/use-analytics.ts` (7) | Remove the backup fetch; new health format |
| `frontend/components/analytics/header.tsx` (2) | Tooltip text |
| `frontend/scripts/test-analytics-pipeline.mjs` (1) | Update the health suite |
| `frontend/.env.example` (1: `NEXT_PUBLIC_API_URL`) | Remove the line |
| `README.md` (29) | Rewrite the Flask sections |
| `.claude/launch.json` (`backend` entry) | Remove the entry |
| `mt-TemporyFiles/DEFENSE-GUIDE.md`, `SECURITY-AUDIT.md` (untracked, yours) | **Not touched.** They're historical documents; you decide |
| Submitted `.docx` / `.ppt` | **Not touched** (frozen) |
| `shared/*.json` | **Kept.** Still used by `npm test` |
| Environment files (`.env`, `.env.local`) | Contain no `NEXT_PUBLIC_API_URL`; nothing to remove |
| CI | None exists |

---

## 3. Risks found during the audit

| # | Risk | Evidence | How the plan handles it |
|:--|:--|:--|:--|
| **R1** | 🔴 **The seed script wipes your real account** | `scripts/seed-analytics.mjs:162-176` deletes **every chat** of `TARGET_EMAIL`, hard-coded to your own email | **I will never run it as-is.** Test data comes from a scratchpad copy pointed at a test account only |
| **R2** | The sign-in check on the server has never been proven in a browser on this setup | `@supabase/ssr` is 0.0.10; `server.ts` is known to be broken; `route.ts` supplies both cookie formats | Stage 5 is proven with a real browser sign-in **before** anything depends on it. If cookies aren't readable, I stop and report instead of locking you out |
| **R3** | Once analytics requires a sign-in, the pipeline test has none | Suites 2–9 call `?user_id=` with no cookie and would all get 401 | The test signs in as a **local test account** using credentials in a gitignored file (D1) |
| R4 | Data cut off at 1,000 rows | `supabase/config.toml:15` `max_rows = 1000`; `domains` and `analytics_summary` are fetched for all users (`route.ts:65,67`) | Stage 4: query only the user's own rows, page through results, and prove it with a 2,500-row test |
| R5 | The health check and the data can disagree | Measured: health **503** while `/api/analytics` returned **200** | Stage 2: health problems no longer hide data that's already loaded |
| R6 | Chat can't be verified end to end if Gemini is failing | 5 of your stored replies are Gemini timeouts | Chat is checked in Stage 7. A Gemini failure is reported as such, not as a migration fault |
| R7 | Google sign-in is already broken | See 2.2 | Out of scope. Email/password is what gets verified |

---

## 4. Execution plan

Each stage ends with checks. **If a check fails, I stop and fix it before the next stage.** Nothing is deleted until Stage 6.

| Stage | Change | Files | Proof of success |
|:--|:--|:--|:--|
| **0. Pre-flight** | No source changes. Run `npm run build` to find existing errors. Create the local test account and seed it (D1) | none (test data only goes to the local DB) | Build result recorded. The test account shows data in the API |
| **1. Health check** | `/api/health` becomes a real Supabase check from Next.js: returns `{status, database, latency_ms, timestamp, error?}` with HTTP 200 or 503 and a 2.5 s timeout. No Python, no chart-service check. The check function is unit-tested against an unreachable address. Hook and type move to the new format; header tooltips say "database"; pipeline Suite 1 updated | `app/api/health/route.ts`, `lib/` (small helper + test), `hooks/use-analytics.ts`, `components/analytics/header.tsx`, `scripts/test-analytics-pipeline.mjs` | With **Flask stopped**: health → 200. The unreachable-database unit test → unhealthy. `tsc`, `npm test` pass |
| **2. Dashboard gating** | The offline screen and disabled tabs appear only when **no data has loaded**. When a refresh fails but data exists, the data stays and a small notice appears, styled like the existing amber notice. The 5 s refresh rule is unchanged | `app/(chat)/analytics/page.tsx` (+ the notice) | Browser: the 4 tabs work with Flask stopped. A failed refresh keeps the data |
| **3. Remove the backup** | Delete the port-5000 fallback and `NEXT_PUBLIC_API_URL` | `hooks/use-analytics.ts`, `frontend/.env.example` | Browser network log: **0 requests to :5000** |
| **4. Complete data** | One paging helper fetches every row in 1,000-row pages. `domains` and `analytics_summary` are queried only for the user's own chats. No formula changes | `app/api/analytics/route.ts`, `lib/` (helper + test) | Unit test: 2,500 rows across 3 pages all returned. **Analytics output identical to the baseline** (all 4 variants; only `last_updated` may differ) |
| **5. Security** | `/api/analytics` and `/api/analytics/summary` GET identify the user from the sign-in, using finalize-session's pattern: route client + `getUser()` + the `sb-access-token` fallback. Not signed in → 401. A different `user_id` in the URL → 403. The service-role key stays on the server. Pipeline test signs in as the test account; Suite 7 points at a chat that exists so it actually tests something | `app/api/analytics/route.ts`, `app/api/analytics/summary/route.ts`, `scripts/test-analytics-pipeline.mjs` | No cookie → 401. Test account → its own data. Test account asking for your ID → **403**. Browser dashboard works when signed in |
| **6. Remove Flask** | `git rm -r backend`, delete `backend/.venv` (D3), remove the launch entry, rewrite the README sections. Search the code for `5000`, `NEXT_PUBLIC_API_URL`, `Flask`, `chart_service`, `python` | `backend/`, `.claude/launch.json`, `README.md` | Search finds **0 matches** in code. Every remaining mention is listed with its reason |
| **7. Full verification, port 5000 closed** | `npx tsc --noEmit`, `npm test`, `npm run build`, the pipeline test. In the browser as the test account: all 4 tabs, filters, refresh, console errors, network log; sign in and out, send a chat (Gemini), submit feedback, finalize a session | none | Every result reported as it actually came out |
| **8. Regression report** | Compare the final analytics with the baseline; write the migration report; optionally ADR-0009 (D5) | report in `mt-TemporyFiles/` | Section-by-section comparison table |

**Commits:** one per stage on `feat/google-auth-and-provider-cleanup`, each only after its checks pass (D4).
**Not pushed.**

### What stays exactly as it is
Every analytics formula, all 10 response sections, and all tables, graphs, sessions, styling and layout.
The polling intervals (5 s data, 6 s health), chat, feedback, finalization and the database schema are
unchanged too. The only visible changes are the two header tooltips, the dashboard staying usable when a
refresh fails, and the small refresh-failed notice.

---

## 5. Decisions I need from you

| # | Decision | My recommendation |
|:--|:--|:--|
| **D1** | Create a **local-only test account** (`migration-test@mtchatbot.test`, generated password kept in gitignored `frontend/.env.test.local`) and fill it with sample data using a scratchpad copy of the seed script (the original is never run, because of R1) | **Yes.** It's needed for the automated pipeline test after the security fix and for browser checks. It only touches the local database |
| **D2** | At the end, **you** sign in once with your own account to look at your real dashboard. I can't use your password | Yes |
| **D3** | Delete `backend/.venv` (286 MB, untracked, can't be recovered from git) | Yes. It's recreated by `uv sync` if ever needed |
| **D4** | Commit after each verified stage, not pushed | Yes |
| **D5** | Write ADR-0009 (supersedes ADR-0001). Your ADRs are now in `mt-TemporyFiles/my-files/ADR/`, which git currently shows as deleted from `my-files/` | Yes, in the same folder as the other ADRs. Tell me which folder is correct |
| **D6** | `/api/chat` has no sign-in check (2.2) | Leave it for a separate change; reported only |

---

## 6. Acceptance criteria → stage

| Criterion | Stage | Note |
|:--|:--|:--|
| Flask removed; port 5000 not required | 3, 6, 7 | |
| Next.js handles health checks directly | 1 | |
| Supabase unchanged | all | No schema change, no deletions. Test data only for the test account |
| `/api/analytics` is the only analytics source; 10 sections; formulas kept | 3, 4, 8 | Output compared with the baseline |
| Overview, Tables, Graphs, Sessions work; Recharts render | 2, 7 | Browser checks as the test account; you check your real account |
| No mock data | 4, 8 | Comparison against real data |
| Authentication, chat with Gemini, feedback, sessions keep working | 7 | Email/password only (Google sign-in was already broken). Chat depends on Gemini being available |
| Users can only see their own analytics | 5 | 401 / 403 tests |
| Pagination and complete data | 4 | 2,500-row test plus the baseline comparison |
| No Flask references in code | 6 | |
| `tsc`, tests, build pass | 0, 7 | Existing build errors (if any) reported separately |
| Works with Flask stopped | 1–7 | Flask is stopped from Stage 1 onward |

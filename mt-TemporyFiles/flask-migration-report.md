# Flask → Next.js Migration: Final Report

**Date:** 2 Dec 2026 · **Branch:** `feat/google-auth-and-provider-cleanup` · **Not pushed**
**Result:** Flask is removed. The app runs as one Next.js project with Supabase, and every check
was run with nothing on port 5000.

## Commits (one per verified stage)

| Stage | Commit | What changed | Proof |
|:--|:--|:--|:--|
| 0 Pre-flight | (no code) | Baseline build passes; local test account created and filled with sample data through a guarded copy of the seed script | Your real account's row checksums identical before and after |
| 1 Health | `d8da255` | `/api/health` checks Supabase from Next.js `{status, database, timestamp}`, 200/503 | With Flask stopped: 503 → **200**. Unit-tested healthy, failing and unreachable cases |
| 2 Gating | `e13da44` | The offline screen appears only when nothing has loaded; a failed refresh keeps the data and shows a notice | Simulated outage in the browser: data stays, **no tab disabled** |
| 3 Fallback | `a7ebe96` | Removed the browser's retry against `localhost:5000` and `NEXT_PUBLIC_API_URL` | Simulated 500: **0 requests** to port 5000 |
| 4 Completeness | `3fcdf14` | Reads every row past the 1,000-row limit; topics and summaries fetched only for the user's chats | 2,532-reply account: **1,000 → 2,532** feedback, **500 → 2,532** replies, 0 duplicates. Your account identical to the baseline in all 4 variants |
| 5 Security | `72b2ce4` | Analytics and summary GET take the user from the sign-in: 401 / 403 / 404 | Not signed in → 401 (it used to return your data). Test account asking for yours → 403. Works with an expired `sb-access-token` |
| 6 Removal | `b7c6fbe` | Deleted `backend/` (3,005 lines + 287 MB virtual environment); README rewritten | Search finds no Flask reference in code |
| 7 Verification | (no code) | Build, tests, full user flow | See below |

## Final verification (port 5000 closed)

| Check | Result |
|:--|:--|
| `npx tsc --noEmit` | ✅ passes |
| `npm test` | ✅ 5/5 suites (metrics, health, pagination with 2,500 rows, topic fixtures, error fixtures) |
| `npm run build` | ✅ passes, 26 routes (same as the baseline; the edge-runtime notice predates this work) |
| Pipeline test | ✅ **74 passed, 0 failed.** The baseline was 69 + 4 failures; those 4 came from the old test's missing chat ID and missing sign-in, not app bugs, and now pass |
| Overview / Tables / Graphs / Sessions | ✅ 6 charts + table / **6 tables** / **7 charts** / sessions; no `NaN` or `undefined` |
| Sign in, sign out | ✅ email/password; after sign-out analytics returns 401 |
| Finalize session | ✅ 200 |
| Feedback storage | ✅ valid 201; `'none'` rejected (400); posing as another user blocked (403) |
| Failed AI reply | ✅ error card shown, input not locked, not counted as a reply |
| **Chat with Gemini** | ⚠️ **Gemini returned an empty response** (shown as HTTP 502 UPSTREAM_5XX). `/api/chat` itself answered 200, and no migration commit touched the chat path. See "Open issues" |
| Your real data | ✅ unchanged throughout (checksums verified after every write step) |

## Analytics: nothing changed except completeness and access

- All **10 response sections** are kept. Your real account's output was compared field by field
  with the baseline: **identical** in all 4 variants (all time, week, all, one session).
- After that comparison, the only change to `route.ts` is the sign-in block. No calculation line
  changed (`git diff 3fcdf14..HEAD`).

## Open issues (not caused by the migration)

| # | Issue | Evidence | Suggested next step |
|:--|:--|:--|:--|
| 1 | **Chat fails: Gemini returns nothing** | The default model is `gemini-1.5-flash`. Your stored history already has 5 Gemini timeouts from 3 Nov. Google has retired the Gemini 1.5 models, which would explain it | Check the model list in `lib/ai-providers.ts` against Google's current models and test with your key. **Important before a live demo** |
| 2 | `/api/chat` has no sign-in check | Anyone can use your Gemini key through it | Separate security fix (D6) |
| 3 | Missing tab icon `/img/TabIconMultiturnAI.png` (404) | Shows on every page load | Add the file or fix the path |
| 4 | Google sign-in doesn't work | `@supabase/ssr` 0.0.10 cookie-adapter mismatch | Separate fix |

## What you still need to do

1. **D5: tell me where ADR-0009 should go.** Git tracks `my-files/ADR/`, but that folder is deleted
   in your working tree; identical copies of all 9 files are in the untracked `mt-TemporyFiles/my-files/ADR/`.
2. **D2: sign in with your own account** and look at the dashboard. Expect the same numbers as
   before: 81.3% accuracy, 32 feedback, 10 sessions.
3. **Push** when you're ready. Nothing has been pushed.

## Left in place on purpose

- Your `my-files/` deletions and `mt-TemporyFiles/`: untouched, not committed.
- The local test account `migration-test@mtchatbot.test` and the gitignored `frontend/.env.test.local`,
  both needed by the pipeline test.
- `.claude/launch.json` (untracked): the desktop app's dev-server entry.
- `*.py[cod]` lines in `.gitignore`: harmless, and removing them could un-ignore files.

## Incident during Stage 0

Running `next build` while `next dev` was running corrupted Turbopack's persistent cache, and the
dev server entered a crash-and-reload loop (`Next.js package not found`). It was fixed by deleting
the generated `frontend/.next` (4.1 GB, gitignored, rebuilt automatically). Builds since then ran
with the dev server stopped.

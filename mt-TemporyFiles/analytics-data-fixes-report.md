# Analytics Data Fixes: Design Gaps Closed

**Date:** 2 Dec 2026 · **Branch:** `feat/google-auth-and-provider-cleanup` (uncommitted) · **Data:** your local Supabase (1 user, 10 chats, 74 messages, 32 feedback rows)

Every number in the "Before → After" columns comes from calling `/api/analytics` on your running app
against your real database, once before and once after the change. None of the figures are estimates.

---

## Summary

| # | Design gap | Bug it caused | Changes today's numbers? |
|:--|:--|:--|:--|
| **A** | The chat side treats a failed AI attempt as "not a reply"; the analytics treated it as a reply | 5 timeouts counted as replies: wrong response time, coverage, topic count, pending feedback | **Yes, 10 figures change** |
| **B** | The word "accuracy" meant two different formulas on different screens | The Overview card said **50.0%** while the panel under it, the Tables and the Sessions tab said **81.3%** | **Yes, the headline card** |
| **C** | The ER diagram defines enums for feedback; the database accepted any text, and the analytics guessed what bad values meant | One invalid row would read *Correct* on Overview, *Incorrect* in Tables, and be dropped in per-topic accuracy | **No.** Your 32 rows are clean. The fix stops this from ever happening |
| ~~4~~ | ~~`session_phase` back-filled to `'middle'`~~ | **Dropped. No real effect on your data** (see the end of this report) | Would change 0 rows |

---

## Fix A: Failed AI attempts were counted as model replies

### The design gap
When Gemini fails (timeout, quota, 5xx), `hooks/use-dashboard.ts:527` saves the error text as an
**assistant message** with the failure duration as `response_time`. This is deliberate (FR10 logs the
attempt). The chat side then recognises these rows with `isAIErrorContent()` and **excludes them from
the feedback lock**, because a failure can't be rated.

The analytics side never used that rule. To it, a timeout looked like an ordinary reply, so the two
halves of the system disagreed about what a "reply" is.

### Evidence it was live in your data
5 of your 37 assistant rows are failures: `⚠️ AI request timed out after 20 seconds`, stored with
1.17s to 1.61s as their "response time". Four of them make up an entire "New Chat" each (prompts *hello*,
*ai*, *summarize this document*, *explain this code*). One is the 5th turn of *Feature Engineering &
Model Selection*.

### Before → After (real)

| Dashboard figure | Before | After |
|:--|:--|:--|
| Average response time | 6.31 s | **7.09 s** |
| Median response time | 6.29 s | **7.10 s** |
| Measured responses / trend-graph points | 37 | **32** |
| Total AI responses | 37 | **32** |
| Feedback coverage | 86.5% | **100%** (every real reply was rated) |
| Topics identified | 6 | **5** (the phantom "Other" from *hello* / *ai* is gone) |
| Replies shown as "pending feedback" | 5 | **0** (the UI cannot rate a failure) |
| Insight "sessions pending finalization" | "4 completed chat sessions are eligible…" | Gone. Those 4 chats contain no reply to summarise |
| *Feature Engineering* session, live view | 5 replies · 7.36 s | **4 replies · 8.80 s** |

**Strongest proof:** the summary already **saved** for *Feature Engineering* (on 24 Oct) says
**4 replies, 8.8 s**. Before the fix, the live dashboard showed **5 replies, 7.36 s** for the same
session. **After the fix, the live view and the saved summary agree exactly.**

### Second bug in the same gap (finalization)
`lib/finalize-session.ts` required the *latest assistant message* to have feedback before a manual
finalize. If that message was a failure, no feedback could ever be given, so the session **could not be
finalized manually**. Failures are now excluded there too.

### What changed
- `lib/ai-errors.ts`: new `isFailedAttempt(message)`, built on the existing `isAIErrorContent`, so the chat and the analytics now share **one rule**
- `app/api/analytics/route.ts`: failed attempts are filtered out at load, and their count is reported: *"(5 failed attempts excluded)"* on the response-time table
- `lib/finalize-session.ts`: same filter, so saved summaries and the mandatory-feedback check ignore failures

The failed attempts stay in the database and still appear in the chat history. Only the analytics stops calling them replies.

---

## Fix B: Two different formulas were both called "accuracy"

### The design gap
FR17 asks for "accuracy" per reply, topic and phase. Neither the spec nor the submitted document defines it.
The code had two definitions and used the same word for both:

| Screen | Formula used | Showed (your data) |
|:--|:--|:--|
| Overview → **Accuracy rate** card | Correct ÷ total | **50.0%** |
| Overview → insight panel *on the same page* | (Correct + Partial) ÷ total | **81.3%** |
| Tables, Graphs, Sessions KPI, saved summaries | (Correct + Partial) ÷ total | **81.3%** |
| Topics module | both, as "strict accuracy" and "helpfulness" | 50.0% / 81.3% |

An examiner looking at the Overview page saw two different "accuracy" figures for the same 32 rows.

### The decision
**Accuracy = (Correct + Partial) ÷ rated replies × 100.** This is the formula already used in 7 of the 8
places, and it's what the graph and table captions in your **submitted screenshots** say ("Correct + Partial").
So the frozen documents stay correct. Correct-only is still shown, but always labelled **strict accuracy**.

### Before → After (real)

| Overview card | Before | After |
|:--|:--|:--|
| Value | 50.0% | **81.3%**, the same figure as Tables, Graphs, Sessions and the insight panel |
| Subtitle | "16 strictly correct (32 evaluated)" | "16 correct + 10 partial of 32 rated · strict 50.0%" |
| Tooltip | "Strict accuracy formula: Correct / Evaluated" | "Accuracy formula: (Correct + Partial) ÷ rated replies × 100. Strict accuracy counts Correct only…" |

The Overview card and insight panel also stopped rebuilding counts from **rounded percentages**
(`Math.round(pct/100 × total)`). They now use the exact counts from the API.

### What changed
- `lib/analytics-metrics.ts` (**new**): `accuracyPct()` and `strictAccuracyPct()`. Every accuracy on every screen, plus the saved session summary, now calls these two functions. Your class diagram shows one `AnalyticsEngine.computeMetrics()`, and the code now has one implementation of it.
- Saved summaries now also store `strict_accuracy_rate` next to `accuracy_rate`
- `components/analytics/overview-stats.tsx`, `performance-insights.tsx`: show the shared figure and formula

---

## Fix C: The database didn't enforce the ER diagram, and the analytics invented values

### The design gap
Your ER diagram (Figure 2.4 / slide 14) defines:
`correctness Enum('correct','partial','Incorrect')`, `length_type Enum('short','To the point','lengthy')`, `rating Enum(1–4)`.

The real database had `correctness TEXT`, `length_type TEXT` (any string, or none) and `rating CHECK 1–5`.
`db/chats.ts` even wrote `"none"` when a value was missing. On the reading side, `route.ts` had
**11 places** that invented values: missing correctness became `"correct"`, missing rating became `4`,
missing length became `"to_the_point"`. Each screen guessed differently:

| Where | One row with `correctness = "none"` became |
|:--|:--|
| Overview card (`route.ts:824`) | **Correct** |
| Reply-correctness table (`:933`, `:1021`) | **Incorrect** |
| Per-topic / per-phase accuracy (`:342`, `:433`) | no bucket, **but still in the denominator** |

### Honest effect on your data
**None of your current numbers change.** All 32 feedback rows hold valid values, because the live feedback
panel only offers valid choices. The effect of this fix is protective, and it's proven below:

| Test (on your real database, inside a transaction that was rolled back) | Before | After |
|:--|:--|:--|
| Insert `correctness = 'none'` | accepted | **rejected** by `feedback_correctness_check` |
| Insert feedback with no correctness (FR12 says it's mandatory) | accepted | **rejected** by `feedback_evaluation_complete` |
| Insert `rating = 5` (the UI scale is 1–4) | accepted | **rejected** |
| Insert a valid row | accepted | accepted |
| Old spellings `'Correct'`, `'To the point'` | stored as typed | normalised to `correct`, `to_the_point` |
| Your 32 real rows | n/a | **untouched** (16 / 10 / 6 before and after) |

| Unit test (`npm test`) | Before | After |
|:--|:--|:--|
| Rows `correct, partial, incorrect, "none", NULL` → accuracy | depended on the screen | **66.7%** everywhere; the 2 invalid rows show as **Unrated** and are left out of the denominator |

### What changed
- `lib/analytics-metrics.ts`: `parseCorrectness / parseLengthType / parseRating` return the value or `null`, and never guess. `validateFeedbackValues()` rejects incomplete feedback **before** it is written.
- `app/api/analytics/route.ts`: all 11 invented defaults removed; accuracy denominators count only rated rows
- `lib/feedback-service.ts`, `db/chats.ts`: validate before insert; the `"none"` placeholder is gone
- Reply table and session timeline: an invalid row shows a dashed **"Unrated"** badge. The table's badge used to fall through to **"Incorrect"** for anything it didn't recognise.
- `supabase/migrations/20261202000000_feedback_values_match_erd.sql` (**new**): normalises, then adds the three CHECK constraints. "Must be complete" is `NOT VALID`: it applies to every new row and leaves any legacy row without a verdict as it was recorded, instead of inventing one. (Feedback rows are insert-only in this codebase, so that's safe.)

This makes the database match your submitted ER diagram. The capitalisation of `'Incorrect'` / `'To the point'` in the diagram is cosmetic; the stored values are the lowercase codes the app has always used.

---

## Dropped: the `session_phase` back-fill fix

I proposed this earlier: the August migration added `session_phase DEFAULT 'middle'`, so older messages
would read "middle". I checked your data before writing any code:

- All 74 messages were created **after** that migration (4 Oct to 3 Nov 2026)
- I recomputed every message's phase from its position in the chat: **74 of 74 match the stored phase**

A repair would have changed **0 rows**, so I didn't write it. You asked for no fixes without real effect.

---

## Nothing in the frozen documents is contradicted

| Diagram | Effect |
|:--|:--|
| ER diagram | The database now **enforces** its enums (Fix C) |
| Class diagram, `AnalyticsEngine` | Now has **one** accuracy implementation (Fix B) |
| Sequence diagram | Unchanged: still Browser → `/api/chat` → Gemini, with Supabase writes |
| Graph/table captions in the screenshots ("Correct + Partial") | Still true. That formula is now the only "accuracy" (Fix B) |

---

## Verification run

| Check | Result |
|:--|:--|
| `tsc --noEmit` | passes |
| `npm test` (new script: metrics + topic fixtures + AI-error fixtures) | **3/3 suites pass** |
| `/api/analytics` against your real DB, before vs after | figures as tabled above |
| Migration dry-run on your real DB, rolled back | normalises, rejects 3 bad inserts, accepts a valid one, leaves the 32 rows intact |
| Overview card in the browser | **Not checked.** The page needs a sign-in, and the only account is your real email. Please sign in and look at the card |

## Still to do (your call)

1. **Apply the migration.** It's written and dry-run, but **not applied**: `supabase migration up` (or `supabase db reset` locally).
2. **Look at the Overview card** after signing in: it should read **81.3%** with "strict 50.0%" underneath.
3. **Commit.** Nothing is committed. `git status` also lists deletions under `my-files/` that were there before this work (they look like your move into `mt-TemporyFiles/`). Decide those separately so they don't slip into this commit.
4. `.claude/launch.json` is new. It only tells the desktop app how to start `npm run dev`.

## For the viva

> "Failed AI attempts are logged for FR10 but are not replies. The analytics now uses the same rule
> as the chat lock, so response-time statistics only measure answers the model actually gave."

> "Accuracy has one definition, (Correct + Partial) over rated replies, computed by one function and
> shown with its formula. Strict accuracy, correct only, is reported next to it and labelled as such."

> "The database enforces the ER diagram's enums and FR12's mandatory feedback, so an invalid verdict
> can't be stored, and the dashboard never guesses what a missing value meant."

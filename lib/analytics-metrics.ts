/**
 * Canonical feedback vocabulary and accuracy formula for the analytics module.
 * FR17 / FR18: every card, table, graph and saved session summary reads feedback through this file,
 * so the same feedback rows always produce the same numbers on every screen.
 */

export const CORRECTNESS_VALUES = ["correct", "partial", "incorrect"] as const;
export type Correctness = (typeof CORRECTNESS_VALUES)[number];

export const LENGTH_TYPES = ["short", "to_the_point", "lengthy"] as const;
export type LengthType = (typeof LENGTH_TYPES)[number];

export type Rating = 1 | 2 | 3 | 4;

/**
 * Stored correctness verdict, or null when the row holds no valid verdict.
 * A missing or unrecognised value is reported as unrated — never guessed as correct or incorrect.
 */
export function parseCorrectness(value: unknown): Correctness | null {
  const v = typeof value === "string" ? value.trim().toLowerCase() : "";
  return (CORRECTNESS_VALUES as readonly string[]).includes(v) ? (v as Correctness) : null;
}

/** Stored length preference, or null when the row holds no valid value. */
export function parseLengthType(value: unknown): LengthType | null {
  const v = typeof value === "string" ? value.trim().toLowerCase().replace(/\s+/g, "_") : "";
  return (LENGTH_TYPES as readonly string[]).includes(v) ? (v as LengthType) : null;
}

/** Stored 1–4 rating, or null when the row holds no valid rating. */
export function parseRating(value: unknown): Rating | null {
  const r = Number(value);
  return Number.isInteger(r) && r >= 1 && r <= 4 ? (r as Rating) : null;
}

/**
 * FR12: every feedback submission carries all three answers. Returns them normalised, or throws
 * before the write so an invalid value never reaches the database. The database enforces the same
 * rule (migration 20261202000000_feedback_values_match_erd.sql).
 */
export function validateFeedbackValues(input: {
  rating?: unknown;
  correctness?: unknown;
  length_type?: unknown;
}): { rating: Rating; correctness: Correctness; length_type: LengthType } {
  const rating = parseRating(input.rating);
  const correctness = parseCorrectness(input.correctness);
  const length_type = parseLengthType(input.length_type);
  if (rating === null || correctness === null || length_type === null) {
    throw new Error(
      "Feedback needs a 1–4 rating, a correctness verdict (correct, partial or incorrect) and a length type (short, to_the_point or lengthy).",
    );
  }
  return { rating, correctness, length_type };
}

export interface CorrectnessTally {
  correct: number;
  partial: number;
  incorrect: number;
}

/** Display label for a verdict; "Unrated" when the row holds none. */
export function correctnessLabel(c: Correctness | null): "Correct" | "Partial" | "Incorrect" | "Unrated" {
  if (c === "correct") return "Correct";
  if (c === "partial") return "Partial";
  if (c === "incorrect") return "Incorrect";
  return "Unrated";
}

/** Adds one verdict to a tally; unrated rows are not counted. */
export function addVerdict(tally: CorrectnessTally, c: Correctness | null): void {
  if (c) tally[c] += 1;
}

/** Number of replies that carry a correctness verdict — the denominator of every accuracy figure. */
export function ratedCount(t: CorrectnessTally): number {
  return t.correct + t.partial + t.incorrect;
}

export const ACCURACY_FORMULA = "(Correct + Partial) ÷ rated replies × 100";
export const STRICT_ACCURACY_FORMULA = "Correct ÷ rated replies × 100";

const pct = (part: number, whole: number) => Number(((part / whole) * 100).toFixed(1));

/**
 * Accuracy, the one figure the dashboard calls "accuracy": a partially correct reply counts as accurate.
 * Null when no reply in scope has been rated, so an empty scope is never shown as 0%.
 */
export function accuracyPct(t: CorrectnessTally): number | null {
  const rated = ratedCount(t);
  return rated > 0 ? pct(t.correct + t.partial, rated) : null;
}

/** Strict accuracy: only fully correct replies count. Always labelled "strict" where shown. */
export function strictAccuracyPct(t: CorrectnessTally): number | null {
  const rated = ratedCount(t);
  return rated > 0 ? pct(t.correct, rated) : null;
}

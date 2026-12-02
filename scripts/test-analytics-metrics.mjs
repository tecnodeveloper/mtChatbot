import assert from "node:assert";
import {
  accuracyPct,
  addVerdict,
  correctnessLabel,
  parseCorrectness,
  parseLengthType,
  parseRating,
  strictAccuracyPct,
  validateFeedbackValues,
} from "../lib/analytics-metrics.ts";
import { formatAIErrorContent, isFailedAttempt } from "../lib/ai-errors.ts";

console.log("Running analytics metrics tests...");

// Stored values: valid spellings are normalised, anything else is unrated — never guessed
assert.strictEqual(parseCorrectness("correct"), "correct");
assert.strictEqual(parseCorrectness(" Partial "), "partial");
assert.strictEqual(parseCorrectness("INCORRECT"), "incorrect");
for (const bad of ["none", "", null, undefined, "yes", 1]) {
  assert.strictEqual(parseCorrectness(bad), null, `correctness ${JSON.stringify(bad)} must be unrated`);
}
assert.strictEqual(parseLengthType("To the point"), "to_the_point");
assert.strictEqual(parseLengthType("none"), null);
assert.strictEqual(parseLengthType(null), null);
assert.strictEqual(parseRating(4), 4);
for (const bad of [0, 5, null, undefined, 2.5, "x"]) {
  assert.strictEqual(parseRating(bad), null, `rating ${JSON.stringify(bad)} must be missing`);
}
assert.strictEqual(correctnessLabel(null), "Unrated");

// One formula: the real local data (16 correct, 10 partial, 6 incorrect)
const real = { correct: 16, partial: 10, incorrect: 6 };
assert.strictEqual(accuracyPct(real), 81.3);
assert.strictEqual(strictAccuracyPct(real), 50);
assert.strictEqual(accuracyPct({ correct: 0, partial: 0, incorrect: 0 }), null, "empty scope is not 0%");

// Regression: a row with no valid verdict used to read Correct (Overview), Incorrect (Tables) and
// nothing-but-still-in-the-denominator (per-topic/phase). It must now be excluded everywhere.
const tally = { correct: 0, partial: 0, incorrect: 0 };
for (const value of ["correct", "partial", "incorrect", "none", null]) addVerdict(tally, parseCorrectness(value));
assert.deepStrictEqual(tally, { correct: 1, partial: 1, incorrect: 1 });
assert.strictEqual(accuracyPct(tally), 66.7, "unrated rows stay out of the denominator");

// Failed AI attempts are not replies
const errorBody = formatAIErrorContent({ message: "AI request timed out after 20 seconds.", retryable: true });
assert.strictEqual(isFailedAttempt({ role: "assistant", content: errorBody }), true);
assert.strictEqual(isFailedAttempt({ role: "user", content: errorBody }), false);
assert.strictEqual(isFailedAttempt({ role: "assistant", content: "A real answer." }), false);

// FR12: incomplete feedback never reaches the database
assert.deepStrictEqual(
  validateFeedbackValues({ rating: 3, correctness: "Partial", length_type: "To the point" }),
  { rating: 3, correctness: "partial", length_type: "to_the_point" },
);
assert.throws(() => validateFeedbackValues({ rating: 3, correctness: "none", length_type: "short" }));
assert.throws(() => validateFeedbackValues({ rating: 5, correctness: "correct", length_type: "short" }));

console.log("All analytics metrics tests PASSED!");

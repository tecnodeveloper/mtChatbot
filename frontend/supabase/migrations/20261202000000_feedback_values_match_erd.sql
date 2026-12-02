-- Feedback values must match the ER diagram (Figure 2.4): correctness and length_type are enums and
-- rating is 1–4. Until now both text columns accepted any string or none, and rating allowed 5, so the
-- analytics had to guess what an invalid row meant — and three screens guessed three different ways.

-- 1. Normalise spelling variants of valid values (e.g. 'Correct', 'To the point').
UPDATE public.feedback
SET correctness = lower(btrim(correctness))
WHERE correctness IS NOT NULL AND correctness <> lower(btrim(correctness));

UPDATE public.feedback
SET length_type = replace(lower(btrim(length_type)), ' ', '_')
WHERE length_type IS NOT NULL AND length_type <> replace(lower(btrim(length_type)), ' ', '_');

-- 2. Anything still invalid (e.g. the old 'none' placeholder) carries no verdict. Store it as NULL,
--    which the analytics reports as unrated instead of counting it as correct or incorrect.
UPDATE public.feedback
SET correctness = NULL
WHERE correctness NOT IN ('correct', 'partial', 'incorrect');

UPDATE public.feedback
SET length_type = NULL
WHERE length_type NOT IN ('short', 'to_the_point', 'lengthy');

-- 3. Only the ER diagram's values may be stored.
ALTER TABLE public.feedback DROP CONSTRAINT IF EXISTS feedback_correctness_check;
ALTER TABLE public.feedback
  ADD CONSTRAINT feedback_correctness_check
  CHECK (correctness IN ('correct', 'partial', 'incorrect'));

ALTER TABLE public.feedback DROP CONSTRAINT IF EXISTS feedback_length_type_check;
ALTER TABLE public.feedback
  ADD CONSTRAINT feedback_length_type_check
  CHECK (length_type IN ('short', 'to_the_point', 'lengthy'));

-- 4. FR12: feedback is mandatory and complete — a 1–4 rating, a correctness verdict and a length type.
--    NOT VALID: enforced for every new row (feedback is insert-only), while legacy rows that never had
--    a verdict stay as recorded rather than being given an invented one.
ALTER TABLE public.feedback DROP CONSTRAINT IF EXISTS feedback_evaluation_complete;
ALTER TABLE public.feedback
  ADD CONSTRAINT feedback_evaluation_complete
  CHECK (correctness IS NOT NULL AND length_type IS NOT NULL AND rating BETWEEN 1 AND 4)
  NOT VALID;

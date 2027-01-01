import { ORIGIN_MONDAY, isMonday, parseWeekId, puzzleIdFor } from "./weeks.js";

// Keep these in sync with the app: categoryName values in categories.json and the Difficulty enum.
// A mismatch makes the app reject the puzzle, so it's better to fail here, when you add it.
export const CATEGORIES = ["Mystery", "geography", "wordplay", "Numbers", "Tricks"] as const;
export const DIFFICULTIES = ["easy", "medium", "hard"] as const;
// `image` isn't supported: the image would have to be bundled inside the app.
export const QUESTION_TYPES = ["textInput", "multipleChoice"] as const;

export type Difficulty = (typeof DIFFICULTIES)[number];
export type QuestionType = (typeof QUESTION_TYPES)[number];
export type Language = "en" | "fr";

/** The text that differs per language. */
export interface LanguageContent {
  title: string;
  question: string;
  correctAnswer: string;
  knownWrongAnswers: string[];
  hint: string[];
  explanation: string;
  options?: string[]; // multipleChoice only
}

/** What is stored in Mongo: one document per week. */
export interface ChallengeDoc {
  weekId: string; // Monday, YYYY-MM-DD: the same string the app computes with WeekClock.weekID()
  puzzleId: number;
  category: string;
  difficulty: Difficulty;
  questionType: QuestionType;
  en: LanguageContent;
  fr: LanguageContent;
}

// ------------------------------------------------------------------ parsing

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

const isNonEmptyString = (v: unknown): v is string => typeof v === "string" && v.trim().length > 0;
const isStringArray = (v: unknown): v is string[] =>
  Array.isArray(v) && v.every((x) => typeof x === "string");

/** Case-insensitive match against CATEGORIES; returns the canonical spelling or null. */
export function canonicalCategory(name: unknown): string | null {
  if (typeof name !== "string") return null;
  const wanted = name.trim().toLowerCase();
  return CATEGORIES.find((c) => c.toLowerCase() === wanted) ?? null;
}

function parseLanguage(
  name: Language,
  raw: unknown,
  questionType: QuestionType,
  errors: string[],
): LanguageContent | null {
  if (!isRecord(raw)) {
    errors.push(`${name} is required`);
    return null;
  }
  const before = errors.length;

  for (const field of ["title", "question", "correctAnswer", "explanation"] as const) {
    if (!isNonEmptyString(raw[field])) errors.push(`${name}.${field} must be a non-empty string`);
  }

  const wrong = raw.knownWrongAnswers;
  if (wrong !== undefined && !isStringArray(wrong)) {
    errors.push(`${name}.knownWrongAnswers must be an array of strings`);
  }

  const hint = raw.hint;
  if (!isStringArray(hint) || hint.length === 0 || hint.some((h) => h.trim() === "")) {
    errors.push(`${name}.hint must be a non-empty array of non-empty strings`);
  }

  const options = raw.options;
  if (questionType === "multipleChoice" && (!isStringArray(options) || options.length < 2)) {
    errors.push(`${name}.options must be an array of at least 2 strings for multipleChoice`);
  }

  if (errors.length > before) return null;

  const content: LanguageContent = {
    title: (raw.title as string).trim(),
    question: (raw.question as string).trim(),
    correctAnswer: (raw.correctAnswer as string).trim(),
    knownWrongAnswers: ((wrong as string[] | undefined) ?? []).map((s) => s.trim()).filter(Boolean),
    hint: (hint as string[]).map((s) => s.trim()),
    explanation: (raw.explanation as string).trim(),
  };
  if (questionType === "multipleChoice") content.options = (options as string[]).map((s) => s.trim());
  return content;
}

export type ParseResult = { ok: true; value: ChallengeDoc } | { ok: false; errors: string[] };

/** Validates a POST body and returns a clean, typed document (or every problem found). */
export function parseChallenge(body: unknown): ParseResult {
  const errors: string[] = [];
  const b = isRecord(body) ? body : {};

  const weekMs = parseWeekId(b.weekId);
  if (weekMs === null) errors.push("weekId must be a valid date formatted YYYY-MM-DD");
  else if (!isMonday(weekMs)) errors.push("weekId must be a Monday");
  else if (weekMs < ORIGIN_MONDAY) errors.push("weekId must be on or after 2020-01-06");

  const category = canonicalCategory(b.category);
  if (category === null) errors.push(`category must be one of: ${CATEGORIES.join(", ")}`);

  const difficulty = DIFFICULTIES.find((d) => d === b.difficulty);
  if (difficulty === undefined) errors.push(`difficulty must be one of: ${DIFFICULTIES.join(", ")}`);

  const questionType =
    b.questionType === undefined ? "textInput" : QUESTION_TYPES.find((q) => q === b.questionType);
  if (questionType === undefined) {
    errors.push(`questionType must be one of: ${QUESTION_TYPES.join(", ")} (image puzzles need bundled assets)`);
  }

  const en = parseLanguage("en", b.en, questionType ?? "textInput", errors);
  const fr = parseLanguage("fr", b.fr, questionType ?? "textInput", errors);

  if (
    errors.length > 0 ||
    weekMs === null ||
    category === null ||
    difficulty === undefined ||
    questionType === undefined ||
    en === null ||
    fr === null
  ) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    value: {
      weekId: b.weekId as string,
      puzzleId: puzzleIdFor(weekMs),
      category,
      difficulty,
      questionType,
      en,
      fr,
    },
  };
}

// ----------------------------------------------------------- response shape

/** One language of a challenge, in exactly the shape of the app's bundled puzzles.json. */
export function toAppFormat(doc: ChallengeDoc, lang: Language) {
  const t = doc[lang];
  return {
    puzzles: [
      {
        id: doc.puzzleId,
        category: doc.category,
        difficulty: doc.difficulty,
        title: t.title,
        questionType: doc.questionType,
        question: t.question,
        correctAnswer: t.correctAnswer,
        knownWrongAnswers: t.knownWrongAnswers ?? [],
        hint: t.hint,
        explanation: t.explanation,
        ...(t.options && t.options.length > 0 ? { options: t.options } : {}),
      },
    ],
  };
}

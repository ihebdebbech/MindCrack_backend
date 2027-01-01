import { Schema, model } from "mongoose";
import { CATEGORIES, DIFFICULTIES, QUESTION_TYPES } from "../lib/challenge.js";
import type { ChallengeDoc, LanguageContent } from "../lib/challenge.js";

// Text that differs per language. Everything else (category, difficulty, type) is shared.
const languageSchema = new Schema<LanguageContent>(
  {
    title: { type: String, required: true, trim: true },
    question: { type: String, required: true, trim: true },
    correctAnswer: { type: String, required: true, trim: true },
    knownWrongAnswers: { type: [String], default: [] },
    hint: { type: [String], required: true },
    explanation: { type: String, required: true, trim: true },
    options: { type: [String], default: undefined }, // only for multipleChoice
  },
  { _id: false },
);

const weeklyChallengeSchema = new Schema<ChallengeDoc>(
  {
    weekId: { type: String, required: true, unique: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    puzzleId: { type: Number, required: true },
    category: { type: String, required: true, enum: CATEGORIES },
    difficulty: { type: String, required: true, enum: DIFFICULTIES },
    questionType: { type: String, required: true, enum: QUESTION_TYPES },
    en: { type: languageSchema, required: true },
    fr: { type: languageSchema, required: true },
  },
  { timestamps: true },
);

export const WeeklyChallenge = model<ChallengeDoc>("WeeklyChallenge", weeklyChallengeSchema);

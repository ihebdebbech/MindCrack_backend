import { Router } from "express";
import type { Request, RequestHandler, Response } from "express";
import { requireAdmin } from "../lib/auth.js";
import { parseChallenge, toAppFormat } from "../lib/challenge.js";
import type { ChallengeDoc } from "../lib/challenge.js";
import { currentWeekIdUTC, isWeekOpen, parseHistory, parseWeekId } from "../lib/weeks.js";
import { WeeklyChallenge } from "../models/WeeklyChallenge.js";

export const weeklyChallengesRouter = Router();

// Forwards rejected promises to the error handler (needed on Express 4, harmless on Express 5).
const wrap =
  (fn: (req: Request, res: Response) => Promise<unknown>): RequestHandler =>
  (req, res, next) => {
    fn(req, res).catch(next);
  };

const isDuplicateKeyError = (err: unknown): boolean =>
  typeof err === "object" && err !== null && "code" in err && (err as { code: unknown }).code === 11000;

// ---------------------------------------------------------------------------
// 1) Add a weekly challenge (admin only)
//    POST /api/weekly-challenges                  -> 201, or 409 if that week already has one
//    POST /api/weekly-challenges?overwrite=true   -> replaces the week's challenge
// ---------------------------------------------------------------------------
weeklyChallengesRouter.post(
  "/weekly-challenges",
  requireAdmin,
  wrap(async (req, res) => {
    const parsed = parseChallenge(req.body);
    if (!parsed.ok) {
      res.status(400).json({ errors: parsed.errors, requestId: req.id });
      return;
    }
    const doc = parsed.value;

    if (req.query.overwrite === "true") {
      await WeeklyChallenge.findOneAndUpdate(
        { weekId: doc.weekId },
        { $set: doc },
        { upsert: true, runValidators: true, returnDocument: "after" },
      );
      res.json({ ok: true, weekId: doc.weekId, puzzleId: doc.puzzleId, overwritten: true });
      return;
    }

    try {
      await WeeklyChallenge.create(doc);
    } catch (err) {
      if (isDuplicateKeyError(err)) {
        res.status(409).json({
          error: `A challenge already exists for ${doc.weekId}. Use ?overwrite=true to replace it.`,
          requestId: req.id,
        });
        return;
      }
      throw err;
    }
    res.status(201).json({ ok: true, weekId: doc.weekId, puzzleId: doc.puzzleId });
  }),
);

// ---------------------------------------------------------------------------
// 2) Fetch a week's challenge + earlier ones (public, called by the app)
//    GET /api/weekly-challenge?week=YYYY-MM-DD&history=10
//        week    = the Monday (defaults to the current UTC week)
//        history = how many earlier challenges to include (default 10, 0 = none, max 52)
//    -> { weekId, en, fr, past: [ { weekId, en, fr }, ... ] }   (past: oldest first)
// ---------------------------------------------------------------------------
weeklyChallengesRouter.get(
  "/weekly-challenge",
  wrap(async (req, res) => {
    const weekId = req.query.week === undefined ? currentWeekIdUTC() : req.query.week;
    const weekMs = parseWeekId(weekId);
    if (typeof weekId !== "string" || weekMs === null) {
      res.status(400).json({ error: "week must be a date formatted YYYY-MM-DD", requestId: req.id });
      return;
    }
    if (!isWeekOpen(weekMs)) {
      res.status(404).json({ error: "No challenge for this week", requestId: req.id });
      return;
    }

    const doc = await WeeklyChallenge.findOne({ weekId }).lean<ChallengeDoc | null>();
    if (!doc) {
      res.status(404).json({ error: "No challenge for this week", requestId: req.id });
      return;
    }

    // Earlier weeks, so a user who missed some still gets them. All of them are in the past
    // (weekId < requested week), so this can never leak an upcoming puzzle.
    const history = parseHistory(req.query.history);
    const past =
      history > 0
        ? (
            await WeeklyChallenge.find({ weekId: { $lt: weekId } })
              .sort({ weekId: -1 })
              .limit(history)
              .lean<ChallengeDoc[]>()
          ).reverse() // oldest first
        : [];

    // Lets a CDN/proxy (e.g. Cloudflare) absorb the Monday rush instead of hitting Mongo every time.
    res.set("Cache-Control", "public, s-maxage=300, stale-while-revalidate=600");
    res.json({
      weekId: doc.weekId,
      en: toAppFormat(doc, "en"),
      fr: toAppFormat(doc, "fr"),
      past: past.map((p) => ({ weekId: p.weekId, en: toAppFormat(p, "en"), fr: toAppFormat(p, "fr") })),
    });
  }),
);

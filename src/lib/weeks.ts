const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK_MS = 7 * DAY_MS;
export const ORIGIN_MONDAY = Date.UTC(2020, 0, 6); // Monday 2020-01-06
const ID_BASE = 100_000; // weekly puzzle ids start here: no collision with bundled puzzle ids
const MAX_UTC_OFFSET_MS = 14 * 60 * 60 * 1000; // UTC+14 is the earliest local midnight on Earth

const HISTORY_DEFAULT = 10;
const HISTORY_MAX = 52;

/** "YYYY-MM-DD" -> UTC midnight in ms, or null if it's not a real calendar date. */
export function parseWeekId(weekId: unknown): number | null {
  if (typeof weekId !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(weekId)) return null;
  const [y, m, d] = weekId.split("-").map(Number) as [number, number, number];
  const ms = Date.UTC(y, m - 1, d);
  const date = new Date(ms);
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) {
    return null; // e.g. 2026-02-31
  }
  
  return ms;
}

export function isMonday(ms: number): boolean {
  return new Date(ms).getUTCDay() === 1;
}

/** Deterministic id per week (>= 100000). Never collides with bundled puzzle ids. */
export function puzzleIdFor(weekMs: number): number {
  return ID_BASE + Math.round((weekMs - ORIGIN_MONDAY) / WEEK_MS);
}

export function currentWeekIdUTC(now = Date.now()): string {
  const d = new Date(now);
  const daysSinceMonday = (d.getUTCDay() + 6) % 7;
  const monday = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - daysSinceMonday);
  return new Date(monday).toISOString().slice(0, 10);
}

/**
 * A week is served only once it has started somewhere on Earth.
 * Users get it at their own local Monday 00:00 (up to 14h before UTC Monday),
 * but nobody can peek at next week's puzzle by changing the query string.
 */
export function isWeekOpen(weekMs: number, now = Date.now()): boolean {
  return now >= weekMs - MAX_UTC_OFFSET_MS;
}

/** ?history=N -> how many earlier challenges to include (default 10, 0 = none, max 52). */
export function parseHistory(value: unknown): number {
  if (typeof value !== "string") return HISTORY_DEFAULT;
  const n = Number(value);
  if (!Number.isInteger(n) || n < 0) return HISTORY_DEFAULT;
  return Math.min(n, HISTORY_MAX);
}

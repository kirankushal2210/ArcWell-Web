// Multi-week blocks (Phase 21). A block is the weeks of one phase, each week a list of days.
// Pure functions only; the builder keeps the state. Same rules as domain.ts.

import type { Plan, PlanDay } from "./data";
import { cloneDays, isRestDay, planDiff, type PlanChange } from "./domain";

export type Block = PlanDay[][];

/** The longest block a coach can lay out. */
export const MAX_WEEKS = 16;

const json = (v: unknown) => JSON.stringify(v);
export const sameWeek = (a: PlanDay[] | undefined, b: PlanDay[] | undefined) => json(a ?? []) === json(b ?? []);
export const sameBlock = (a: Block, b: Block) => json(a) === json(b);
export const cloneBlock = (b: Block): Block => b.map(cloneDays);

/** Every week of a client's phase. A plan without its own weeks repeats `days`. */
export function blockOf(plan: Plan): Block {
  if (plan.status === "none") return [];
  if (plan.block?.length) return cloneBlock(plan.block);
  return Array.from({ length: Math.max(1, plan.weeks) }, () => cloneDays(plan.days));
}

/** The days of the client's current week, for screens that show "this week". */
export function currentWeek(plan: Plan): PlanDay[] {
  if (plan.status === "none") return [];
  const b = plan.block;
  if (!b?.length) return plan.days;
  return b[Math.min(Math.max(plan.week, 1), b.length) - 1] ?? plan.days;
}

/** A block where every week is a copy of `days`. */
export const repeatWeek = (days: PlanDay[], weeks: number): Block => Array.from({ length: Math.max(1, Math.min(MAX_WEEKS, weeks)) }, () => cloneDays(days));

/**
 * Puts `next` in week `i`. With `follow`, every later week that was identical to week `i` before
 * the edit gets the same change, so a fresh block edits like one repeated week, while a week the
 * coach has made different keeps its own numbers.
 */
export function editWeek(block: Block, i: number, next: PlanDay[], follow: boolean): Block {
  const before = block[i];
  return block.map((w, k) => (k === i ? next : follow && k > i && sameWeek(w, before) ? cloneDays(next) : w));
}

/** How many later weeks an edit to week `i` would also change. */
export const followers = (block: Block, i: number) => block.filter((w, k) => k > i && sameWeek(w, block[i])).length;

export function duplicateWeek(block: Block, i: number): Block {
  if (block.length >= MAX_WEEKS || !block[i]) return block;
  return [...block.slice(0, i + 1), cloneDays(block[i] as PlanDay[]), ...block.slice(i + 1)];
}

/** Adds a week at the end, a copy of the last one. */
export const addWeek = (block: Block): Block => (block.length >= MAX_WEEKS ? block : [...block, cloneDays(block[block.length - 1] ?? [])]);

export const deleteWeek = (block: Block, i: number): Block => (block.length <= 1 ? block : block.filter((_, k) => k !== i));

export function moveWeek(block: Block, i: number, by: -1 | 1): Block {
  const j = i + by;
  if (j < 0 || j >= block.length) return block;
  const copy = [...block];
  [copy[i], copy[j]] = [copy[j] as PlanDay[], copy[i] as PlanDay[]];
  return copy;
}

/** Copies week `i` over each of `targets` (0-based). */
export const copyWeekTo = (block: Block, i: number, targets: number[]): Block =>
  block.map((w, k) => (k !== i && targets.includes(k) ? cloneDays(block[i] ?? []) : w));

/** Whether week `i` is an exact copy of the week before it. */
export const copyOfPrevious = (block: Block, i: number) => i > 0 && sameWeek(block[i], block[i - 1]);

/** Whether day `d` of week `w` differs from the same day the week before. */
export const cellChanged = (block: Block, w: number, d: number) => w > 0 && json(block[w]?.[d]) !== json(block[w - 1]?.[d]);

/** "4 exercises · 13 sets" or "Rest" for the overview. */
export function cellSummary(day: PlanDay | undefined): string {
  if (!day) return "";
  if (isRestDay(day)) return "Rest";
  if (!day.exercises.length) return "Empty";
  const sets = day.exercises.reduce((n, e) => n + e.sets, 0);
  return `${day.exercises.length} ex · ${sets} sets`;
}

/** "Wk 1–8", "Wk 2, 4" or "Wk 3" for a list of 1-based week numbers. */
export function weeksLabel(weeks: number[]): string {
  const w = [...new Set(weeks)].sort((a, b) => a - b);
  const runs: string[] = [];
  for (let i = 0; i < w.length; ) {
    let j = i;
    while (j + 1 < w.length && (w[j + 1] as number) === (w[j] as number) + 1) j += 1;
    runs.push(j - i >= 2 ? `${w[i]}–${w[j]}` : w.slice(i, j + 1).join(", "));
    i = j + 1;
  }
  return `Wk ${runs.join(", ")}`;
}

/**
 * What changed across the whole block. The same change made to several weeks is listed once,
 * with the weeks it touched ("Wk 1–8 · Day 1 — Lower").
 */
export function blockDiff(before: Block, after: Block): PlanChange[] {
  const out: PlanChange[] = [];
  const grouped = new Map<string, { change: PlanChange; weeks: number[] }>();
  const n = Math.max(before.length, after.length);
  for (let w = 0; w < n; w += 1) {
    const a = before[w];
    const b = after[w];
    if (!a && b) {
      out.push({ day: `Week ${w + 1}`, kind: "added", name: "Whole week", detail: `${b.filter((d) => !isRestDay(d)).length} training days` });
      continue;
    }
    if (a && !b) {
      out.push({ day: `Week ${w + 1}`, kind: "removed", name: "Whole week", detail: `${a.filter((d) => !isRestDay(d)).length} training days` });
      continue;
    }
    for (const c of planDiff(a ?? [], b ?? [])) {
      const key = json([c.day, c.kind, c.name, c.detail]);
      const g = grouped.get(key);
      if (g) g.weeks.push(w + 1);
      else grouped.set(key, { change: c, weeks: [w + 1] });
    }
  }
  const weekly = [...grouped.values()].map(({ change, weeks }) => ({ ...change, day: n > 1 ? `${weeksLabel(weeks)} · ${change.day}` : change.day }));
  return [...weekly, ...out];
}

/** Moves exercise `from` of day `fromDay` to day `toDay`, at `toIdx` (end when omitted). */
export function moveAcrossDays(week: PlanDay[], fromDay: number, from: number, toDay: number, toIdx?: number): PlanDay[] {
  const src = week[fromDay];
  const dst = week[toDay];
  const item = src?.exercises[from];
  if (!src || !dst || !item || fromDay === toDay || isRestDay(dst)) return week;
  return week.map((d, k) => {
    if (k === fromDay) return { ...d, exercises: d.exercises.filter((_, i) => i !== from) };
    if (k === toDay) {
      const list = [...d.exercises];
      list.splice(toIdx === undefined ? list.length : Math.max(0, Math.min(list.length, toIdx)), 0, item);
      return { ...d, exercises: list };
    }
    return d;
  });
}

/** The nearest training day before or after `day`, or null at the edge. */
export function neighbourTrainingDay(week: PlanDay[], day: number, by: -1 | 1): number | null {
  for (let k = day + by; k >= 0 && k < week.length; k += by) if (week[k] && !isRestDay(week[k] as PlanDay)) return k;
  return null;
}

/* ------------------------------------------------------------- saving and conflicts */

/** A saved plan as the last writer left it: every week. `rev` goes up by one on every save. */
export type SavedPlan = { rev: number; weeks: Block; savedAt: string };

/**
 * Whether saving now would overwrite someone else's save. The editor remembers the revision it
 * started from; if the latest saved revision is newer, another tab, device or assistant saved
 * in between, and the coach must see the difference first.
 */
export function planConflict(baseRev: number, latest: SavedPlan | null, mine: Block): { theirs: SavedPlan; changes: PlanChange[] } | null {
  if (!latest || latest.rev <= baseRev) return null;
  return { theirs: latest, changes: blockDiff(latest.weeks, mine) };
}

/** Parses a stored saved plan (or one saved before blocks, as a single week), or null. */
export function parseSavedPlan(raw: string | null, weeks = 8): SavedPlan | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as { rev?: unknown; weeks?: unknown; days?: unknown; savedAt?: unknown };
    if (typeof v.rev !== "number" || typeof v.savedAt !== "string") return null;
    const block = parseStoredBlock(v.weeks ?? v.days, weeks);
    return block ? { rev: v.rev, weeks: block, savedAt: v.savedAt } : null;
  } catch {
    return null;
  }
}

/* ---------------------------------------------------------- the coach's templates */

/** A coach's own template: one week or a whole block. Kept in this browser until the backend. */
export type CustomTemplate = { id: string; name: string; savedAt: string; weeks: Block };
export const CUSTOM_TEMPLATES_KEY = "arcwell.plan-templates";

const isDay = (d: unknown): d is PlanDay => {
  const x = d as Record<string, unknown> | null;
  return !!x && typeof x.name === "string" && Array.isArray(x.exercises);
};
const isWeek = (w: unknown): w is PlanDay[] => Array.isArray(w) && w.every(isDay);

export function parseCustomTemplates(raw: string | null): CustomTemplate[] {
  if (!raw) return [];
  try {
    const v = JSON.parse(raw) as unknown;
    if (!Array.isArray(v)) return [];
    return v.filter((t): t is CustomTemplate => {
      const x = t as Record<string, unknown> | null;
      return !!x && typeof x.id === "string" && typeof x.name === "string" && typeof x.savedAt === "string" && Array.isArray(x.weeks) && x.weeks.length > 0 && x.weeks.every(isWeek);
    });
  } catch {
    return [];
  }
}

/** Reads a stored block, or an older stored single week (repeated `weeks` times). */
export function parseStoredBlock(v: unknown, weeks: number): Block | null {
  if (!Array.isArray(v)) return null;
  if (v.length > 0 && v.every(isWeek) && Array.isArray(v[0])) return v as Block;
  if (isWeek(v)) return v.length ? repeatWeek(v, weeks) : [];
  return null;
}

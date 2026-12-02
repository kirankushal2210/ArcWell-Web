// Set-by-set rows, set types and supersets (Phase 23). Pure functions; same rules as domain.ts.

import type { PlanExercise, PlanSet, SetType } from "./data";
import { parseRpe, prescription, rowKey, setsSummary } from "./domain";

export { prescription, setsSummary };

export const SET_TYPES: SetType[] = ["warmup", "working", "top", "backoff", "amrap", "drop", "myo"];
export const SET_TYPE_LABEL: Record<SetType, string> = {
  warmup: "Warm-up",
  working: "Working",
  top: "Top set",
  backoff: "Back-off",
  amrap: "AMRAP",
  drop: "Drop set",
  myo: "Myo-reps",
};
/** The rows of an exercise: its own rows, or its sets × reps written out one per set. */
export function toRows(e: PlanExercise): PlanSet[] {
  if (e.setRows?.length) return e.setRows.map((r) => ({ ...r, rpe: r.rpe ? [r.rpe[0], r.rpe[1]] : undefined }));
  return Array.from({ length: Math.max(1, e.sets) }, () => ({ reps: e.reps, load: e.load, rpe: e.rpe ? [e.rpe[0], e.rpe[1]] : undefined, type: "working" as const }));
}

/** Whether every row is the same working set, so the plain "sets × reps" line says it all. */
export const rowsUniform = (rows: PlanSet[]) => rows.length > 0 && rows.every((r) => rowKey(r) === rowKey(rows[0] as PlanSet) && (r.type ?? "working") === "working");

/** Sets the rows on an exercise, keeping `sets`, `reps`, `load` and `rpe` in step with the first working row. */
export function withRows(e: PlanExercise, rows: PlanSet[]): PlanExercise {
  const main = rows.find((r) => r.type !== "warmup") ?? rows[0];
  const next: PlanExercise = { ...e, sets: rows.length, reps: main?.reps ?? e.reps, load: main?.load, rpe: main?.rpe, setRows: rows };
  if (!next.load) delete next.load;
  if (!next.rpe) delete next.rpe;
  return next;
}

/** Back to one line. Only call when rowsUniform() is true, or after the coach agreed. */
export function withoutRows(e: PlanExercise): PlanExercise {
  const first = e.setRows?.find((r) => r.type !== "warmup") ?? e.setRows?.[0];
  const { setRows: _drop, ...rest } = e;
  const next: PlanExercise = { ...rest, sets: e.setRows?.length ?? e.sets, reps: first?.reps ?? e.reps, load: first?.load, rpe: first?.rpe };
  if (!next.load) delete next.load;
  if (!next.rpe) delete next.rpe;
  return next;
}

/* ------------------------------------------------------------------ supersets */

export type GroupInfo = { letter: string; position: number; size: number; kind: "Superset" | "Giant set" };

/**
 * Group labels by row: consecutive exercises sharing a letter form one group (A1, A2…). A lone
 * exercise with a letter, e.g. after reordering split a pair, shows no group.
 */
export function groupInfo(exercises: PlanExercise[]): (GroupInfo | null)[] {
  const out: (GroupInfo | null)[] = exercises.map(() => null);
  for (let i = 0; i < exercises.length; ) {
    const g = exercises[i]?.group;
    let j = i;
    while (g && j + 1 < exercises.length && exercises[j + 1]?.group === g) j += 1;
    const size = j - i + 1;
    if (g && size > 1) for (let k = i; k <= j; k += 1) out[k] = { letter: g, position: k - i + 1, size, kind: size > 2 ? "Giant set" : "Superset" };
    i = j + 1;
  }
  return out;
}

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

/** Joins exercise i and the one after it into one group, keeping any group either is in. */
export function pairWithNext(exercises: PlanExercise[], i: number): PlanExercise[] {
  const a = exercises[i];
  const b = exercises[i + 1];
  if (!a || !b) return exercises;
  const info = groupInfo(exercises);
  const used = new Set(info.flatMap((g) => (g ? [g.letter] : [])));
  const letter = info[i]?.letter ?? info[i + 1]?.letter ?? [...LETTERS].find((l) => !used.has(l)) ?? "Z";
  const oldB = info[i + 1]?.letter;
  return exercises.map((e, k) => (k === i || k === i + 1 || (oldB && info[k]?.letter === oldB && k > i) ? { ...e, group: letter } : e));
}

/** Takes exercise i out of its group; a group left with one exercise is dissolved. */
export function unpair(exercises: PlanExercise[], i: number): PlanExercise[] {
  const strip = (e: PlanExercise) => {
    const { group: _g, ...rest } = e;
    return rest as PlanExercise;
  };
  let next = exercises.map((e, k) => (k === i ? strip(e) : e));
  const info = groupInfo(next);
  next = next.map((e, k) => (e.group && !info[k] ? strip(e) : e));
  return next;
}

/** Rest wording inside a group: only the last exercise rests, after the round. */
export function groupRest(info: GroupInfo | null): "none" | "round" | null {
  if (!info) return null;
  return info.position < info.size ? "none" : "round";
}

/* ----------------------------------------------------------- typed shorthand */

const TYPE_WORDS: [RegExp, SetType][] = [
  [/^warm-?up$/i, "warmup"],
  [/^top$/i, "top"],
  [/^back-?off$/i, "backoff"],
  [/^amrap$/i, "amrap"],
  [/^drop$/i, "drop"],
  [/^myo(-?reps)?$/i, "myo"],
];

const SPEC = /^(\d{1,2})\s*[x×]\s*(\d+(?:\s*[-–]\s*\d+)?\+?|amrap)(?:\s+(\d+(?:\.\d+)?)\s*kg)?(?:\s*(?:@|rpe\s*)(\d{1,2}(?:\.5)?(?:\s*[-–]\s*\d{1,2}(?:\.5)?)?))?(?:\s+([a-z-]+))?(?:\s+(\d+(?:\.\d+)?\s*(?:s|sec|m|min)|\d{1,2}:\d{2}))?$/i;

/**
 * "Squat 1x3 @8 top, 3x5 @7 backoff" or "Bench 1x5 100kg top, 3x8 85kg backoff 2m": one exercise
 * with set rows. Returns null when the line isn't written this way, so the plain parser runs.
 */
export function parseSetLine(line: string, parseRest: (raw: string | undefined) => number | null): { ok: true; exercise: PlanExercise } | { ok: false; error: string } | null {
  if (!line.includes(",")) return null;
  const parts = line.split(",").map((p) => p.trim());
  const head = /^(.*?)\s+(\d{1,2}\s*[x×].*)$/i.exec(parts[0] ?? "");
  if (!head) return null;
  const name = (head[1] ?? "").trim();
  const specs = [head[2] ?? "", ...parts.slice(1)];
  const rows: PlanSet[] = [];
  let rest: number | null = 90;
  for (const s of specs) {
    const m = SPEC.exec(s);
    if (!m) return { ok: false, error: `Couldn't read “${s}” in “${line.trim()}”. Write each part as sets x reps, then load, @RPE and type: “1x3 100kg @8 top”.` };
    const rpe = m[4] ? parseRpe(m[4]) : undefined;
    if (rpe === null) return { ok: false, error: `Couldn't read the RPE in “${s}”. Use a number from 1 to 10.` };
    let type: SetType = "working";
    if (m[5]) {
      const t = TYPE_WORDS.find(([re]) => re.test(m[5] as string));
      if (!t) return { ok: false, error: `“${m[5]}” isn't a set type. Use warm-up, top, back-off, AMRAP, drop or myo.` };
      type = t[1];
    }
    const amrap = /^amrap$/i.test(m[2] ?? "");
    if (amrap) type = "amrap";
    if (m[6]) rest = parseRest(m[6]);
    const count = Number(m[1]);
    if (count < 1 || count > 20) return { ok: false, error: `“${s}” needs between 1 and 20 sets.` };
    for (let k = 0; k < count; k += 1) rows.push({ reps: amrap ? "AMRAP" : (m[2] ?? "").replace(/\s|–/g, (c) => (c === "–" ? "-" : "")), load: m[3] ? `${m[3]} kg` : undefined, rpe: rpe ?? undefined, type });
  }
  if (!name) return { ok: false, error: `“${line.trim()}” is missing the exercise name.` };
  if (rest === null) return { ok: false, error: `Couldn't read the rest in “${line.trim()}”.` };
  if (rows.length > 20) return { ok: false, error: `“${line.trim()}” has more than 20 sets.` };
  const clean = rows.map((r) => {
    const o: PlanSet = { reps: r.reps, type: r.type };
    if (r.load) o.load = r.load;
    if (r.rpe) o.rpe = r.rpe;
    return o;
  });
  const tidy = name.charAt(0).toUpperCase() + name.slice(1).replace(/\s+/g, " ");
  return { ok: true, exercise: withRows({ name: tidy, sets: clean.length, reps: clean[0]?.reps ?? "", restSec: rest }, clean) };
}

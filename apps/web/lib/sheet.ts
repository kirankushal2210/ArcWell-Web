// Spreadsheet import and export for the plan builder (Phase 24). Pure functions: text in,
// a block out, with every row that couldn't be read listed rather than guessed.

import type { PlanDay, PlanExercise, PlanSet, SetType } from "./data";
import { isRestDay, parseRpe, rowKey, rpeLabel } from "./domain";
import { parseRest } from "./onboarding";
import type { Block } from "./blocks";
import { withRows } from "./sets";

/* ------------------------------------------------------------------ reading */

/**
 * Splits CSV or tab-separated text into rows, honouring quotes. Strips a leading BOM. Blank rows
 * stay (as empty rows) so row numbers match the sheet; trailing blank rows are dropped.
 */
export function parseDelimited(text: string): string[][] {
  const src = text.replace(/^﻿/, "");
  const firstLine = src.split(/\r?\n/, 1)[0] ?? "";
  const count = (c: string) => firstLine.split(c).length - 1;
  const delim = count("\t") > 0 ? "\t" : count(";") > count(",") ? ";" : ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < src.length; i += 1) {
    const ch = src[i] as string;
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"' && cell === "") quoted = true;
    else if (ch === delim) {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i += 1;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  if (cell !== "" || row.length) {
    row.push(cell);
    rows.push(row);
  }
  const out = rows.map((r) => (r.some((c) => c.trim() !== "") ? r.map((c) => c.trim()) : []));
  while (out.length && !out[out.length - 1]?.length) out.pop();
  return out;
}

/* ------------------------------------------------------------------ columns */

export type SheetField = "week" | "day" | "exercise" | "part" | "type" | "sets" | "reps" | "load" | "rpe" | "rest" | "group" | "notes";
export const SHEET_FIELDS: SheetField[] = ["week", "day", "exercise", "part", "type", "sets", "reps", "load", "rpe", "rest", "group", "notes"];
export const FIELD_LABEL: Record<SheetField, string> = {
  week: "Week",
  day: "Day",
  exercise: "Exercise",
  part: "Part",
  type: "Set type",
  sets: "Sets",
  reps: "Reps",
  load: "Load",
  rpe: "RPE",
  rest: "Rest",
  group: "Superset",
  notes: "Notes",
};
const SYNONYMS: Record<SheetField, RegExp> = {
  week: /^(wk|week|weeks|week no\.?|week #)$/i,
  day: /^(day|session|workout|day name)$/i,
  exercise: /^(exercise|exercises|movement|lift|name|exercise name)$/i,
  part: /^(part|phase|section|block)$/i,
  type: /^(set type|type|set kind)$/i,
  sets: /^(sets|set|no\.? of sets|# sets)$/i,
  reps: /^(reps|rep|repetitions|rep range|# reps)$/i,
  load: /^(load|weight|kg|load \(kg\)|weight \(kg\)|intensity)$/i,
  rpe: /^(rpe|effort|target rpe|@)$/i,
  rest: /^(rest|rest \(s\)|rest \(sec\)|rest time|recovery)$/i,
  group: /^(superset|group|ss)$/i,
  notes: /^(notes|note|cues|comments|comment|coach notes)$/i,
};

/** Column index for each field, or -1 when unused. */
export type Mapping = Record<SheetField, number>;

/** Index of the first row with anything in it, where a header would be. */
export const firstFilledRow = (rows: string[][]) => Math.max(0, rows.findIndex((r) => r.some((c) => c !== "")));

export const emptyMapping = (): Mapping => Object.fromEntries(SHEET_FIELDS.map((f) => [f, -1])) as Mapping;

/**
 * Guesses the columns from a header row. Returns null when the row doesn't look like a header
 * (fewer than two known names), so the coach maps the columns by hand.
 */
export function guessMapping(header: string[]): Mapping | null {
  const m = emptyMapping();
  let hits = 0;
  header.forEach((h, i) => {
    const f = SHEET_FIELDS.find((k) => m[k] === -1 && SYNONYMS[k].test(h.trim()));
    if (f) {
      m[f] = i;
      hits += 1;
    }
  });
  return hits >= 2 && m.exercise !== -1 ? m : null;
}

/** Without a header: Exercise, Sets, Reps, Rest, Load, RPE in that order, the way most coaches type it. */
export function defaultMapping(columns: number): Mapping {
  const m = emptyMapping();
  (["exercise", "sets", "reps", "rest", "load", "rpe"] as SheetField[]).forEach((f, i) => {
    if (i < columns) m[f] = i;
  });
  return m;
}

/* ------------------------------------------------------------------ names */

export type NameMatch = { name: string; kind: "exact" | "close" | "new"; suggestion?: string };

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/\(.*?\)/g, " ")
    .replace(/\b(barbell|bb|dumbbell|db|machine|cable)\b/g, (w) => ({ bb: "barbell", db: "dumbbell" })[w] ?? w)
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

function distance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j += 1) (d[0] as number[])[j] = j;
  for (let i = 1; i <= a.length; i += 1)
    for (let j = 1; j <= b.length; j += 1)
      (d[i] as number[])[j] = Math.min((d[i - 1] as number[])[j]! + 1, (d[i] as number[])[j - 1]! + 1, (d[i - 1] as number[])[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
  return (d[a.length] as number[])[b.length] as number;
}

/** Whether an imported name is in the library, close to a library name, or new. */
export function matchName(name: string, library: string[]): NameMatch {
  const exact = library.find((l) => l.toLowerCase() === name.trim().toLowerCase());
  if (exact) return { name, kind: exact === name ? "exact" : "close", suggestion: exact === name ? undefined : exact };
  const n = norm(name);
  let best: { l: string; score: number } | null = null;
  for (const l of library) {
    const ln = norm(l);
    const words = (s: string) => new Set(s.split(" ").filter((w) => w.length > 2));
    const a = words(n);
    const b = words(ln);
    const shared = [...b].filter((w) => a.has(w)).length;
    const contains = b.size > 0 && shared === b.size;
    const score = ln === n ? 0 : contains ? 1 + (a.size - shared) * 0.1 : distance(n, ln) <= Math.max(1, Math.floor(ln.length / 6)) ? 2 : 99;
    if (score < 99 && (!best || score < best.score)) best = { l, score };
  }
  return best ? { name, kind: "close", suggestion: best.l } : { name, kind: "new" };
}

/* ------------------------------------------------------------------ rows to a block */

export type SheetProblem = { row: number; reason: string };
export type SheetResult = { block: Block; problems: SheetProblem[]; exercises: number };

const cellOf = (r: string[], i: number) => (i >= 0 ? (r[i] ?? "").trim() : "");
const weekNo = (s: string) => {
  const m = /(\d+)/.exec(s);
  return m ? Number(m[1]) : null;
};
const TYPE_WORD: [RegExp, SetType][] = [
  [/^warm/i, "warmup"],
  [/^work/i, "working"],
  [/^top/i, "top"],
  [/^back/i, "backoff"],
  [/^amrap/i, "amrap"],
  [/^drop/i, "drop"],
  [/^myo/i, "myo"],
];

/** "60" → "60 kg"; text such as "bodyweight" or "60 kg" stays as written. */
const loadOf = (s: string) => (/^\d+(\.\d+)?$/.test(s) ? `${s} kg` : s || undefined);

/**
 * Builds a block from sheet rows (header already removed). Week and Day carry down from the row
 * above when blank. Consecutive rows of the same exercise on the same day become one exercise
 * written set by set. A row without an exercise but marked "Rest day" in Part is a rest day.
 * `firstRow` is the sheet row number of rows[0], for the problem list.
 */
export function rowsToBlock(rows: string[][], m: Mapping, firstRow: number, rename: Record<string, string> = {}): SheetResult {
  const problems: SheetProblem[] = [];
  const weeks = new Map<number, Map<string, PlanDay>>();
  let week = 1;
  let day = "Day 1";
  let exercises = 0;
  let prev: { key: string; e: PlanExercise; rows: PlanSet[] } | null = null;
  const dayOf = (w: number, d: string) => {
    if (!weeks.has(w)) weeks.set(w, new Map());
    const days = weeks.get(w) as Map<string, PlanDay>;
    if (!days.has(d)) days.set(d, { name: d, exercises: [] });
    return days.get(d) as PlanDay;
  };

  rows.forEach((r, k) => {
    const n = firstRow + k;
    const wRaw = cellOf(r, m.week);
    if (wRaw) {
      const w = weekNo(wRaw);
      if (w === null || w < 1 || w > 52) {
        problems.push({ row: n, reason: `Week “${wRaw}” isn't a number` });
        return;
      }
      if (w !== week) prev = null;
      week = w;
    }
    const dRaw = cellOf(r, m.day);
    if (dRaw && dRaw !== day) {
      day = dRaw;
      prev = null;
    }
    const name = cellOf(r, m.exercise);
    const part = cellOf(r, m.part);
    const notes = cellOf(r, m.notes);
    const d = dayOf(week, day);
    if (!name) {
      if (/^rest/i.test(part)) {
        d.kind = "rest";
        if (notes) d.note = notes;
      } else if (notes) d.note = [d.note, notes].filter(Boolean).join(" · ");
      return;
    }
    const setsRaw = cellOf(r, m.sets) || "1";
    const sets = Number(setsRaw);
    if (!Number.isInteger(sets) || sets < 1 || sets > 20) {
      problems.push({ row: n, reason: `${name}: sets “${setsRaw}” must be a whole number from 1 to 20` });
      return;
    }
    const reps = cellOf(r, m.reps).replace(/–/g, "-");
    if (!reps) {
      problems.push({ row: n, reason: `${name}: no reps` });
      return;
    }
    const rpeRaw = cellOf(r, m.rpe);
    const rpe = rpeRaw ? parseRpe(rpeRaw) : undefined;
    if (rpe === null) {
      problems.push({ row: n, reason: `${name}: RPE “${rpeRaw}” must be 1 to 10, like 8 or 7-8` });
      return;
    }
    const restRaw = cellOf(r, m.rest);
    const restSec = restRaw ? parseRest(restRaw) : 90;
    if (restSec === null) {
      problems.push({ row: n, reason: `${name}: rest “${restRaw}” should be seconds (90) or minutes (2m)` });
      return;
    }
    const typeRaw = cellOf(r, m.type);
    const type = typeRaw ? TYPE_WORD.find(([re]) => re.test(typeRaw))?.[1] : undefined;
    if (typeRaw && !type) {
      problems.push({ row: n, reason: `${name}: set type “${typeRaw}” isn't one Arcwell knows (warm-up, working, top, back-off, AMRAP, drop, myo)` });
      return;
    }
    if (d.kind === "rest") delete d.kind;
    const finalName = rename[name] ?? name;
    const load = loadOf(cellOf(r, m.load));
    const set: PlanSet = { reps: type === "amrap" ? "AMRAP" : reps, ...(load ? { load } : {}), ...(rpe ? { rpe } : {}), ...(type ? { type } : {}) };
    const key = `${week}|${day}|${finalName}`;
    const newRows = Array.from({ length: sets }, () => ({ ...set }));
    if (notes) d.note = [d.note, `${finalName}: ${notes}`].filter(Boolean).join(" · ");
    if (prev && prev.key === key) {
      // The same exercise on the next row: its sets continue, set by set.
      prev.rows.push(...newRows);
      const updated = withRows(prev.e, prev.rows);
      const i = d.exercises.lastIndexOf(prev.e);
      d.exercises[i] = updated;
      prev.e = updated;
      return;
    }
    const partKey = /^prim/i.test(part) ? "primer" : /^fin/i.test(part) ? "finisher" : undefined;
    const group = cellOf(r, m.group).toUpperCase().replace(/[^A-Z]/g, "").slice(0, 1) || undefined;
    let e: PlanExercise = { name: finalName, sets, reps: set.reps, restSec, ...(load ? { load } : {}), ...(rpe ? { rpe } : {}), ...(partKey ? { phase: partKey } : {}), ...(group ? { group } : {}) };
    if (type && type !== "working") e = withRows(e, newRows);
    d.exercises.push(e);
    exercises += 1;
    prev = { key, e, rows: e.setRows ? [...e.setRows] : newRows };
  });

  const nums = [...weeks.keys()].sort((a, b) => a - b);
  const block = nums.map((w) => [...(weeks.get(w) as Map<string, PlanDay>).values()].filter((d) => d.exercises.length || isRestDay(d) || d.note));
  return { block: block.filter((w) => w.length), problems, exercises };
}

/* ------------------------------------------------------------------ writing */

const csvCell = (v: string | number) => {
  const s = String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const TYPE_OUT: Record<SetType, string> = { warmup: "Warm-up", working: "Working", top: "Top", backoff: "Back-off", amrap: "AMRAP", drop: "Drop", myo: "Myo" };

/**
 * The whole block as CSV, one row per exercise, or one row per run of identical sets when an
 * exercise is written set by set. Reads back with rowsToBlock() and guessMapping().
 */
export function blockToCsv(block: Block): string {
  const head = ["Week", "Day", "Exercise", "Part", "Set type", "Sets", "Reps", "Load", "RPE", "Rest", "Superset", "Notes"];
  const out: (string | number)[][] = [head];
  block.forEach((week, w) => {
    week.forEach((day) => {
      if (isRestDay(day)) {
        out.push([w + 1, day.name, "", "Rest day", "", "", "", "", "", "", "", day.note ?? ""]);
        return;
      }
      if (day.note) out.push([w + 1, day.name, "", "", "", "", "", "", "", "", "", day.note]);
      for (const e of day.exercises) {
        const part = e.phase === "primer" ? "Primer" : e.phase === "finisher" ? "Finisher" : "";
        const runs: { r: PlanSet; n: number }[] = [];
        for (const r of e.setRows ?? []) {
          const last = runs[runs.length - 1];
          if (last && rowKey(last.r) === rowKey(r)) last.n += 1;
          else runs.push({ r, n: 1 });
        }
        if (!runs.length) runs.push({ r: { reps: e.reps, load: e.load, rpe: e.rpe }, n: e.sets });
        for (const { r, n } of runs) {
          const type = e.setRows?.length ? TYPE_OUT[r.type ?? "working"] : "";
          out.push([w + 1, day.name, e.name, part, type, n, r.type === "amrap" ? "AMRAP" : r.reps, r.load ?? "", rpeLabel(r.rpe).replace("RPE ", ""), e.restSec, e.group ?? "", ""]);
        }
      }
    });
  });
  return out.map((r) => r.map(csvCell).join(",")).join("\r\n");
}

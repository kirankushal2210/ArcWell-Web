// Apply a progression across weeks of a block (Phase 22). Pure rules, no AI: the coach picks
// exercises, weeks and a rule, sees every number, then applies it to the draft.

import type { PlanDay, PlanExercise } from "./data";
import { isRestDay, rpeLabel } from "./domain";
import type { Block } from "./blocks";
import { withRows } from "./sets";

export type ProgressionRule = {
  /** Kilograms added each week. */
  loadKg?: number;
  /** Percent of the starting load added each week (not compounded). */
  loadPct?: number;
  /** Rounding for percent loads, in kg: plates usually go up in 2.5 kg. */
  roundKg?: number;
  /** Reps added each week; negative takes reps off. Never below 1. */
  reps?: number;
  /** One set more every this many weeks. */
  setsEvery?: number;
  /** RPE added each week, capped at 10. */
  rpe?: number;
  /** A lighter week (0-based, inside the range): sets −40 %, load −10 %, RPE −2. */
  deload?: number | null;
};

export type ProgressionInput = {
  /** First and last week of the range, 0-based. The first week is the starting point. */
  from: number;
  to: number;
  /** Exercises chosen, as "day index|exercise name". */
  targets: string[];
  rule: ProgressionRule;
};

export const targetKey = (day: number, name: string) => `${day}|${name}`;

const KG = /^\s*(\d+(?:\.\d+)?)\s*kg\s*$/i;

/** 62.5 → "62.5 kg"; trims float noise. */
export const kgLabel = (n: number) => `${Math.round(n * 100) / 100} kg`;

export function parseKg(load: string | undefined): number | null {
  const m = KG.exec(load ?? "");
  return m ? Number(m[1]) : null;
}

const roundTo = (n: number, step: number) => (step > 0 ? Math.round(n / step) * step : n);

/** "8" or "8-10" (with any suffix kept, e.g. "10/leg") shifted by `by`, never below 1. */
export function shiftReps(reps: string, by: number): string | null {
  const m = /^\s*(\d+)(?:\s*[-–]\s*(\d+))?(.*)$/.exec(reps);
  if (!m) return null;
  const lo = Math.max(1, Number(m[1]) + by);
  const hi = m[2] ? Math.max(lo, Number(m[2]) + by) : null;
  return `${lo}${hi !== null ? `-${hi}` : ""}${m[3] ?? ""}`;
}

/** The plan line a coach reads in the preview: "4 × 6-8 · 62.5 kg · RPE 7–8". */
export const briefLine = (e: PlanExercise) => [`${e.sets} × ${e.reps}`, e.load, rpeLabel(e.rpe)].filter(Boolean).join(" · ");

export type ProgressionResult = {
  block: Block;
  /** Why a part of the rule did not apply, one line per exercise and reason. */
  skipped: string[];
  /** How many exercise-weeks changed. */
  changed: number;
};

/**
 * Applies the rule to the chosen exercises in weeks from+1 … to, counting from week `from`.
 * Week k after the start gets k steps; a lighter week takes its cut that week only, and later
 * weeks carry on where the build-up would have been.
 */
export function applyProgression(block: Block, input: ProgressionInput): ProgressionResult {
  const { from, to, targets, rule } = input;
  const start = block[from];
  const skipped = new Set<string>();
  let changed = 0;
  if (!start || to <= from) return { block, skipped: [], changed: 0 };
  const chosen = new Set(targets);

  const out = block.map((week, w) => {
    if (w <= from || w > to) return week;
    const k = w - from;
    return week.map((day, d) => {
      if (isRestDay(day)) return day;
      return {
        ...day,
        exercises: day.exercises.map((e) => {
          if (!chosen.has(targetKey(d, e.name))) return e;
          const base = start[d]?.exercises.find((x) => x.name === e.name);
          if (!base) {
            skipped.add(`${e.name}: not in week ${from + 1} on this day, so there's nothing to count from`);
            return e;
          }
          // One "unit" is the whole line, or one set when the exercise is written set by set.
          type Unit = { reps: string; load?: string; rpe?: [number, number] };
          // Fields the rule touches count from the starting week; the rest keep this week's values.
          const stepUnit = (u: Unit, cur: Unit, deload: boolean): Unit => {
            let load = cur.load;
            let reps = cur.reps;
            let rpe = cur.rpe;
            if (rule.loadKg || rule.loadPct) {
              const kg = parseKg(u.load);
              if (kg === null) skipped.add(`${e.name}: no load in kg in week ${from + 1}${u.load ? ` (“${u.load}”)` : ""}, so the load wasn't changed`);
              else load = kgLabel(Math.max(0, kg + (rule.loadKg ?? 0) * k + (rule.loadPct ? roundTo((kg * rule.loadPct * k) / 100, rule.roundKg ?? 2.5) : 0)));
            }
            if (rule.reps && u.reps !== "AMRAP") {
              const r = shiftReps(u.reps, rule.reps * k);
              if (r === null) skipped.add(`${e.name}: reps “${u.reps}” aren't a number, so they weren't changed`);
              else reps = r;
            }
            if (rule.rpe) {
              if (!u.rpe) skipped.add(`${e.name}: no RPE in week ${from + 1}, so RPE wasn't changed`);
              else {
                const step = (n: number) => Math.min(10, Math.max(1, Math.round((n + rule.rpe! * k) * 2) / 2));
                rpe = [step(u.rpe[0]), step(u.rpe[1])];
              }
            }
            if (deload) {
              const kg = parseKg(load);
              if (kg !== null) load = kgLabel(roundTo(kg * 0.9, rule.roundKg ?? 2.5));
              if (rpe) rpe = [Math.max(1, rpe[0] - 2), Math.max(1, rpe[1] - 2)];
            }
            return { reps, ...(load ? { load } : {}), ...(rpe ? { rpe } : {}) };
          };
          const deload = rule.deload === w;
          let next: PlanExercise;
          if (base.setRows?.length) {
            if (rule.setsEvery) skipped.add(`${e.name}: written set by set, so sets weren't added; add rows yourself`);
            let rows = base.setRows.map((r, i) => ({ ...(r.type ? { type: r.type } : {}), ...stepUnit(r, e.setRows?.[i] ?? r, deload) }));
            if (deload) rows = rows.slice(0, Math.max(1, Math.round(rows.length * 0.6)));
            next = withRows(e, rows);
          } else {
            const { load: _l, rpe: _r, ...plain } = e;
            next = { ...plain, ...stepUnit(base, e, deload) };
            if (rule.setsEvery && rule.setsEvery > 0) next.sets = Math.min(20, base.sets + Math.floor(k / rule.setsEvery));
            if (deload) next.sets = Math.max(1, Math.round(next.sets * 0.6));
          }
          if (JSON.stringify(next) !== JSON.stringify(e)) changed += 1;
          return next;
        }),
      } satisfies PlanDay;
    });
  });
  return { block: changed ? out : block, skipped: [...skipped], changed };
}

/** Exercises the coach can pick, from the starting week, grouped by training day. */
export function progressionChoices(week: PlanDay[] | undefined): { day: number; dayName: string; names: string[] }[] {
  return (week ?? []).flatMap((d, i) => (isRestDay(d) || !d.exercises.length ? [] : [{ day: i, dayName: d.name, names: [...new Set(d.exercises.map((e) => e.name))] }]));
}

/** Whether a rule would do anything at all. */
export const ruleIsEmpty = (r: ProgressionRule) => !r.loadKg && !r.loadPct && !r.reps && !r.setsEvery && !r.rpe && (r.deload === undefined || r.deload === null);

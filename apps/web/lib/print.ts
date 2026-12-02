// Pure helpers for the printable plan and diet pages (Phase 18). The builders hand their
// current, possibly unsaved, state to the print tab through sessionStorage under these keys.

import type { DietType, Food, PlanDay } from "./data";
import { foodConflict } from "./intake";
import type { DietItem } from "./domain";

export const PLAN_PRINT_KEY = (clientId: string) => `arcwell.plan-print.${clientId}`;
export const DIET_PRINT_KEY = (clientId: string) => `arcwell.diet-print.${clientId}`;
/** Where the plan builder keeps saved plans in this browser, standing in for the server. */
export const PLAN_SAVED_KEY = (clientId: string) => `arcwell.plan-saved.${clientId}`;

/** A diet day: meal slot name to the foods in it. */
export type DietDay = Record<string, DietItem[]>;

/** The "Start from a sample Indian day" the diet builder offers, also the print fallback. */
export const SAMPLE_DIET_DAY: DietDay = {
  Breakfast: [{ foodId: "poha", qty: 1 }, { foodId: "egg", qty: 2 }, { foodId: "chai", qty: 1 }],
  Lunch: [{ foodId: "roti", qty: 2 }, { foodId: "dal", qty: 1 }, { foodId: "mixed-veg", qty: 1 }, { foodId: "curd", qty: 1 }],
  "Evening snack": [{ foodId: "sprouts", qty: 1 }, { foodId: "buttermilk", qty: 1 }],
  Dinner: [{ foodId: "rice", qty: 1 }, { foodId: "chicken-curry", qty: 1 }, { foodId: "salad", qty: 1 }],
};

/** What the training print tab receives from the plan builder. */
export type PlanPrintPayload = {
  /** The week open in the builder. */
  days: PlanDay[];
  week: number;
  /** Weeks in the block, when the builder sent it. */
  weeks?: number;
  /** True when the builder had edits not saved yet. */
  unsaved: boolean;
};

const isExercise = (e: unknown): e is PlanDay["exercises"][number] => {
  const x = e as Record<string, unknown> | null;
  return !!x && typeof x.name === "string" && typeof x.sets === "number" && typeof x.reps === "string" && typeof x.restSec === "number" && (x.load === undefined || typeof x.load === "string") &&
    (x.rpe === undefined || (Array.isArray(x.rpe) && x.rpe.length === 2 && x.rpe.every((n) => typeof n === "number"))) &&
    (x.phase === undefined || x.phase === "primer" || x.phase === "finisher") &&
    (x.group === undefined || typeof x.group === "string") &&
    (x.setRows === undefined || (Array.isArray(x.setRows) && x.setRows.every((r) => !!r && typeof (r as { reps?: unknown }).reps === "string")));
};

/** Reads a handed-over plan, or null when it is missing or not a plan. */
export function parsePlanPrint(raw: string | null): PlanPrintPayload | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<PlanPrintPayload>;
    if (typeof v.week !== "number" || !Array.isArray(v.days)) return null;
    const ok = v.days.every((d) => d && typeof d.name === "string" && (d.kind === undefined || d.kind === "rest") && (d.note === undefined || typeof d.note === "string") && Array.isArray(d.exercises) && d.exercises.every(isExercise));
    return ok ? { days: v.days, week: v.week, weeks: typeof v.weeks === "number" && v.weeks > 0 ? v.weeks : undefined, unsaved: v.unsaved === true } : null;
  } catch {
    return null;
  }
}

/** Reads a handed-over diet day, keeping only the given slots and positive quantities. */
export function parseDietPrint(raw: string | null, slots: readonly string[]): DietDay | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Record<string, unknown>;
    if (!v || typeof v !== "object") return null;
    const day: DietDay = {};
    for (const s of slots) {
      const items = Array.isArray(v[s]) ? (v[s] as unknown[]) : [];
      day[s] = items.filter((i): i is DietItem => {
        const x = i as Record<string, unknown> | null;
        return !!x && typeof x.foodId === "string" && typeof x.qty === "number" && x.qty > 0;
      });
    }
    return day;
  } catch {
    return null;
  }
}

const isoAddDays = (iso: string, days: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10);

/**
 * The dates of the current phase, worked out from the week the client is in: week 1 began
 * (week - 1) weeks before `today`, and the phase runs `weeks` weeks from there.
 */
export function phaseDates(week: number, weeks: number, todayIso: string): { start: string; end: string } {
  const start = isoAddDays(todayIso, -(Math.max(1, week) - 1) * 7);
  return { start, end: isoAddDays(start, Math.max(1, weeks) * 7 - 1) };
}

/** "90 s" under two minutes, "2 min" or "2.5 min" above. */
export function restLabel(sec: number): string {
  if (sec < 120) return `${sec} s`;
  return `${Math.round((sec / 60) * 10) / 10} min`;
}

/** "2 roti", "1.5 katori"; falls back to "2 × 1 bowl" when the measure does not start at one. */
export function householdMeasure(qty: number, measure: string): string {
  return /^1 /.test(measure) ? measure.replace(/^1 /, `${qty} `) : `${qty} × ${measure}`;
}

/** A food's other names for the printed line, at most two, e.g. "chapati, phulka". */
export const otherNames = (f: Food) => f.aka.slice(0, 2).join(", ");

/**
 * Up to `n` foods the client can swap in for `food` on the printed diet: same food group, close
 * in calories per household measure (within 30%), and allowed by their diet type and allergies.
 * Closest calories first. None when nothing fits, rather than a poor match.
 */
export function foodSwaps(food: Food, foods: Food[], diet: { type: DietType; allergies: string[] } | null, n = 2): Food[] {
  const near = (f: Food) => Math.abs(f.kcal - food.kcal) / Math.max(food.kcal, 1);
  return foods
    .filter((f) => f.id !== food.id && f.category === food.category && near(f) <= 0.3 && !foodConflict(f, diet))
    .sort((a, b) => near(a) - near(b))
    .slice(0, n);
}

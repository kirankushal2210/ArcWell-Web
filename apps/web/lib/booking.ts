// Booking calendar (Phase 20C, screens): the coach's weekly hours, call types, and the free
// slots worked out from them. Pure functions; the backend later adds Google Calendar sync and
// reminders, and stores the hours instead of this browser.

import type { SalesCall } from "./data";

export type CallTypeKey = "sales" | "checkin";
export type CallType = { key: CallTypeKey; name: string; minutes: number };

/** One weekday's hours, "HH:MM" in 24-hour time. */
export type DayHours = { on: boolean; from: string; to: string };

export type Availability = {
  /** Monday first: index 0 is Monday, 6 is Sunday. */
  days: DayHours[];
  types: CallType[];
  /** Minutes kept free after every call. */
  bufferMin: number;
  /** How far ahead someone must book, in hours. */
  noticeHours: number;
  /** Whether people applying on the coach page can pick a call time. */
  onCoachPage: boolean;
};

export const WEEKDAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] as const;
export const WEEKDAY_SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

/** Browser key where the hours wait until the backend stores them. */
export const AVAILABILITY_KEY = "arcwell.availability";

const HHMM = /^([01]\d|2[0-3]):([0-5]\d)$/;
export const toMinutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
export const fromMinutes = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

/** "7:30 pm" from "19:30". */
export function clock12(t: string): string {
  const m = toMinutes(t);
  const h = Math.floor(m / 60);
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m % 60).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
}

/** Times a coach can pick for the start or end of their hours, every 30 minutes. */
export const HALF_HOURS: string[] = Array.from({ length: 48 }, (_, i) => fromMinutes(i * 30));

/** Monday = 0 … Sunday = 6 for a yyyy-mm-dd date. */
export function weekdayOf(date: string): number {
  return (new Date(`${date}T00:00:00`).getDay() + 6) % 7;
}

const addDaysIso = (date: string, n: number) => {
  const d = new Date(`${date}T00:00:00`);
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/** The next `n` dates from `from`, inclusive. */
export const nextDates = (from: string, n: number) => Array.from({ length: n }, (_, i) => addDaysIso(from, i));

/** Monday to Sunday of the week that holds `date`, moved by `offset` weeks. */
export function weekDates(date: string, offset = 0): string[] {
  const monday = addDaysIso(date, -weekdayOf(date) + offset * 7);
  return nextDates(monday, 7);
}

/** What is wrong with the hours, per weekday, or an empty object when they are fine. */
export function availabilityErrors(a: Availability): Record<number, string> {
  const out: Record<number, string> = {};
  a.days.forEach((d, i) => {
    if (!d.on) return;
    if (!HHMM.test(d.from) || !HHMM.test(d.to)) out[i] = "Pick a start and an end time.";
    else if (toMinutes(d.to) <= toMinutes(d.from)) out[i] = "The end has to be after the start.";
  });
  return out;
}

/** Stored hours, or null when missing or not the expected shape. */
export function parseAvailability(raw: string | null): Availability | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<Availability>;
    const daysOk = Array.isArray(v.days) && v.days.length === 7 && v.days.every((d) => d && typeof d.on === "boolean" && typeof d.from === "string" && typeof d.to === "string");
    const typesOk = Array.isArray(v.types) && v.types.every((t) => t && typeof t.name === "string" && typeof t.minutes === "number" && t.minutes > 0);
    if (!daysOk || !typesOk || typeof v.bufferMin !== "number" || typeof v.noticeHours !== "number" || typeof v.onCoachPage !== "boolean") return null;
    return v as Availability;
  } catch {
    return null;
  }
}

export type Slot = { time: string; free: boolean; why?: "booked" | "too soon" };

/**
 * Every start time on a date for a call of `minutes`, every 30 minutes inside the coach's hours.
 * A slot is taken when it overlaps a booked call (plus the buffer) or starts before the notice
 * period ends. `busy` are booked call starts ("yyyy-mm-ddTHH:MM") with their length.
 */
export function slotsFor(date: string, a: Availability, minutes: number, busy: { at: string; minutes: number }[], now: string): Slot[] {
  const day = a.days[weekdayOf(date)];
  if (!day?.on || !HHMM.test(day.from) || !HHMM.test(day.to)) return [];
  const start = toMinutes(day.from);
  const end = toMinutes(day.to);
  const earliest = stampPlusHours(now, a.noticeHours);
  const taken = busy
    .filter((b) => b.at.slice(0, 10) === date)
    .map((b) => {
      const s = toMinutes(b.at.slice(11, 16));
      return [s - a.bufferMin, s + b.minutes + a.bufferMin] as const;
    });
  const out: Slot[] = [];
  for (let m = start; m + minutes <= end; m += 30) {
    const time = fromMinutes(m);
    const stamp = `${date}T${time}`;
    if (stamp < earliest) out.push({ time, free: false, why: "too soon" });
    else if (taken.some(([s, e]) => m < e && m + minutes > s)) out.push({ time, free: false, why: "booked" });
    else out.push({ time, free: true });
  }
  return out;
}

/** "yyyy-mm-ddTHH:MM" moved forward by whole hours. */
function stampPlusHours(stamp: string, hours: number): string {
  const d = new Date(`${stamp}:00`);
  d.setHours(d.getHours() + hours);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** Free slots per date, for a row of date chips. */
export const freeCount = (slots: Slot[]) => slots.filter((s) => s.free).length;

/** Booked sales calls of one person as busy times. Sales calls take the sales call length. */
export function busyFor(calls: SalesCall[], owner: string, a: Availability): { at: string; minutes: number }[] {
  const minutes = a.types.find((t) => t.key === "sales")?.minutes ?? 30;
  return calls.filter((c) => c.owner === owner && c.outcome !== "no-show").map((c) => ({ at: c.at, minutes }));
}

/** Calls on each date of a week, earliest first. */
export function callsByDate(calls: SalesCall[], dates: string[]): Record<string, SalesCall[]> {
  return Object.fromEntries(dates.map((d) => [d, calls.filter((c) => c.at.slice(0, 10) === d).sort((x, y) => x.at.localeCompare(y.at))]));
}

/** Hours a week, for the summary line: "4 days · 18 hours a week". */
export function weeklyHours(a: Availability): { days: number; hours: number } {
  const on = a.days.filter((d) => d.on && HHMM.test(d.from) && HHMM.test(d.to) && toMinutes(d.to) > toMinutes(d.from));
  return { days: on.length, hours: Math.round((on.reduce((n, d) => n + toMinutes(d.to) - toMinutes(d.from), 0) / 60) * 10) / 10 };
}

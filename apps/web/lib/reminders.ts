// Automated reminders (Phase 19): the rule definitions and the pure logic that turns rules plus
// client data into "what will be sent, when". No React here. Rules are configuration, so their
// defaults live in this module rather than in the sample data.
//
// Times are the coach's local time (IST for every coach today). Nothing is sent yet: the
// backend's scheduled job will read the same rules and send through the Arcwell app.

import type { Client, Lead } from "./data";
import { adherenceBand, inr } from "./domain";

export type RuleKey = "checkin-due" | "checkin-missed" | "renewal" | "payment-overdue" | "missed-workouts" | "lead-followup";
export type Channel = "app" | "whatsapp" | "email";

/** When a rule fires, relative to the date that triggers it (check-in day, renewal date…). */
export type TimingOption = { key: string; label: string; offsets: number[] };

export type ReminderRule = {
  key: RuleKey;
  on: boolean;
  /** Key of one of the rule's TIMING options. */
  timing: string;
  /** Send time as minutes after midnight, e.g. 18 * 60 for 6 pm. */
  at: number;
  /** Message with {first_name}, {date} and {amount} placeholders. */
  message: string;
  channel: Channel;
};

export type RuleInfo = {
  name: string;
  /** One plain line: what it does and who receives it. */
  description: string;
  to: "client" | "coach";
  timings: TimingOption[];
  /** Said honestly next to the rule when the trigger is approximated from the data we have. */
  note?: string;
};

export const RULE_ORDER: RuleKey[] = ["checkin-due", "checkin-missed", "renewal", "payment-overdue", "missed-workouts", "lead-followup"];

export const RULE_INFO: Record<RuleKey, RuleInfo> = {
  "checkin-due": {
    name: "Check-in due",
    description: "Reminds the client that their weekly check-in is coming up.",
    to: "client",
    timings: [
      { key: "1", label: "The day before", offsets: [-1] },
      { key: "2", label: "Two days before", offsets: [-2] },
      { key: "0", label: "On the day", offsets: [0] },
    ],
  },
  "checkin-missed": {
    name: "Check-in missed",
    description: "Nudges the client when their check-in day passed without a check-in.",
    to: "client",
    timings: [
      { key: "1", label: "The day after", offsets: [1] },
      { key: "2", label: "Two days after", offsets: [2] },
    ],
  },
  renewal: {
    name: "Renewal coming",
    description: "Tells the client their coaching renews soon, with the amount.",
    to: "client",
    timings: [
      { key: "7-2", label: "7 and 2 days before", offsets: [-7, -2] },
      { key: "7", label: "7 days before", offsets: [-7] },
      { key: "3", label: "3 days before", offsets: [-3] },
    ],
  },
  "payment-overdue": {
    name: "Payment overdue",
    description: "Reminds the client when the renewal date has passed and it is still unpaid.",
    to: "client",
    timings: [
      { key: "1", label: "The day after the renewal date", offsets: [1] },
      { key: "3", label: "Three days after", offsets: [3] },
    ],
  },
  "missed-workouts": {
    name: "Missed workouts",
    description: "Checks in with a client who has skipped planned workouts.",
    to: "client",
    timings: [
      { key: "2", label: "After 2 missed in a row", offsets: [1] },
      { key: "3", label: "After 3 missed in a row", offsets: [1] },
    ],
    note: "Until daily workout logs arrive from the Arcwell app, this uses the followed-plan %: clients below 50% get one message the next day.",
  },
  "lead-followup": {
    name: "Lead follow-up",
    description: "Reminds you (not the lead) on the day a follow-up is due.",
    to: "coach",
    timings: [
      { key: "0", label: "On the follow-up day", offsets: [0] },
      { key: "1", label: "The day before", offsets: [-1] },
    ],
  },
};

export const DEFAULT_RULES: ReminderRule[] = [
  { key: "checkin-due", on: true, timing: "1", at: 18 * 60, channel: "app", message: "Hi {first_name}, your weekly check-in is due on {date}. Add your weight and photos in the Arcwell app." },
  { key: "checkin-missed", on: true, timing: "1", at: 10 * 60, channel: "app", message: "Hi {first_name}, I didn't get your check-in for {date}. Can you add it in the Arcwell app today?" },
  { key: "renewal", on: true, timing: "7-2", at: 10 * 60, channel: "app", message: "Hi {first_name}, your coaching renews on {date}. The amount is {amount}." },
  { key: "payment-overdue", on: true, timing: "1", at: 11 * 60, channel: "app", message: "Hi {first_name}, your renewal of {amount} was due on {date}. Please pay when you can so we keep going." },
  { key: "missed-workouts", on: false, timing: "2", at: 9 * 60, channel: "app", message: "Hi {first_name}, I noticed a couple of missed workouts. All ok? Reply and we'll adjust the plan." },
  { key: "lead-followup", on: true, timing: "0", at: 9 * 60, channel: "app", message: "Follow up with {first_name}: due {date}." },
];

export const CHANNELS: { key: Channel; label: string; available: boolean }[] = [
  { key: "app", label: "Arcwell app", available: true },
  { key: "whatsapp", label: "WhatsApp", available: false },
  { key: "email", label: "Email", available: false },
];

/** Quiet hours as minutes after midnight. The window may cross midnight (21:00 → 08:00). */
export type QuietHours = { start: number; end: number };
export const DEFAULT_QUIET: QuietHours = { start: 21 * 60, end: 8 * 60 };

/** A reminder pause for one client, e.g. while they travel. */
export type Pause = { clientId: string; reason: string };
/** Sample configuration: one client paused, so the screen shows what a pause looks like. */
export const SAMPLE_PAUSES: Pause[] = [{ clientId: "c12", reason: "Travelling" }];

export const PLACEHOLDERS = ["{first_name}", "{date}", "{amount}"] as const;

/* ------------------------------------------------------------------ helpers */

const DAY_MS = 86400000;
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** Local "YYYY-MM-DD" for a date. */
export function isoDay(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
const atMidnight = (iso: string) => new Date(`${iso}T00:00:00`);
function addDays(d: Date, n: number): Date {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}
function withTime(d: Date, minutes: number): Date {
  const x = new Date(d);
  x.setHours(Math.floor(minutes / 60), minutes % 60, 0, 0);
  return x;
}

/** "Sat 5 Dec": how a date reads inside a message. */
export const messageDate = (d: Date) => d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });

/** "8:00 am" style label for minutes after midnight. */
export function timeLabel(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
}

/** Every full hour of the day, for time selects. */
export const HOUR_OPTIONS: number[] = Array.from({ length: 24 }, (_, h) => h * 60);

export const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? name;

/** Replace {first_name}, {date} and {amount}. A placeholder with no value is left as typed. */
export function fillTemplate(template: string, values: Partial<Record<"first_name" | "date" | "amount", string>>): string {
  return template.replace(/\{(first_name|date|amount)\}/g, (whole, key: "first_name" | "date" | "amount") => values[key] ?? whole);
}

/** Placeholders in a message that Arcwell does not know, e.g. "{name}". */
export function unknownPlaceholders(template: string): string[] {
  const found = template.match(/\{[^{}]*\}/g) ?? [];
  return Array.from(new Set(found.filter((p) => !(PLACEHOLDERS as readonly string[]).includes(p))));
}

/** Whether a time of day (minutes) falls in quiet hours. */
export function inQuietHours(minutes: number, quiet: QuietHours): boolean {
  if (quiet.start === quiet.end) return false;
  return quiet.start < quiet.end ? minutes >= quiet.start && minutes < quiet.end : minutes >= quiet.start || minutes < quiet.end;
}

/** A send time inside quiet hours moves to the end of quiet hours (the next morning). */
export function applyQuietHours(date: Date, quiet: QuietHours): Date {
  const minutes = date.getHours() * 60 + date.getMinutes();
  if (!inQuietHours(minutes, quiet)) return new Date(date);
  // Evening side of a window that crosses midnight: the quiet period ends tomorrow.
  const crosses = quiet.start > quiet.end;
  const nextDay = crosses ? minutes >= quiet.start : false;
  return withTime(nextDay ? addDays(date, 1) : date, quiet.end);
}

/** Dates in [from, to] that fall on a weekday like "Sat" (or "Saturday"). */
function weekdayDates(day: string, from: Date, to: Date): Date[] {
  const target = WEEKDAYS.indexOf(day.slice(0, 3));
  if (target < 0) return [];
  const out: Date[] = [];
  for (let d = new Date(from); d <= to; d = addDays(d, 1)) if (d.getDay() === target) out.push(new Date(d));
  return out;
}

/* ------------------------------------------------------------------ upcoming */

export type UpcomingItem = {
  id: string;
  /** ISO timestamp the reminder will be sent, after quiet hours. */
  when: string;
  rule: RuleKey;
  clientId?: string;
  leadId?: string;
  /** Who receives it: a client, or the coach about a lead. */
  name: string;
  text: string;
  /** True when quiet hours moved it from the rule's time. */
  moved: boolean;
  /** Sent only if this is still true at send time, e.g. "Only if no check-in arrives". */
  condition?: string;
};

type Trigger = { base: Date; clientId?: string; leadId?: string; name: string; values: Record<string, string>; condition?: string };

/** Has the client checked in for the check-in day `day` (from two days before it onwards)? */
function checkedInFor(client: Client, day: Date): boolean {
  if (!client.lastCheckIn) return false;
  return atMidnight(client.lastCheckIn).getTime() >= addDays(day, -2).getTime();
}

function triggersFor(rule: ReminderRule, info: RuleInfo, clients: Client[], leads: Lead[], from: Date, to: Date, today: Date): Trigger[] {
  const offsets = (info.timings.find((t) => t.key === rule.timing) ?? info.timings[0])?.offsets ?? [0];
  const span = Math.max(...offsets.map(Math.abs)) + 1;
  // Trigger dates far enough either side of the window for every offset to land inside it.
  const lo = addDays(from, -span);
  const hi = addDays(to, span);
  const active = clients.filter((c) => c.status === "active");
  const out: Trigger[] = [];

  const fee = (c: Client) => (c.feeInr !== null ? inr(c.feeInr) : "your renewal fee");

  for (const off of offsets) {
    if (rule.key === "checkin-due" || rule.key === "checkin-missed") {
      for (const c of active) {
        if (!c.journey.started.transformation && !c.lastCheckIn) continue; // no plan yet, no weekly check-in
        for (const day of weekdayDates(c.checkInDay, lo, hi)) {
          const values = { first_name: firstName(c.name), date: messageDate(day) };
          if (rule.key === "checkin-due") {
            if (day <= today && checkedInFor(c, day)) continue;
            out.push({ base: addDays(day, off), clientId: c.id, name: c.name, values });
          } else {
            const past = day < today;
            if (past && checkedInFor(c, day)) continue;
            out.push({ base: addDays(day, off), clientId: c.id, name: c.name, values, condition: past ? undefined : "Only if no check-in arrives" });
          }
        }
      }
    } else if (rule.key === "renewal" || rule.key === "payment-overdue") {
      for (const c of active) {
        if (!c.nextRenewal) continue;
        const day = atMidnight(c.nextRenewal);
        out.push({
          base: addDays(day, off),
          clientId: c.id,
          name: c.name,
          values: { first_name: firstName(c.name), date: messageDate(day), amount: fee(c) },
          condition: rule.key === "payment-overdue" ? "Only if still unpaid" : undefined,
        });
      }
    } else if (rule.key === "missed-workouts") {
      for (const c of active) {
        if (c.adherence === null || adherenceBand(c.adherence) !== "behind") continue;
        const day = addDays(today, off);
        out.push({ base: day, clientId: c.id, name: c.name, values: { first_name: firstName(c.name), date: messageDate(day) } });
      }
    } else if (rule.key === "lead-followup") {
      for (const l of leads) {
        if (l.stage === "Converted" || l.stage === "Lost") continue;
        const day = atMidnight(l.due);
        out.push({ base: addDays(day, off), leadId: l.id, name: l.name, values: { first_name: firstName(l.name), date: messageDate(day) } });
      }
    }
  }
  return out;
}

/**
 * What will be sent in the next `days` days: every rule that is on, against every client and
 * lead, minus paused clients, with quiet hours applied. Sorted by send time.
 */
export function upcomingReminders({
  clients,
  leads,
  rules,
  quiet,
  paused,
  now = new Date(),
  days = 7,
}: {
  clients: Client[];
  leads: Lead[];
  rules: ReminderRule[];
  quiet: QuietHours;
  paused: Set<string>;
  now?: Date;
  days?: number;
}): UpcomingItem[] {
  const today = atMidnight(isoDay(now));
  const end = new Date(now.getTime() + days * DAY_MS);
  const items: UpcomingItem[] = [];
  const seen = new Set<string>();
  for (const rule of rules) {
    if (!rule.on) continue;
    const info = RULE_INFO[rule.key];
    for (const t of triggersFor(rule, info, clients, leads, today, atMidnight(isoDay(end)), today)) {
      if (t.clientId && paused.has(t.clientId)) continue;
      const planned = withTime(t.base, rule.at);
      const when = applyQuietHours(planned, quiet);
      if (when < now || when >= end) continue;
      const id = `${rule.key}:${t.clientId ?? t.leadId}:${isoDay(planned)}`;
      if (seen.has(id)) continue;
      seen.add(id);
      items.push({
        id,
        when: when.toISOString(),
        rule: rule.key,
        clientId: t.clientId,
        leadId: t.leadId,
        name: t.name,
        text: fillTemplate(rule.message, t.values),
        moved: when.getTime() !== planned.getTime(),
        condition: t.condition,
      });
    }
  }
  return items.sort((a, b) => a.when.localeCompare(b.when) || a.name.localeCompare(b.name));
}

/** Upcoming items grouped by local day, in order: [{ day: "YYYY-MM-DD", items }]. */
export function groupByDay(items: UpcomingItem[]): { day: string; items: UpcomingItem[] }[] {
  const groups: { day: string; items: UpcomingItem[] }[] = [];
  for (const it of items) {
    const day = isoDay(new Date(it.when));
    const last = groups[groups.length - 1];
    if (last && last.day === day) last.items.push(it);
    else groups.push({ day, items: [it] });
  }
  return groups;
}

/**
 * The message filled for a real sample recipient, for the preview under "Edit message".
 * Uses the rule's own trigger data when one exists, otherwise the first active client.
 */
export function previewFor(rule: ReminderRule, clients: Client[], leads: Lead[], now: Date = new Date()): { name: string; text: string } | null {
  const info = RULE_INFO[rule.key];
  const today = atMidnight(isoDay(now));
  const ts = triggersFor({ ...rule, on: true }, info, clients, leads, today, addDays(today, 30), today);
  const t = ts.find((x) => x.base >= today) ?? ts[0];
  if (t) return { name: t.name, text: fillTemplate(rule.message, t.values) };
  if (info.to === "coach") return null;
  const c = clients.find((x) => x.status === "active");
  if (!c) return null;
  return {
    name: c.name,
    text: fillTemplate(rule.message, {
      first_name: firstName(c.name),
      date: messageDate(c.nextRenewal ? atMidnight(c.nextRenewal) : today),
      amount: c.feeInr !== null ? inr(c.feeInr) : "your renewal fee",
    }),
  };
}

/** "Today", "Tomorrow" or "Thu, 3 Dec" for a day group heading. */
export function dayHeading(iso: string, now: Date = new Date()): string {
  const diff = Math.round((atMidnight(iso).getTime() - atMidnight(isoDay(now)).getTime()) / DAY_MS);
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  return messageDate(atMidnight(iso));
}

/** "6:00 pm" for an ISO timestamp, in local time. */
export const sendTime = (iso: string) => {
  const d = new Date(iso);
  return timeLabel(d.getHours() * 60 + d.getMinutes());
};

/** Clients matching a search, for the pause picker. */
export function searchClients(clients: Client[], query: string, limit = 6): Client[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  return clients.filter((c) => c.name.toLowerCase().includes(q)).slice(0, limit);
}

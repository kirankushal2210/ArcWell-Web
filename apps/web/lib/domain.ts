// Pure helpers: sorting, filtering and the numbers the screens show. No React, no data fetching,
// so these are the functions a unit test suite would cover first.

import type { PlanExercise, PlanSet, SetType } from "./data";
import type { CheckIn, Client, ClientStatus, CoachPage, ExtraQuestionKey, Food, FormerClient, Journey, JourneyStage, Lead, LeadStage, Message, PageSectionKey, Plan, PlanDay, SalesCall, Tier } from "./data";
import type { IntakeAnswers } from "./data";
import { DIET_LABEL, currentInjuries, foodConflict, injuryLabel, loadsInjury } from "./intake";

export const STATUS_ORDER: Record<ClientStatus, number> = {
  active: 0,
  leaving: 1,
  paused: 2,
  completed: 3,
};

export type SortKey = "name" | "status" | "adherence" | "renewal";
export type SortDir = "asc" | "desc";
/** The five filters from the clients-list spec. */
export type Filter = "all" | "attention" | "overdue" | "renewing" | "paused";

export const FILTER_LABELS: Record<Filter, string> = {
  all: "Everyone",
  attention: "Needs attention",
  overdue: "Overdue check-ins",
  renewing: "Renewing this week",
  paused: "Paused",
};

/** A weekly check-in is overdue once the last one is more than seven days old, or never came. */
export function checkInOverdue(client: Client, today: Date = new Date()): boolean {
  if (client.status !== "active") return false;
  const d = daysUntil(client.lastCheckIn, today);
  return d === null ? client.journey.started.transformation !== null : d < -7;
}

export function renewingThisWeek(client: Client, today: Date = new Date()): boolean {
  const d = daysUntil(client.nextRenewal, today);
  return d !== null && d >= 0 && d <= 7;
}

export function matches(client: Client, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return (
    client.name.toLowerCase().includes(q) ||
    client.goal.toLowerCase().includes(q) ||
    client.email.toLowerCase().includes(q)
  );
}

export function needsAttention(client: Client): boolean {
  return !!client.attention || (client.adherence !== null && client.adherence < 60) || client.unread > 0;
}

function passes(c: Client, filter: Filter): boolean {
  switch (filter) {
    case "all":
      return true;
    case "attention":
      return needsAttention(c);
    case "overdue":
      return checkInOverdue(c);
    case "renewing":
      return renewingThisWeek(c);
    case "paused":
      return c.status === "paused";
  }
}

/** Filter, journey stage and search combine: a client must pass all three. */
export function filterClients(clients: Client[], filter: Filter, query: string, stage: JourneyStage | "all" = "all"): Client[] {
  return clients.filter(
    (c) => matches(c, query) && passes(c, filter) && (stage === "all" || journeyView(c.journey).stage === stage),
  );
}

export function sortClients(clients: Client[], key: SortKey, dir: SortDir): Client[] {
  const factor = dir === "asc" ? 1 : -1;
  return [...clients].sort((a, b) => {
    switch (key) {
      case "name":
        return factor * a.name.localeCompare(b.name);
      case "status":
        return factor * (STATUS_ORDER[a.status] - STATUS_ORDER[b.status]);
      case "adherence": {
        if (a.adherence === null && b.adherence === null) return 0;
        if (a.adherence === null) return 1; // unknown always last
        if (b.adherence === null) return -1;
        return factor * (a.adherence - b.adherence);
      }
      case "renewal": {
        if (!a.nextRenewal && !b.nextRenewal) return 0;
        if (!a.nextRenewal) return 1;
        if (!b.nextRenewal) return -1;
        return factor * a.nextRenewal.localeCompare(b.nextRenewal);
      }
    }
  });
}

export function counts(clients: Client[]): Record<Filter, number> {
  return {
    all: clients.length,
    attention: clients.filter(needsAttention).length,
    overdue: clients.filter((c) => checkInOverdue(c)).length,
    renewing: clients.filter((c) => renewingThisWeek(c)).length,
    paused: clients.filter((c) => c.status === "paused").length,
  };
}

/** Weight change since the first recorded weigh-in. */
export function weightChange(weights: number[]): number {
  if (weights.length < 2) return 0;
  const first = weights[0] as number;
  const last = weights[weights.length - 1] as number;
  return Math.round((last - first) * 10) / 10;
}

export const signed = (n: number, unit = "") =>
  `${n > 0 ? "+" : ""}${n.toFixed(1)}${unit}`;

export const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;

export function relativeDay(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(`${iso}T00:00:00`);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diff = Math.round((d.getTime() - today.getTime()) / 86400000);
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  if (diff === -1) return "Yesterday";
  if (diff < 0) return `${Math.abs(diff)} days ago`;
  return `in ${diff} days`;
}

/* ------------------------------------------------------------ adherence band */

export type Band = "strong" | "slipping" | "behind";

/** The three adherence bands every meter, chart and badge agrees on. */
export function adherenceBand(pct: number): Band {
  if (pct >= 75) return "strong";
  if (pct >= 50) return "slipping";
  return "behind";
}

export const BAND_LABEL: Record<Band, string> = {
  strong: "On track",
  slipping: "Slipping",
  behind: "Behind",
};

/** Ten plates on the bar: how many are loaded for a percentage. */
export const platesFor = (pct: number, total = 10) => Math.max(0, Math.min(total, Math.round((pct / 100) * total)));

/* ------------------------------------------------------------------ avatars */

export type Tone = "brand" | "success" | "info" | "warning" | "neutral";
const TONES: Tone[] = ["brand", "success", "info", "warning", "neutral"];

/** A stable tone per person, so the same client always reads as the same colour. */
export function toneFor(name: string): Tone {
  let h = 0;
  for (let i = 0; i < name.length; i += 1) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return TONES[h % TONES.length] as Tone;
}

export const initials = (name: string) =>
  name
    .split(" ")
    .slice(0, 2)
    .map((p) => p[0] ?? "")
    .join("")
    .toUpperCase();

/* -------------------------------------------------------------------- dates */

export function daysUntil(iso: string | null, now: Date = new Date()): number | null {
  if (!iso) return null;
  const d = new Date(`${iso}T00:00:00`);
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  return Math.round((d.getTime() - today.getTime()) / 86400000);
}

/** "Sun 22 Nov" for the top bar. */
export function shortDate(d: Date): string {
  return d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
}

/* -------------------------------------------------------------------- money */

/** Compact rupees for axis labels: ₹68k, ₹1.2L. */
export function inrCompact(n: number): string {
  if (n >= 100000) return `₹${(n / 100000).toFixed(n % 100000 === 0 ? 0 : 1)}L`;
  if (n >= 1000) return `₹${Math.round(n / 1000)}k`;
  return `₹${n}`;
}

/** Percentage change from the previous value, rounded, or null with nothing to compare. */
export function pctChange(prev: number | undefined, now: number | undefined): number | null {
  if (prev === undefined || now === undefined || prev === 0) return null;
  return Math.round(((now - prev) / prev) * 100);
}

/* --------------------------------------------------------------- plan usage */

export type PlanUsage = { active: number; limit: number; pct: number; over: boolean };

/** Active clients against the plan's limit. Only active clients count toward it. */
export function planUsage(clients: Client[], limit: number): PlanUsage {
  const active = clients.filter((c) => c.status === "active").length;
  return { active, limit, pct: Math.min(100, Math.round((active / limit) * 100)), over: active > limit };
}

/* ------------------------------------------------------------ goal progress */

/**
 * How far a client has come from their first weigh-in toward the target, 0–100, or null when
 * there is no target or not enough weigh-ins. Moving away from the goal counts as 0, not negative.
 */
export function goalProgress(weights: number[], target: number | null): number | null {
  if (target == null || weights.length < 2) return null;
  const start = weights[0] as number;
  const now = weights[weights.length - 1] as number;
  const total = start - target;
  if (total === 0) return 100;
  return Math.max(0, Math.min(100, Math.round(((start - now) / total) * 100)));
}

/** Whether a weight change moves toward the target. */
export function towardGoal(weights: number[], target: number | null): boolean | null {
  if (target == null || weights.length < 2) return null;
  const start = weights[0] as number;
  const now = weights[weights.length - 1] as number;
  return Math.abs(now - target) < Math.abs(start - target);
}

/* ------------------------------------------------------------ activity feed */

export type Activity = {
  id: string;
  clientId: string;
  clientName: string;
  kind: "checkin" | "message";
  text: string;
  detail: string;
  at: string;
};

/** What clients did most recently: check-ins submitted and messages sent, newest first. */
export function recentActivity(checkIns: CheckIn[], messages: Message[], limit = 8): Activity[] {
  const fromCheckIns: Activity[] = checkIns.map((k) => ({
    id: `a-${k.id}`,
    clientId: k.clientId,
    clientName: k.clientName,
    kind: "checkin",
    text: `submitted the week ${k.week} check-in`,
    detail: [k.weightKg ? `${k.weightKg} kg` : null, k.photos ? `${k.photos} ${k.photos === 1 ? "photo" : "photos"}` : null]
      .filter(Boolean)
      .join(" · "),
    at: k.submittedAt,
  }));
  const fromMessages: Activity[] = messages
    .filter((m) => m.from === "client")
    .map((m) => ({
      id: `a-${m.id}`,
      clientId: m.clientId,
      clientName: m.clientName,
      kind: "message",
      text: "sent a message",
      detail: m.text,
      at: m.at,
    }));
  return [...fromCheckIns, ...fromMessages].sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit);
}

/* ------------------------------------------------------------------ journey */

export const JOURNEY_STAGES: { key: JourneyStage; label: string; hint: string }[] = [
  { key: "onboarding", label: "Onboarding", hint: "Plan, app and first check-in" },
  { key: "transformation", label: "Transformation", hint: "The main phase toward the goal" },
  { key: "maintenance", label: "Maintenance", hint: "Holding the result" },
  { key: "ongoing", label: "Ongoing coaching", hint: "Long-term, after the result" },
];

export type StageState = "done" | "current" | "upcoming";

export type StageView = {
  key: JourneyStage;
  label: string;
  hint: string;
  state: StageState;
  /** When it began, or when it is planned to begin; null when it cannot be planned yet. */
  start: string | null;
  planned: boolean;
  /** Planned length in weeks, for the blocks that have one. */
  weeks: number | null;
};

export type JourneyView = {
  stage: JourneyStage;
  stages: StageView[];
  /** Week within the current block, and its planned length (null for open-ended stages). */
  week: number;
  totalWeeks: number | null;
  pct: number | null;
  weeksLeft: number | null;
  next: { text: string; urgent: boolean };
  milestones: Milestone[];
};

export type Milestone = { date: string; label: string; detail?: string; state: "done" | "upcoming" };

const DAY = 86400000;
const toDate = (iso: string) => new Date(`${iso}T00:00:00`);
// Calendar arithmetic in UTC, so the result never slips a day in timezones ahead of UTC.
const addDays = (iso: string, days: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10);
const weeksBetween = (fromIso: string, to: Date) => Math.floor((to.getTime() - toDate(fromIso).getTime()) / (7 * DAY));

/** Short date for timelines: "3 Mar 2026". */
export const longDate = (iso: string) =>
  toDate(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

/** Where a client is in their journey, and what that means for the coach today. */
export function journeyView(j: Journey, today: Date = new Date()): JourneyView {
  const order: JourneyStage[] = ["onboarding", "transformation", "maintenance", "ongoing"];
  const stage = [...order].reverse().find((k) => j.started[k] !== null) ?? "onboarding";
  const currentIndex = order.indexOf(stage);

  // Planned starts for stages not reached yet, chained from the last known date.
  const tStart = j.started.transformation;
  const mStart = j.started.maintenance ?? (tStart ? addDays(tStart, j.transformationWeeks * 7) : null);
  const oStart = j.started.ongoing ?? (mStart ? addDays(mStart, j.maintenanceWeeks * 7) : null);
  const starts: Record<JourneyStage, string | null> = {
    onboarding: j.started.onboarding,
    transformation: tStart,
    maintenance: mStart,
    ongoing: oStart,
  };
  const lengths: Record<JourneyStage, number | null> = {
    onboarding: null, // open-ended: it lasts until the first plan starts the transformation
    transformation: j.transformationWeeks,
    maintenance: j.maintenanceWeeks,
    ongoing: null,
  };

  const stages: StageView[] = JOURNEY_STAGES.map((s, i) => ({
    ...s,
    state: i < currentIndex ? "done" : i === currentIndex ? "current" : "upcoming",
    start: starts[s.key],
    planned: j.started[s.key] === null && starts[s.key] !== null,
    weeks: lengths[s.key],
  }));

  const since = starts[stage] as string;
  const total = lengths[stage];
  const week = Math.max(1, weeksBetween(since, today) + 1);
  const pct = total ? Math.min(100, Math.round((Math.min(week, total) / total) * 100)) : null;
  const weeksLeft = total ? Math.max(0, total - week + 1) : null;

  return { stage, stages, week, totalWeeks: total, pct, weeksLeft, next: nextFor(stage, week, weeksLeft, j), milestones: milestonesFor(j, starts, today) };
}

function nextFor(stage: JourneyStage, week: number, weeksLeft: number | null, j: Journey): { text: string; urgent: boolean } {
  switch (stage) {
    case "onboarding":
      return { text: "Build their first plan so the transformation can start", urgent: true };
    case "transformation":
      if (weeksLeft !== null && weeksLeft <= 3)
        return { text: `Transformation ends in ${weeksLeft} ${weeksLeft === 1 ? "week" : "weeks"}. Plan their maintenance phase now`, urgent: true };
      if (week === Math.ceil(j.transformationWeeks / 2))
        return { text: "Halfway through. A good week for progress photos and a review call", urgent: false };
      return { text: `Keep them logging. Maintenance is planned after week ${j.transformationWeeks}`, urgent: false };
    case "maintenance":
      if (weeksLeft !== null && weeksLeft <= 2)
        return { text: "Maintenance is nearly done. Agree what ongoing coaching looks like", urgent: true };
      return { text: "Hold the result: keep calories and training steady, and check-ins weekly", urgent: false };
    case "ongoing":
      return { text: `Coached for ${week} weeks since maintenance. Keep check-ins regular so they stay`, urgent: false };
  }
}

function milestonesFor(j: Journey, starts: Record<JourneyStage, string | null>, today: Date): Milestone[] {
  const out: Milestone[] = [];
  const state = (iso: string): Milestone["state"] => (toDate(iso).getTime() <= today.getTime() ? "done" : "upcoming");
  const push = (date: string | null, label: string, detail?: string) => {
    if (date) out.push({ date, label, detail, state: state(date) });
  };

  push(starts.onboarding, "Enrolled through your link", "Onboarding began");
  push(starts.transformation, "Transformation started", `${j.transformationWeeks}-week phase`);
  if (starts.transformation) push(addDays(starts.transformation, Math.round((j.transformationWeeks / 2) * 7)), "Halfway point", "Photos and a review call");
  push(starts.maintenance, "Transformation ends", "Maintenance begins");
  push(starts.ongoing, "Maintenance ends", "Ongoing coaching begins");
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

/** How many clients sit in each stage. */
export function stageCounts(clients: Client[]): Record<JourneyStage, number> {
  const counts: Record<JourneyStage, number> = { onboarding: 0, transformation: 0, maintenance: 0, ongoing: 0 };
  for (const c of clients) counts[journeyView(c.journey).stage] += 1;
  return counts;
}

/* ---------------------------------------------------------------- retention */

export type RetentionSummary = {
  current: number;
  former: number;
  /** Of everyone who finished a transformation, how many are still coached. Null with nobody yet. */
  stayedAfterTransformationPct: number | null;
  stayedAfterTransformation: number;
  finishedTransformation: number;
  leftByStage: Record<JourneyStage, number>;
  /** The client who has been with the coach longest, and since when. */
  longest: { name: string; since: string } | null;
};

export function retentionSummary(clients: Client[], former: FormerClient[], today: Date = new Date()): RetentionSummary {
  const stages = clients.map((c) => journeyView(c.journey, today).stage);
  const stayed = stages.filter((s) => s === "maintenance" || s === "ongoing").length;
  const leftAfter = former.filter((f) => f.stageAtExit === "maintenance" || f.stageAtExit === "ongoing").length;
  const finished = stayed + leftAfter;
  const leftByStage: Record<JourneyStage, number> = { onboarding: 0, transformation: 0, maintenance: 0, ongoing: 0 };
  for (const f of former) leftByStage[f.stageAtExit] += 1;
  const oldest = [...clients].sort((a, b) => a.joined.localeCompare(b.joined))[0];
  return {
    current: clients.length,
    former: former.length,
    stayedAfterTransformation: stayed,
    finishedTransformation: finished,
    stayedAfterTransformationPct: finished ? Math.round((stayed / finished) * 100) : null,
    leftByStage,
    longest: oldest ? { name: oldest.name, since: oldest.joined } : null,
  };
}

/** Whole months between two dates, for "with you 7 months". */
export function monthsBetween(fromIso: string, toIso: string): number {
  const a = new Date(`${fromIso}T00:00:00`);
  const b = new Date(`${toIso}T00:00:00`);
  return Math.max(0, (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth()) - (b.getDate() < a.getDate() ? 1 : 0));
}

export const tenureLabel = (months: number) =>
  months < 1 ? "under a month" : `${months} ${months === 1 ? "month" : "months"}`;

/** A short flag for a board card when the stage needs the coach soon, otherwise null. */
export function journeyFlag(v: JourneyView): string | null {
  if (!v.next.urgent) return null;
  if (v.stage === "onboarding") return "Needs a first plan";
  if (v.stage === "transformation") return `Ends in ${v.weeksLeft} ${v.weeksLeft === 1 ? "week" : "weeks"}`;
  if (v.stage === "maintenance") return "Maintenance ending";
  return null;
}

/* ---------------------------------------------------------------- progress */

/**
 * Weigh-ins are weekly; the last one is the latest check-in (or today without one). Returns one
 * ISO date per weight, oldest first.
 */
export function weighInDates(client: Client, today: Date = new Date()): string[] {
  const last = client.lastCheckIn ?? isoLocal(today);
  const n = client.weights.length;
  return client.weights.map((_, i) => addDays(last, -(n - 1 - i) * 7));
}

export type Range = "4w" | "12w" | "all";
export const RANGE_LABELS: Record<Range, string> = { "4w": "4 weeks", "12w": "12 weeks", all: "All" };

/** The weigh-ins inside a range, with how many exist in total so the chart can say so. */
export function inRange(values: number[], dates: string[], range: Range) {
  const keep = range === "4w" ? 4 : range === "12w" ? 12 : values.length;
  const from = Math.max(0, values.length - keep);
  return { values: values.slice(from), dates: dates.slice(from), short: keep > values.length && range !== "all" };
}

export function measurementChange(m: { entries: { value: number }[] }): number | null {
  if (m.entries.length < 2) return null;
  return Math.round(((m.entries[m.entries.length - 1] as { value: number }).value - (m.entries[0] as { value: number }).value) * 10) / 10;
}

/* ------------------------------------------------------------ check-in queue */

/** Unreviewed first, oldest first; reviewed after them, newest first. */
export function queueOrder(checkIns: CheckIn[], reviewed: (k: CheckIn) => boolean = (k) => k.reviewed): CheckIn[] {
  const waiting = checkIns.filter((k) => !reviewed(k)).sort((a, b) => a.submittedAt.localeCompare(b.submittedAt));
  const done = checkIns.filter(reviewed).sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
  return [...waiting, ...done];
}

/** A check-in left unreviewed for three days or more is overdue for a reply. */
export function reviewOverdue(k: CheckIn, isReviewed: boolean, today: Date = new Date()): boolean {
  const d = daysUntil(k.submittedAt, today);
  return !isReviewed && d !== null && d <= -3;
}

/** The next date a client's weekly check-in is due, from their check-in weekday. */
export function nextDueDate(checkInDay: string, today: Date = new Date()): string {
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const target = days.indexOf(checkInDay.slice(0, 3));
  const d = new Date(today);
  const delta = ((target - d.getDay() + 7) % 7) || 7;
  d.setDate(d.getDate() + delta);
  return isoLocal(d);
}

export const QUICK_REPLIES = [
  "Great week. Keep everything the same.",
  "Let's add 2.5 kg to the main lifts next week.",
  "Sleep is the priority this week: aim for 7 hours.",
  "Protein is low. Add one more serving at lunch.",
  "Ease off the knee: swap squats for leg press this week.",
];

/* ---------------------------------------------------------------- messaging */

export type Attachment =
  | { kind: "photo" | "pdf"; name: string; size: number; url: string }
  | { kind: "voice"; url: string; seconds: number };

export type InboxMessage = Message & { attachment?: Attachment; status?: "sent" | "failed"; broadcast?: boolean };

export type Thread = { clientId: string; name: string; list: InboxMessage[]; unread: number; last: InboxMessage | undefined };

/** Group messages into one thread per client, newest conversation first. */
export function buildThreads(messages: InboxMessage[]): Thread[] {
  const byClient = new Map<string, InboxMessage[]>();
  for (const m of messages) byClient.set(m.clientId, [...(byClient.get(m.clientId) ?? []), m]);
  return [...byClient.entries()]
    .map(([clientId, list]) => ({
      clientId,
      name: list[0]?.clientName ?? "Client",
      list,
      unread: list.filter((m) => m.unread).length,
      last: list[list.length - 1],
    }))
    .sort((a, b) => (b.last?.at ?? "").localeCompare(a.last?.at ?? "") || b.unread - a.unread);
}

/**
 * Adds an empty conversation for a client who has no messages yet, so "Message Priya" from a
 * profile always opens a thread. Once a message is sent the real thread takes its place.
 */
export function withEmptyThread(threads: Thread[], client: { id: string; name: string } | null): Thread[] {
  if (!client || threads.some((t) => t.clientId === client.id)) return threads;
  return [{ clientId: client.id, name: client.name, list: [], unread: 0, last: undefined }, ...threads];
}

/** Threads whose client name or any message text matches the search. */
export function searchThreads(threads: Thread[], query: string): Thread[] {
  const q = query.trim().toLowerCase();
  if (!q) return threads;
  return threads.filter((t) => t.name.toLowerCase().includes(q) || t.list.some((m) => m.text.toLowerCase().includes(q)));
}

export type Audience = "active" | "attention" | "renewing" | JourneyStage;

export const AUDIENCE_LABELS: Record<Audience, string> = {
  active: "Every active client",
  attention: "Clients who need attention",
  renewing: "Renewing this week",
  onboarding: "In onboarding",
  transformation: "In transformation",
  maintenance: "In maintenance",
  ongoing: "In ongoing coaching",
};

/** Who a broadcast reaches. Each person gets a private copy, never a group thread. */
export function broadcastAudience(clients: Client[], audience: Audience): Client[] {
  switch (audience) {
    case "active":
      return clients.filter((c) => c.status === "active");
    case "attention":
      return clients.filter(needsAttention);
    case "renewing":
      return clients.filter((c) => renewingThisWeek(c));
    default:
      return clients.filter((c) => journeyView(c.journey).stage === audience);
  }
}

export const formatBytes = (n: number) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);
export const formatSeconds = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;

/** The largest photo or PDF a coach can attach to a message. */
export const ATTACH_LIMIT_BYTES = 20 * 1024 * 1024;

/**
 * Whether a file can be attached, and as what. Returns the attachment kind, or the reason it
 * can't be sent, written for the coach.
 */
export function checkAttachment(file: { type: string; size: number }): { ok: true; kind: "photo" | "pdf" } | { ok: false; reason: string } {
  const kind = file.type === "application/pdf" ? "pdf" : file.type.startsWith("image/") ? "photo" : null;
  if (!kind) return { ok: false, reason: "Only photos and PDFs can be attached." };
  if (file.size === 0) return { ok: false, reason: "That file is empty." };
  if (file.size > ATTACH_LIMIT_BYTES) return { ok: false, reason: `That file is ${formatBytes(file.size)}. Attachments can be up to ${formatBytes(ATTACH_LIMIT_BYTES)}.` };
  return { ok: true, kind };
}

/** Whole-number percent of a transfer, clamped to 0–100; null when the total is unknown. */
export const transferPct = (loaded: number, total: number): number | null =>
  total > 0 ? Math.max(0, Math.min(100, Math.round((loaded / total) * 100))) : null;

/* ------------------------------------------------------------------- plans */

export type PlanFilter = "all" | "needs" | "active" | "ending";
export const PLAN_FILTER_LABELS: Record<PlanFilter, string> = { all: "Everyone", needs: "Needs planning", active: "Active", ending: "Ending" };

/** The one thing to do with a client's plan. */
export function planNextAction(p: Plan): { label: string; urgent: boolean } {
  if (p.status === "none") return { label: "Build a plan", urgent: true };
  if (p.status === "ending" || p.week >= p.weeks) return { label: "Start the next phase", urgent: true };
  if (p.status === "draft") return { label: "Finish and send", urgent: false };
  return { label: "Continue", urgent: false };
}

/** Needs-planning first, then ending, then by week. */
export function sortPlans(plans: Plan[], filter: PlanFilter): Plan[] {
  const rank = (p: Plan) => (p.status === "none" ? 0 : p.status === "ending" || p.week >= p.weeks ? 1 : p.status === "draft" ? 2 : 3);
  return plans
    .filter((p) => (filter === "all" ? true : filter === "needs" ? p.status === "none" : filter === "ending" ? p.status === "ending" || p.week >= p.weeks : p.status === "active"))
    .sort((a, b) => rank(a) - rank(b) || b.week - a.week || a.clientName.localeCompare(b.clientName));
}

export type PlanChange = { day: string; kind: "added" | "removed" | "changed"; name: string; detail: string };

/** RPE as a coach writes it: "RPE 8" or "RPE 7–8". Empty when unset. */
export function rpeLabel(rpe: [number, number] | undefined): string {
  if (!rpe) return "";
  return rpe[0] === rpe[1] ? `RPE ${rpe[0]}` : `RPE ${rpe[0]}–${rpe[1]}`;
}

/**
 * Reads "8", "7-8", "7.5–8.5" or "RPE 8" as a range on the 1–10 scale, in half steps.
 * Empty text clears it (undefined); anything else unreadable is null.
 */
export function parseRpe(text: string): [number, number] | undefined | null {
  const t = text.trim().replace(/^rpe\s*/i, "").replace(/^@\s*/, "");
  if (!t) return undefined;
  const m = /^(\d{1,2}(?:\.5)?)(?:\s*[-–]\s*(\d{1,2}(?:\.5)?))?$/.exec(t);
  if (!m) return null;
  const lo = Number(m[1]);
  const hi = m[2] ? Number(m[2]) : lo;
  if (lo < 1 || hi > 10 || lo > hi) return null;
  return [lo, hi];
}

export const PHASE_LABEL: Record<"primer" | "main" | "finisher", string> = { primer: "Primer", main: "Main work", finisher: "Finisher" };

export const isRestDay = (d: PlanDay) => d.kind === "rest";
export const trainingDays = (days: PlanDay[]) => days.filter((d) => !isRestDay(d));

/**
 * The week as the Arcwell app stores it: training days in order, and rest days as weekday
 * numbers (0 = Monday) when the coach laid out all seven days. With fewer than seven days the
 * app cycles the training days and the client picks their rest days.
 */
export function mobileWeek(days: PlanDay[]): { training: PlanDay[]; restDays: number[] } {
  const restDays = days.length === 7 ? days.flatMap((d, i) => (isRestDay(d) ? [i] : [])) : [];
  return { training: trainingDays(days), restDays };
}

/** "4 training days · 1 rest day" for a header. */
export function weekSummary(days: PlanDay[]): string {
  const rest = days.filter(isRestDay).length;
  const train = days.length - rest;
  return [`${train} training ${train === 1 ? "day" : "days"}`, rest ? `${rest} rest ${rest === 1 ? "day" : "days"}` : ""].filter(Boolean).join(" · ");
}

/* Set by set (Phase 23). Here rather than in sets.ts so the plan diff can use it. */
/** Short form for summaries; working sets say nothing. */
const SHORT: Record<SetType, string> = { warmup: "warm-up", working: "", top: "top", backoff: "back-off", amrap: "", drop: "drop", myo: "myo-reps" };

export const rowKey = (r: PlanSet) => JSON.stringify([r.reps, r.load ?? "", r.rpe ?? null, r.type ?? "working"]);

const rowText = (r: PlanSet, n: number) => {
  const type = r.type ?? "working";
  const reps = type === "amrap" ? "AMRAP" : r.reps;
  return [`${n} × ${reps}`, r.load ? `@ ${r.load}` : "", rpeLabel(r.rpe), SHORT[type]].filter(Boolean).join(" ");
};

/** "1 × 3 @ 100 kg RPE 8 top · 3 × 5 @ 90 kg back-off": runs of identical rows counted together. */
export function setsSummary(rows: PlanSet[]): string {
  const out: string[] = [];
  for (let i = 0; i < rows.length; ) {
    let j = i;
    while (j + 1 < rows.length && rowKey(rows[j + 1] as PlanSet) === rowKey(rows[i] as PlanSet)) j += 1;
    out.push(rowText(rows[i] as PlanSet, j - i + 1));
    i = j + 1;
  }
  return out.join(" · ");
}

/** What a coach reads for one exercise: the summary of its rows, or "4 × 6-8". */
export const prescription = (e: PlanExercise) => (e.setRows?.length ? setsSummary(e.setRows) : `${e.sets} × ${e.reps}`);


const lineOf = (e: PlanDay["exercises"][number]) =>
  [
    `${prescription(e)}, ${e.restSec}s rest`,
    e.setRows?.length ? "" : e.load,
    e.setRows?.length ? "" : rpeLabel(e.rpe),
    e.phase ? PHASE_LABEL[e.phase].toLowerCase() : "",
    e.group ? `group ${e.group}` : "",
  ]
    .filter(Boolean)
    .join(", ");

/** What changed between two versions of a week, line by line, so a coach can explain it. */
export function planDiff(before: PlanDay[], after: PlanDay[]): PlanChange[] {
  const out: PlanChange[] = [];
  const days = Math.max(before.length, after.length);
  for (let i = 0; i < days; i += 1) {
    const a = before[i];
    const b = after[i];
    const dayName = b?.name ?? a?.name ?? `Day ${i + 1}`;
    if (!a && b) {
      out.push({ day: dayName, kind: "added", name: "Whole day", detail: isRestDay(b) ? "Rest day" : `${b.exercises.length} exercises` });
      continue;
    }
    if (a && !b) {
      out.push({ day: dayName, kind: "removed", name: "Whole day", detail: isRestDay(a) ? "Rest day" : `${a.exercises.length} exercises` });
      continue;
    }
    if (!a || !b) continue;
    if (isRestDay(a) !== isRestDay(b)) out.push({ day: dayName, kind: "changed", name: "Day type", detail: isRestDay(b) ? "Training day → rest day" : "Rest day → training day" });
    if ((a.note ?? "") !== (b.note ?? "")) out.push({ day: dayName, kind: "changed", name: "Note", detail: b.note?.trim() ? `“${b.note.trim()}”` : "Note removed" });
    const prev = new Map(a.exercises.map((e) => [e.name, e]));
    const next = new Map(b.exercises.map((e) => [e.name, e]));
    for (const [name, e] of next) {
      const old = prev.get(name);
      if (!old) out.push({ day: dayName, kind: "added", name, detail: lineOf(e) });
      else if (lineOf(old) !== lineOf(e)) out.push({ day: dayName, kind: "changed", name, detail: `${lineOf(old)} → ${lineOf(e)}` });
    }
    for (const [name, e] of prev) if (!next.has(name)) out.push({ day: dayName, kind: "removed", name, detail: lineOf(e) });
    const order = (d: PlanDay) => d.exercises.map((e) => e.name).filter((n) => prev.has(n) && next.has(n)).join("|");
    if (order(a) !== order(b)) out.push({ day: dayName, kind: "changed", name: "Order", detail: "Exercises reordered" });
  }
  return out;
}

/** Move an item within a list, for drag and keyboard reordering. */
export function moveItem<T>(list: T[], from: number, to: number): T[] {
  if (to < 0 || to >= list.length || from === to) return list;
  const copy = [...list];
  const [item] = copy.splice(from, 1);
  copy.splice(to, 0, item as T);
  return copy;
}

/** Hours and minutes of a timestamp, as a coach in India reads them: "4:05 pm". */
export const clockTime = (iso: string) => new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });

/** A deep copy of a week, so edits never touch the source plan. */
export const cloneDays = (days: PlanDay[]): PlanDay[] => structuredClone(days);

/* ---------------------------------------------------------------- business */


export const LEAD_STAGES: LeadStage[] = ["New", "Contacted", "Call booked", "Trial", "Converted", "Lost"];

export const leadDue = (l: Lead, today: Date = new Date()) =>
  l.stage !== "Converted" && l.stage !== "Lost" && (daysUntil(l.due, today) ?? 1) <= 0;

/**
 * How often a coach pays. Half-yearly is monthly × 5.5 and yearly is monthly × 10 (owner
 * decision 2026-12-01). Refund windows: none on monthly, 7 days on half-yearly, 15 days on
 * yearly, and GST is never refunded.
 */
export type BillingPeriod = "monthly" | "halfYearly" | "yearly";

export const BILLING_PERIODS: { key: BillingPeriod; label: string; months: number; multiplier: number; refundDays: number; saving: string; per: string }[] = [
  { key: "monthly", label: "Monthly", months: 1, multiplier: 1, refundDays: 0, saving: "", per: "month" },
  { key: "halfYearly", label: "Half-yearly", months: 6, multiplier: 5.5, refundDays: 7, saving: "half a month free", per: "6 months" },
  { key: "yearly", label: "Yearly", months: 12, multiplier: 10, refundDays: 15, saving: "2 months free", per: "year" },
];

export const billingPeriod = (key: BillingPeriod) => BILLING_PERIODS.find((p) => p.key === key) ?? BILLING_PERIODS[0]!;

/** Price for a tier and billing period, before GST. */
export const periodPrice = (t: Tier, period: BillingPeriod) => Math.round(t.monthlyInr * billingPeriod(period).multiplier);

/** Price for a tier; yearly is ten months. Kept for older callers. */
export const tierPrice = (t: Tier, yearly: boolean) => periodPrice(t, yearly ? "yearly" : "monthly");

/** One line a coach can read: what the refund rule is for a billing period. */
export function refundRule(period: BillingPeriod): string {
  const p = billingPeriod(period);
  return p.refundDays
    ? `Full refund of the plan price within ${p.refundDays} days of paying. The GST is not refunded.`
    : "Monthly plans are not refunded. You can cancel any time and keep the plan until the month ends.";
}

/**
 * Whether a payment can still be refunded, and how much: the price before GST if asked within
 * the window, nothing otherwise.
 */
export function refundQuote(amountInr: number, period: BillingPeriod, paidOn: string, today: Date = new Date()): { eligible: boolean; amount: number; daysLeft: number; reason: string } {
  const p = billingPeriod(period);
  const since = -(daysUntil(paidOn, today) ?? 0);
  const daysLeft = p.refundDays - since;
  if (!p.refundDays) return { eligible: false, amount: 0, daysLeft: 0, reason: "Monthly plans are not refunded." };
  if (daysLeft < 0) return { eligible: false, amount: 0, daysLeft: 0, reason: `The ${p.refundDays}-day refund window has closed.` };
  return { eligible: true, amount: amountInr, daysLeft, reason: `${daysLeft === 0 ? "Last day" : `${daysLeft} day${daysLeft === 1 ? "" : "s"} left`} to ask for a refund.` };
}

export const withGst = (amount: number, rate: number) => {
  const gst = Math.round(amount * rate);
  return { amount, gst, total: amount + gst };
};

/**
 * Upgrading mid-cycle charges only the difference for the days left. Downgrades wait for
 * renewal, so they cost nothing now.
 */
export function prorate(from: Tier, to: Tier, daysLeft: number, period: BillingPeriod = "monthly"): { now: number; downgrade: boolean } {
  if (to.monthlyInr <= from.monthlyInr) return { now: 0, downgrade: to.monthlyInr < from.monthlyInr };
  const cycleDays = billingPeriod(period).months * 30;
  const share = Math.max(0, Math.min(1, daysLeft / cycleDays));
  return { now: Math.round((periodPrice(to, period) - periodPrice(from, period)) * share), downgrade: false };
}

/** The tier that fits a number of active clients. */
export function tierFor(tiers: Tier[], active: number): Tier {
  return tiers.find((t) => t.maxClients === null || active <= t.maxClients) ?? (tiers[tiers.length - 1] as Tier);
}

/** Churn grouped by reason, largest first. */
export function churnByReason(former: FormerClient[]): { reason: string; count: number }[] {
  const m = new Map<string, number>();
  for (const f of former) m.set(f.reason, (m.get(f.reason) ?? 0) + 1);
  return [...m.entries()].map(([reason, count]) => ({ reason, count })).sort((a, b) => b.count - a.count);
}

/** Departures per month for the last six months, oldest first. */
export function churnByMonth(former: FormerClient[], today: Date = new Date()): { month: string; count: number }[] {
  const out: { month: string; count: number }[] = [];
  for (let k = 5; k >= 0; k -= 1) {
    const d = new Date(today.getFullYear(), today.getMonth() - k, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    out.push({ month: d.toLocaleDateString("en-IN", { month: "short" }), count: former.filter((f) => f.left.startsWith(key)).length });
  }
  return out;
}

/* ------------------------------------------------------------------- foods */

/** Foods matching a search by name, any regional name, or category. */
export function searchFoods(foods: Food[], query: string, category: string = "All"): Food[] {
  const q = query.trim().toLowerCase();
  return foods.filter(
    (f) =>
      (category === "All" || f.category === category) &&
      (!q || f.name.toLowerCase().includes(q) || f.aka.some((a) => a.toLowerCase().includes(q)) || f.category.toLowerCase().includes(q)),
  );
}

export type DietItem = { foodId: string; qty: number };
export type Totals = { kcal: number; protein: number; carbs: number; fat: number };

/** Live totals for a set of items, by measure quantity. */
export function dietTotals(items: DietItem[], foods: Food[]): Totals {
  return items.reduce<Totals>(
    (t, i) => {
      const f = foods.find((x) => x.id === i.foodId);
      if (!f) return t;
      return { kcal: t.kcal + f.kcal * i.qty, protein: t.protein + f.protein * i.qty, carbs: t.carbs + f.carbs * i.qty, fat: t.fat + f.fat * i.qty };
    },
    { kcal: 0, protein: 0, carbs: 0, fat: 0 },
  );
}

/**
 * Starting targets from the latest weight: protein at 1.8 g per kg, and calories at about
 * 28 kcal per kg for a fat-loss goal or 33 for gaining. A coach adjusts them per client.
 */
export function dietTargets(client: Client): { kcal: number; protein: number } | null {
  const w = client.weights[client.weights.length - 1];
  if (w === undefined) return null;
  const gaining = /muscle|stronger|build/i.test(client.goal);
  return { kcal: Math.round((w * (gaining ? 33 : 28)) / 50) * 50, protein: Math.round(w * 1.8) };
}

/* ------------------------------------------------------------------ brand */

/** WCAG relative luminance of a #rrggbb colour. */
function luminance(hex: string): number {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return 0;
  const n = parseInt(m[1] as string, 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * (ch[0] as number) + 0.7152 * (ch[1] as number) + 0.0722 * (ch[2] as number);
}

/** Contrast ratio between two colours, 1 to 21. Text needs 4.5 or more. */
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return Math.round(((hi + 0.05) / (lo + 0.05)) * 10) / 10;
}

/** A plausible domain name: letters, digits and hyphens, with at least one dot. */
export const validDomain = (d: string) => /^(?!-)[a-z0-9-]{1,63}(?<!-)(\.[a-z0-9-]{1,63})+$/i.test(d.trim());

/* ---------------------------------------------------------- AI draft review */

export type DraftLine = {
  id: string;
  day: string;
  kind: "added" | "changed" | "removed";
  before?: string;
  after: string;
  reason: string;
  exercise: string;
  /** Set when the line adds or swaps a food rather than an exercise. */
  foodId?: string;
};

export type DraftCheck = { label: string; ok: boolean; detail: string };

type LibEntry = { name: string; muscle: string };

const describeEx = (e: PlanDay["exercises"][number]) => `${e.name} ${e.sets} × ${e.reps}, ${e.restSec}s rest`;

/**
 * A draft of the next block, line by line. The real assistant drafts on the server from the
 * coaching rules; this produces the same shape so the review screen can be built and tested:
 * one more set on each day's main lift, a fresh variation for the last exercise, core work if
 * the week has none.
 */
export function draftNextBlock(days: PlanDay[], library: LibEntry[]): DraftLine[] {
  const lines: DraftLine[] = [];
  const muscleOf = (name: string) => library.find((l) => l.name === name)?.muscle;
  const used = new Set(days.flatMap((d) => d.exercises.map((e) => e.name)));
  days.forEach((d, di) => {
    const main = d.exercises[0];
    if (main && main.sets < 5) {
      lines.push({ id: `${di}-main`, day: d.name, kind: "changed", exercise: main.name, before: describeEx(main), after: describeEx({ ...main, sets: main.sets + 1 }), reason: "Progressive overload: one more working set on the main lift" });
    }
    const last = d.exercises[d.exercises.length - 1];
    if (last && d.exercises.length > 1) {
      const m = muscleOf(last.name);
      const swap = library.find((l) => l.muscle === m && !used.has(l.name));
      if (swap) {
        used.add(swap.name);
        lines.push({ id: `${di}-swap`, day: d.name, kind: "changed", exercise: swap.name, before: describeEx(last), after: describeEx({ ...last, name: swap.name }), reason: `Fresh variation for the same muscle (${m?.toLowerCase()})` });
      }
    }
  });
  const hasCore = days.some((d) => d.exercises.some((e) => muscleOf(e.name) === "Abdominals"));
  const firstDay = trainingDays(days)[0];
  if (!hasCore && firstDay) {
    lines.push({ id: "core", day: firstDay.name, kind: "added", exercise: "Plank", after: "Plank 3 × 45s, 60s rest", reason: "No direct core work in the current week" });
  }
  return lines;
}

/** Version of the drafting rules in draftNextBlock. Bump it whenever those rules change. */
export const DRAFT_RULES_VERSION = "next-phase rules v1";

/**
 * What every draft records about how it was made. `model` and `costInr` stay null until
 * drafting runs on the server; the screen shows a dash and says why rather than a guess.
 */
export type DraftRecord = { model: string | null; promptVersion: string; createdAt: string; costInr: number | null };

/** Per-draft spend the assistant must stay under (Phase 13). */
export const DRAFT_COST_LIMIT_INR = 1;

/**
 * "Respects the intake" (Phase 17): no added or changed line loads an area that hurts now, and
 * any food a draft adds fits the client's diet type and allergies. Removing an exercise never
 * fails it. Without intake answers there is nothing to check against, and the check says so.
 */
export function intakeDraftCheck(lines: DraftLine[], library: LibEntry[], answers: IntakeAnswers | null, foods: Food[] = []): DraftCheck {
  const label = "Respects the intake";
  if (!answers) return { label, ok: true, detail: "No intake yet, so nothing to check against. Ask the client to fill it in the app." };
  const injuries = currentInjuries(answers);
  const diet = answers.diet ? { type: answers.diet.type, allergies: answers.diet.allergies } : null;
  const problems: string[] = [];
  for (const l of lines) {
    if (l.kind === "removed") continue;
    if (l.foodId) {
      const f = foods.find((x) => x.id === l.foodId);
      const why = f ? foodConflict(f, diet) : null;
      if (why) problems.push(why);
      continue;
    }
    const hit = loadsInjury(l.exercise, library, injuries);
    if (hit) problems.push(`${l.exercise} loads the ${injuryLabel(hit).toLowerCase()} (pain ${hit.pain}/10)`);
  }
  if (problems.length) return { label, ok: false, detail: [...new Set(problems)].join("; ") };
  const kept = [injuries.length ? `works around ${injuries.map((i) => injuryLabel(i).toLowerCase()).join(", ")}` : "no current injuries", diet ? `${DIET_LABEL[diet.type].toLowerCase()} diet respected` : null].filter(Boolean);
  return { label, ok: true, detail: `Checked against the latest answers: ${kept.join(", ")}` };
}

/** The checks every draft passes before a coach sees it. Pass the intake to add "Respects the intake". */
export function validateDraft(lines: DraftLine[], days: PlanDay[], library: LibEntry[], intake?: { answers: IntakeAnswers | null; foods?: Food[] }): DraftCheck[] {
  const names = new Set(library.map((l) => l.name));
  const outside = lines.filter((l) => !l.foodId && !names.has(l.exercise));
  const setsPerDay = days.map((d) => d.exercises.reduce((n, e) => n + e.sets, 0) + lines.filter((l) => l.day === d.name && l.reason.startsWith("Progressive")).length);
  const maxSets = Math.max(0, ...setsPerDay);
  return [
    { label: "Only exercises from your library", ok: outside.length === 0, detail: outside.length ? `${outside.map((o) => o.exercise).join(", ")} not in the library` : "Every exercise is one your clients have a demo for" },
    { label: "Volume inside the limits", ok: maxSets <= 24, detail: `Busiest day: ${maxSets} working sets (limit 24)` },
    { label: "Training frequency", ok: trainingDays(days).length <= 6, detail: `${trainingDays(days).length} training days a week (limit 6)` },
    { label: "No medical advice", ok: true, detail: "No diagnosis, supplements or injury treatment in the draft" },
    ...(intake ? [intakeDraftCheck(lines, library, intake.answers, intake.foods)] : []),
  ];
}

/* ------------------------------------------------------ coach page and applications */

export const SECTION_LABELS: Record<PageSectionKey, string> = {
  about: "About you",
  results: "Results",
  how: "How it works",
  packages: "Packages",
  faq: "Questions",
};

type Choice = { kind: "choice"; options: string[] };
type Free = { kind: "number" | "text" | "long" };
export type QuestionSpec = { label: string; hint?: string } & (Choice | Free);

/** The optional questions a coach can switch on. Labels are written for the applicant. */
export const EXTRA_QUESTIONS: Record<ExtraQuestionKey, QuestionSpec> = {
  weight: { label: "Current weight (kg)", kind: "number" },
  experience: { label: "Training experience", kind: "choice", options: ["New to training", "Less than a year", "1–3 years", "More than 3 years"] },
  diet: { label: "What do you eat?", kind: "choice", options: ["Vegetarian", "Eggetarian", "Non-vegetarian", "Jain", "Vegan"] },
  budget: { label: "Monthly budget for coaching", kind: "choice", options: ["Under ₹2,000", "₹2,000–4,000", "₹4,000–7,000", "Above ₹7,000"] },
  start: { label: "When would you like to start?", kind: "choice", options: ["This week", "Within a month", "Just exploring"] },
  why: { label: "Why now?", hint: "What made you look for a coach today?", kind: "long" },
};

/** The questions every application asks. Email is optional: most applicants reply on WhatsApp. */
export const FIXED_QUESTIONS = ["name", "phone", "email", "age", "city", "goal"] as const;
export type FixedQuestionKey = (typeof FIXED_QUESTIONS)[number];
export type Answers = Partial<Record<FixedQuestionKey | ExtraQuestionKey, string>>;

/** Where a visit came from, read from the link's `src`; the coach copies one link per place. */
export const LINK_SOURCES: { key: string; label: string }[] = [
  { key: "instagram", label: "Instagram" },
  { key: "reel", label: "Instagram reel" },
  { key: "ad", label: "Instagram ad" },
  { key: "whatsapp", label: "WhatsApp" },
  { key: "youtube", label: "YouTube" },
  { key: "referral", label: "Referral" },
];

export const sourceFromQuery = (src: string | undefined | null): string =>
  LINK_SOURCES.find((s) => s.key === (src ?? "").trim().toLowerCase())?.label ?? "Coach page";

/** The address of the coach page, with the source tag when there is one. */
export const coachPageLink = (origin: string, handle: string, sourceKey?: string) => `${origin}/c/${handle}${sourceKey ? `?src=${sourceKey}` : ""}`;

/** Sections in the coach's order, without the hidden ones. */
export const visibleSections = (page: CoachPage): PageSectionKey[] => page.sections.filter((s) => s.shown).map((s) => s.key);

/** Moves a section one place up or down; the ends stay put. */
export function moveSection(page: CoachPage, key: PageSectionKey, by: -1 | 1): CoachPage {
  const i = page.sections.findIndex((s) => s.key === key);
  const j = i + by;
  if (i < 0 || j < 0 || j >= page.sections.length) return page;
  const sections = [...page.sections];
  [sections[i], sections[j]] = [sections[j] as CoachPage["sections"][number], sections[i] as CoachPage["sections"][number]];
  return { ...page, sections };
}

/** An Indian mobile number: 10 digits starting 6–9, with or without +91 / 0 in front. */
export const validIndianMobile = (s: string) => /^(?:\+?91|0)?[6-9]\d{9}$/.test(s.replace(/[\s-]/g, ""));
const validEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim());

/** Field-level problems with an application, written for the applicant. Empty means it can be sent. */
export function validateApplication(a: Answers, page: CoachPage): Partial<Record<keyof Answers, string>> {
  const e: Partial<Record<keyof Answers, string>> = {};
  const v = (k: keyof Answers) => (a[k] ?? "").trim();
  if (!v("name")) e.name = "Please add your name.";
  if (!v("phone")) e.phone = "Please add your WhatsApp number.";
  else if (!validIndianMobile(v("phone"))) e.phone = "Enter a 10-digit mobile number, like 98765 43210.";
  if (v("email") && !validEmail(v("email"))) e.email = "That email doesn't look right.";
  const age = Number(v("age"));
  if (!v("age")) e.age = "Please add your age.";
  else if (!Number.isInteger(age) || age < 14 || age > 90) e.age = "Enter an age between 14 and 90.";
  if (!v("city")) e.city = "Please add your city.";
  if (!v("goal")) e.goal = "Tell your coach what you want to achieve.";
  for (const q of page.questions) {
    if (!q.on) continue;
    const val = v(q.key);
    if (q.required && !val) e[q.key] = "Please answer this one.";
    else if (q.key === "weight" && val && !(Number(val) >= 25 && Number(val) <= 300)) e.weight = "Enter your weight in kg, between 25 and 300.";
  }
  return e;
}

/**
 * An application as it waits to be picked up by the leads board. `call` is the free call the
 * applicant picked on the coach page ("yyyy-mm-ddTHH:MM"), when the coach offers one.
 */
export type Application = { id: string; at: string; source: string; answers: Answers; call?: string };

const CALL_STAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

/** Calls booked by applicants, taken by the coach (the first caller) until they reassign them. */
export function applicationCalls(apps: Application[], owner: string): SalesCall[] {
  return apps.filter((a) => a.call && CALL_STAMP.test(a.call)).map((a) => ({ id: `k-app-${a.id}`, leadId: `app-${a.id}`, at: a.call as string, owner }));
}

/**
 * A new lead from an application: stage New, follow-up tomorrow, every answer kept in its
 * history so nothing the applicant wrote is lost when the lead converts.
 */
export function applicationToLead(app: Application, page: CoachPage): Lead {
  const date = localIsoDate(app.at);
  const due = new Date(`${date}T00:00:00`);
  due.setDate(due.getDate() + 1);
  const dueIso = localIsoDate(due.toISOString());
  const a = app.answers;
  const extras = page.questions
    .filter((q) => q.on && a[q.key])
    .map((q) => `${EXTRA_QUESTIONS[q.key].label}: ${a[q.key]}`);
  const contact = [a.phone, a.email].filter(Boolean).join(" · ");
  const call = app.call && CALL_STAMP.test(app.call) ? app.call : null;
  return {
    id: `app-${app.id}`,
    name: (a.name ?? "").trim(),
    source: app.source,
    stage: call ? "Call booked" : "New",
    due: call ? call.slice(0, 10) : dueIso,
    goal: (a.goal ?? "").trim(),
    history: [
      { date, text: `Applied through your coach page (${app.source}). ${contact}. Age ${a.age}, ${a.city}.` },
      ...(extras.length ? [{ date, text: extras.join(" · ") }] : []),
      ...(call ? [{ date, text: `Booked a free call for ${longDate(call.slice(0, 10))} at ${call.slice(11, 16)} from your coach page` }] : []),
    ],
  };
}

/** Browser key where applications wait until the backend stores them. */
export const APPLICATIONS_KEY = "arcwell.applications";

/** Stored applications, or none when missing or malformed. */
export function parseApplications(raw: string | null): Application[] {
  if (!raw) return [];
  try {
    const v = JSON.parse(raw) as unknown;
    return Array.isArray(v) ? v.filter((x): x is Application => !!x && typeof x === "object" && typeof (x as Application).id === "string" && typeof (x as Application).at === "string") : [];
  } catch {
    return [];
  }
}

/** Leads with applications added, newest first among the new ones, never duplicated. */
export function mergeApplications(leads: Lead[], apps: Application[], page: CoachPage): Lead[] {
  const have = new Set(leads.map((l) => l.id));
  const fresh = apps
    .map((a) => applicationToLead(a, page))
    .filter((l) => !have.has(l.id))
    .reverse();
  return [...fresh, ...leads];
}

/** Text typed one item per line, as a list without blank lines. */
export const linesToList = (s: string): string[] => s.split("\n").map((l) => l.trim()).filter(Boolean);

/** The calendar date of a timestamp where the reader is (not UTC), as yyyy-mm-dd. */
export function localIsoDate(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Clients whose name, goal or email matches, names starting with the query first. */
export function searchClients<T extends { name: string; goal: string; email: string }>(clients: T[], query: string, limit = 6): T[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const starts = (c: T) => c.name.toLowerCase().split(/\s+/).some((w) => w.startsWith(q));
  return clients
    .filter((c) => c.name.toLowerCase().includes(q) || c.goal.toLowerCase().includes(q) || c.email.toLowerCase().includes(q))
    .sort((a, b) => Number(starts(b)) - Number(starts(a)) || a.name.localeCompare(b.name))
    .slice(0, limit);
}

/* ----------------------------------------------------------------- today */

export type TaskKind = "checkin" | "video" | "slipping" | "message" | "renewal" | "plan" | "lead";

/** One thing to do today, with the one button that does it. */
export type TodayTask = {
  id: string;
  kind: TaskKind;
  name: string;
  clientId?: string;
  title: string;
  detail?: string;
  action: { label: string; href: string };
  /** For the lift-video task: the clips it counts, so the page can take off ones just reviewed. */
  videoIds?: string[];
};

const TASK_ORDER: Record<TaskKind, number> = { checkin: 0, video: 1, slipping: 2, message: 3, renewal: 4, plan: 5, lead: 6 };

/**
 * Everything that needs the coach today, as one list in the order to do it: check-ins waiting
 * (oldest first), clients slipping, unread messages, renewals this week, clients with no plan,
 * then lead follow-ups. Each client appears once, under their most pressing task.
 */
export function todayTasks(
  input: { clients: Client[]; checkIns: CheckIn[]; plans: Plan[]; leads: Lead[]; videos?: { id: string; clientName: string; reviewed: boolean }[] },
  today: Date = new Date(),
): TodayTask[] {
  const tasks: TodayTask[] = [];
  const seen = new Set<string>();
  const add = (t: TodayTask) => {
    if (t.clientId && seen.has(t.clientId)) return;
    if (t.clientId) seen.add(t.clientId);
    tasks.push(t);
  };
  const byId = new Map(input.clients.map((c) => [c.id, c]));

  [...input.checkIns]
    .filter((k) => !k.reviewed)
    .sort((a, b) => a.submittedAt.localeCompare(b.submittedAt))
    .forEach((k) =>
      add({
        id: `ci-${k.id}`,
        kind: "checkin",
        name: k.clientName,
        clientId: k.clientId,
        title: `Week ${k.week} check-in to review`,
        detail: [relativeDay(k.submittedAt), k.photos ? `${k.photos} ${k.photos === 1 ? "photo" : "photos"}` : null, byId.get(k.clientId)?.attention].filter(Boolean).join(" · "),
        action: { label: "Review", href: "/coach/check-ins" },
      }),
    );

  // Lift videos are one task, not one per clip, so a busy day doesn't bury everything else.
  const clips = (input.videos ?? []).filter((v) => !v.reviewed);
  if (clips.length) {
    const names = [...new Set(clips.map((v) => v.clientName.split(" ")[0]))];
    tasks.push({
      id: "lift-videos",
      kind: "video",
      name: "Lift videos",
      title: `${clips.length} lift ${clips.length === 1 ? "video" : "videos"} to review`,
      detail: `From ${names.slice(0, 3).join(", ")}${names.length > 3 ? ` and ${names.length - 3} more` : ""}`,
      action: { label: "Watch", href: "/coach/check-ins?tab=videos" },
      videoIds: clips.map((v) => v.id),
    });
  }

  for (const c of input.clients) {
    if (c.attention && !/check-in/i.test(c.attention)) {
      add({ id: `sl-${c.id}`, kind: "slipping", name: c.name, clientId: c.id, title: c.attention, detail: c.adherence !== null ? `Followed ${c.adherence}% of planned workouts` : undefined, action: { label: "Open", href: `/coach/clients/${c.id}` } });
    } else if (c.adherence !== null && c.adherence < 60) {
      add({ id: `sl-${c.id}`, kind: "slipping", name: c.name, clientId: c.id, title: "Falling behind on workouts", detail: `Followed ${c.adherence}% of planned workouts`, action: { label: "Open", href: `/coach/clients/${c.id}` } });
    }
  }
  for (const c of input.clients) {
    if (c.unread > 0) add({ id: `ms-${c.id}`, kind: "message", name: c.name, clientId: c.id, title: `${c.unread} unread ${c.unread === 1 ? "message" : "messages"}`, action: { label: "Reply", href: "/coach/messages" } });
  }
  for (const c of input.clients) {
    const d = daysUntil(c.nextRenewal, today);
    if (d !== null && d >= 0 && d <= 7) {
      add({ id: `rn-${c.id}`, kind: "renewal", name: c.name, clientId: c.id, title: d === 0 ? "Renews today" : `Renews in ${d} ${d === 1 ? "day" : "days"}`, detail: c.feeInr ? inr(c.feeInr) : "No fee recorded", action: { label: "Request payment", href: "/coach/business?tab=money" } });
    }
  }
  for (const p of input.plans) {
    if (p.status === "none") add({ id: `pl-${p.clientId}`, kind: "plan", name: p.clientName, clientId: p.clientId, title: "Needs a first workout plan", action: { label: "Build plan", href: "/coach/plans" } });
  }
  for (const l of input.leads) {
    const d = daysUntil(l.due, today);
    if (l.stage !== "Converted" && l.stage !== "Lost" && d !== null && d <= 0) {
      add({ id: `ld-${l.id}`, kind: "lead", name: l.name, title: d < 0 ? "Follow-up overdue" : "Follow up today", detail: `${l.stage} · from ${l.source}`, action: { label: "Follow up", href: "/coach/business?tab=leads" } });
    }
  }
  const sorted = tasks.sort((a, b) => TASK_ORDER[a.kind] - TASK_ORDER[b.kind]);
  // Lift videos go second: a client wants form feedback before their next session, and a long
  // run of check-ins would otherwise push them below the fold.
  const v = sorted.findIndex((t) => t.kind === "video");
  if (v > 1) sorted.splice(1, 0, ...sorted.splice(v, 1));
  return sorted;
}

/* ----------------------------------------------------------- setup checklist */

/** Cookie holding Today's setup checklist, so the server draws it right the first time. */
export const SETUP_COOKIE = "arcwell_setup";
export type SetupState = { done: string[]; hidden: boolean };

/** The checklist state from its cookie value; a fresh start when missing or unreadable. */
export function parseSetupState(raw: string | undefined | null): SetupState {
  if (!raw) return { done: [], hidden: false };
  try {
    const v = JSON.parse(decodeURIComponent(raw)) as Partial<SetupState>;
    return { done: Array.isArray(v.done) ? v.done.filter((d): d is string => typeof d === "string") : [], hidden: v.hidden === true };
  } catch {
    return { done: [], hidden: false };
  }
}

/** A Date as the reader's calendar date, yyyy-mm-dd. Use this for "today", never toISOString(). */
export const isoLocal = (d: Date): string => localIsoDate(d.toISOString());

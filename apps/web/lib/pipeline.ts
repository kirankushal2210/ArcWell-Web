// Sales pipeline (Phase 16): calls, follow-ups, conversion by source and the monthly goal.
// Pure functions only. "today" is always a local yyyy-mm-dd from isoLocal(new Date()).

import type { CallOutcome, Client, Lead, LeadStage, SalesCall } from "./data";
import { localIsoDate, longDate, type TodayTask } from "./domain";

export type { CallOutcome, SalesCall } from "./data";

/* ------------------------------------------------------------------ dates */

/** A local calendar date moved by whole days, as yyyy-mm-dd. */
export function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00`);
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** The local date part of a call time. */
export const callDate = (c: SalesCall): string => c.at.slice(0, 10);

/** "7:00 pm" from a call time. */
export function callTime(c: SalesCall): string {
  const [h = 0, m = 0] = c.at.slice(11, 16).split(":").map(Number);
  const hour = h % 12 === 0 ? 12 : h % 12;
  return `${hour}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
}

/** The date a lead came in: its first history entry. */
export const leadCreated = (l: Lead): string | null => l.history[0]?.date ?? null;

export const isOpen = (l: Lead) => l.stage !== "Converted" && l.stage !== "Lost";

/* ------------------------------------------------------------------ calls */

export const OUTCOMES: { key: CallOutcome; label: string; hint: string }[] = [
  { key: "converted", label: "Converted", hint: "They are joining as a client" },
  { key: "follow-up", label: "Follow up", hint: "Interested, needs another nudge" },
  { key: "not-a-fit", label: "Not a fit", hint: "Close the lead" },
  { key: "no-show", label: "No-show", hint: "Didn't join; try again tomorrow" },
];

/** A new call for a lead, its stage moved to Call booked unless it is already further along. */
export function bookCall(lead: Lead, call: SalesCall, today: string, moved = false): { lead: Lead; call: SalesCall } {
  const early: LeadStage[] = ["New", "Contacted"];
  return {
    call,
    lead: {
      ...lead,
      stage: early.includes(lead.stage) ? "Call booked" : lead.stage,
      due: callDate(call),
      history: [...lead.history, { date: today, text: `Call ${moved ? "moved to" : "booked for"} ${longDate(callDate(call))} at ${callTime(call)} with ${call.owner}` }],
    },
  };
}

/**
 * Record how a call went. Converted closes the lead as a client, not a fit closes it as lost,
 * follow up sets the next touch in two days, a no-show tries again tomorrow. Every outcome is
 * added to the lead's history with the note.
 */
export function applyCallOutcome(lead: Lead, call: SalesCall, outcome: CallOutcome, note: string, today: string): { lead: Lead; call: SalesCall } {
  const n = note.trim();
  const say = (s: string) => ({ date: today, text: n ? `${s}. ${n}` : s });
  const updatedCall: SalesCall = { ...call, outcome, note: n || undefined };
  switch (outcome) {
    case "converted":
      return { call: updatedCall, lead: { ...lead, stage: "Converted", lostReason: undefined, history: [...lead.history, say("Call: converted to a client")] } };
    case "not-a-fit":
      return { call: updatedCall, lead: { ...lead, stage: "Lost", lostReason: "Not a fit", history: [...lead.history, say("Call: not a fit")] } };
    case "follow-up":
      return {
        call: updatedCall,
        lead: { ...lead, stage: lead.stage === "Call booked" || lead.stage === "New" ? "Contacted" : lead.stage, due: addDays(today, 2), history: [...lead.history, say("Call: follow up")] },
      };
    case "no-show":
      return { call: updatedCall, lead: { ...lead, due: addDays(today, 1), history: [...lead.history, say("Call: no-show")] } };
  }
}

/** Calls on this date, earliest first. */
export const callsToday = (calls: SalesCall[], today: string): SalesCall[] =>
  calls.filter((c) => callDate(c) === today).sort((a, b) => a.at.localeCompare(b.at));

/** The local "now" as yyyy-mm-ddThh:mm, comparable with call times. */
export function nowStamp(d: Date = new Date()): string {
  return `${localIsoDate(d.toISOString())}T${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/** A lead's latest call that has happened but has no outcome yet, if any. */
export const callAwaitingOutcome = (calls: SalesCall[], leadId: string, now: string): SalesCall | undefined =>
  calls.filter((c) => c.leadId === leadId && !c.outcome && c.at <= now).sort((a, b) => b.at.localeCompare(a.at))[0];

/** A lead's next call still to come, if any. */
export const upcomingCall = (calls: SalesCall[], leadId: string, now: string): SalesCall | undefined =>
  calls.filter((c) => c.leadId === leadId && !c.outcome && c.at > now).sort((a, b) => a.at.localeCompare(b.at))[0];

/* -------------------------------------------------------------- follow-ups */

/** Open leads whose follow-up date has passed (due today is not overdue), oldest first. */
export const overdueFollowUps = (leads: Lead[], today: string): Lead[] =>
  leads.filter((l) => isOpen(l) && l.due < today).sort((a, b) => a.due.localeCompare(b.due));

export const isOverdue = (l: Lead, today: string) => isOpen(l) && l.due < today;

/** Short WhatsApp follow-ups. Copied to the clipboard until messaging is connected. */
export const FOLLOW_UP_TEMPLATES: { id: string; label: string; text: string }[] = [
  { id: "checkin", label: "Gentle check-in", text: "Hi {first_name}, just checking in. Did you get a chance to look at the coaching plan? Happy to answer any questions." },
  { id: "call", label: "Offer a call", text: "Hi {first_name}, would a quick 15-minute call this week help you decide? Tell me a time that suits you." },
  { id: "last", label: "Last nudge", text: "Hi {first_name}, I don't want to crowd your inbox. If now isn't the right time, no problem. Reply whenever you're ready to start." },
];

/** A template with the lead's first name filled in. */
export const fillTemplate = (text: string, lead: Lead): string => text.replaceAll("{first_name}", lead.name.trim().split(/\s+/)[0] || "there");

/* ------------------------------------------------------ conversion by source */

export type Period = "this-month" | "last-month" | "90-days";
export const PERIODS: { key: Period; label: string }[] = [
  { key: "this-month", label: "This month" },
  { key: "last-month", label: "Last month" },
  { key: "90-days", label: "Last 90 days" },
];

/** First and last date (inclusive) of a period. */
export function periodRange(period: Period, today: string): { from: string; to: string } {
  const month = today.slice(0, 7);
  if (period === "this-month") return { from: `${month}-01`, to: today };
  if (period === "last-month") {
    const firstThis = `${month}-01`;
    const lastPrev = addDays(firstThis, -1);
    return { from: `${lastPrev.slice(0, 7)}-01`, to: lastPrev };
  }
  return { from: addDays(today, -89), to: today };
}

/** Fewer leads than this and a percentage would mislead: show the counts, not the rate. */
export const MIN_SAMPLE = 5;

export type SourceRow = {
  source: string;
  leads: number;
  calls: number;
  converted: number;
  /** Converted out of leads, or null when there are too few leads to judge. */
  pct: number | null;
  /** Monthly fees of converted leads found among clients, or null when none can be traced. */
  revenueInr: number | null;
  /** Converted leads whose fee can't be traced to a client yet. */
  untraced: number;
};

/**
 * Leads that came in during the period, grouped by where they came from. Revenue counts only
 * real fees: a converted lead is matched to a client by name until the backend links them.
 */
export function sourceConversion(leads: Lead[], calls: SalesCall[], clients: Client[], period: Period, today: string): SourceRow[] {
  const { from, to } = periodRange(period, today);
  const inPeriod = leads.filter((l) => {
    const d = leadCreated(l);
    return d !== null && d >= from && d <= to;
  });
  const fee = new Map(clients.filter((c) => c.feeInr).map((c) => [c.name.trim().toLowerCase(), c.feeInr as number]));
  const groups = new Map<string, Lead[]>();
  for (const l of inPeriod) groups.set(l.source, [...(groups.get(l.source) ?? []), l]);

  return [...groups.entries()]
    .map(([source, ls]) => {
      const ids = new Set(ls.map((l) => l.id));
      const won = ls.filter((l) => l.stage === "Converted");
      const fees = won.map((l) => fee.get(l.name.trim().toLowerCase())).filter((f): f is number => f !== undefined);
      return {
        source,
        leads: ls.length,
        calls: calls.filter((c) => ids.has(c.leadId)).length,
        converted: won.length,
        pct: ls.length >= MIN_SAMPLE ? Math.round((won.length / ls.length) * 100) : null,
        revenueInr: won.length === 0 ? 0 : fees.length ? fees.reduce((a, b) => a + b, 0) : null,
        untraced: won.length - fees.length,
      };
    })
    .sort((a, b) => b.leads - a.leads || a.source.localeCompare(b.source));
}

/* ------------------------------------------------------------ goal and value */

/** Average monthly fee of clients with a fee on record, or null with none. */
export function averageFee(clients: Client[]): number | null {
  const fees = clients.map((c) => c.feeInr).filter((f): f is number => typeof f === "number" && f > 0);
  return fees.length ? Math.round(fees.reduce((a, b) => a + b, 0) / fees.length) : null;
}

/** Share of closed leads that converted, or null with fewer than five closed. */
export function conversionRate(leads: Lead[]): number | null {
  const won = leads.filter((l) => l.stage === "Converted").length;
  const closed = won + leads.filter((l) => l.stage === "Lost").length;
  return closed >= MIN_SAMPLE ? won / closed : null;
}

export type GoalProgress = { pct: number; gapInr: number; clientsNeeded: number | null };

/** Income against the goal: share reached, what is left, and roughly how many clients that is. */
export function goalProgress(incomeThisMonth: number, goalInr: number, avgFeeInr: number | null): GoalProgress | null {
  if (!(goalInr > 0)) return null;
  const gapInr = Math.max(0, goalInr - incomeThisMonth);
  return {
    pct: Math.round((incomeThisMonth / goalInr) * 100),
    gapInr,
    clientsNeeded: avgFeeInr && avgFeeInr > 0 ? Math.ceil(gapInr / avgFeeInr) : null,
  };
}

/** Open leads × average fee × the coach's own conversion rate. An estimate, never a promise. */
export function pipelineValue(openLeads: number, avgFeeInr: number | null, rate: number | null): number | null {
  if (avgFeeInr === null || rate === null) return null;
  return Math.round(openLeads * avgFeeInr * rate);
}

/** A goal typed by the coach, as whole rupees, or null if it isn't a sensible amount. */
export function parseGoal(raw: string): number | null {
  const n = Number(raw.replace(/[₹,\s]/g, ""));
  return Number.isFinite(n) && n >= 1000 && n <= 100000000 ? Math.round(n) : null;
}

/* ------------------------------------------------------------------ Today */

/** A Today task for a sales call. Shares the shape of every other task. */
export type SalesTask = TodayTask & { call?: true; leadId?: string };

/** Today's calls still without an outcome, each one click from the lead. */
export function callTasks(calls: SalesCall[], leads: Lead[], today: string): SalesTask[] {
  const byId = new Map(leads.map((l) => [l.id, l]));
  return callsToday(calls, today)
    .filter((c) => !c.outcome)
    .flatMap((c) => {
      const l = byId.get(c.leadId);
      if (!l || !isOpen(l)) return [];
      return [
        {
          id: `call-${c.id}`,
          kind: "lead" as const,
          call: true as const,
          leadId: l.id,
          name: l.name,
          title: `Call at ${callTime(c)}`,
          detail: [`with ${c.owner}`, l.goal, `from ${l.source}`].filter(Boolean).join(" · "),
          action: { label: "Open lead", href: `/coach/business?tab=leads&lead=${encodeURIComponent(l.id)}` },
        },
      ];
    });
}

/**
 * Today's list with calls placed just before lead follow-ups. A lead with a call today shows
 * once, as the call. Follow-up buttons open that lead.
 */
export function withSalesTasks(tasks: TodayTask[], calls: SalesTask[]): SalesTask[] {
  const calling = new Set(calls.map((t) => `ld-${t.leadId}`));
  const rest = tasks
    .filter((t) => !calling.has(t.id))
    .map((t) => (t.kind === "lead" && t.id.startsWith("ld-") ? { ...t, action: { ...t.action, href: `/coach/business?tab=leads&lead=${encodeURIComponent(t.id.slice(3))}` } } : t));
  const at = rest.findIndex((t) => t.kind === "lead");
  return at === -1 ? [...rest, ...calls] : [...rest.slice(0, at), ...calls, ...rest.slice(at)];
}

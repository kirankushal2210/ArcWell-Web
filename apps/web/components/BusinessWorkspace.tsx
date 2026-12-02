"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import type { CallOutcome, Client, CoachPage, FormerClient, Lead, LeadStage, Measurement, PhotoSet, SalesCall, Story } from "@/lib/data";
import {
  FOLLOW_UP_TEMPLATES,
  OUTCOMES,
  PERIODS,
  addDays,
  applyCallOutcome,
  averageFee,
  bookCall,
  callAwaitingOutcome,
  callDate,
  callTime,
  conversionRate,
  fillTemplate,
  goalProgress,
  isOverdue,
  nowStamp,
  parseGoal,
  pipelineValue,
  sourceConversion,
  upcomingCall,
  type Period,
} from "@/lib/pipeline";
import {
  APPLICATIONS_KEY,
  JOURNEY_STAGES,
  LEAD_STAGES,
  churnByMonth,
  churnByReason,
  daysUntil,
  inr,
  inrCompact,
  leadDue,
  longDate,
  applicationCalls,
  mergeApplications,
  parseApplications,
  pctChange,
  relativeDay,
  isoLocal,
} from "@/lib/domain";
import { Avatar, Button, Card, Empty, Field, PageTitle, Pills, SectionTitle, Stat, buttonClass, describe, inputClass } from "./ui";
import { Dialog, Tabs } from "./controls";
import { Bars } from "./charts";
import { Icon } from "./icons";
import { useAvailability, useOnline } from "./hooks";
import { SlotPicker } from "./SlotPicker";
import { WEEKDAY_SHORT, busyFor, callsByDate, clock12, weekDates, weekdayOf, type Availability } from "@/lib/booking";
import { StoryLibrary } from "./StoryLibrary";

export type BusinessTab = "overview" | "leads" | "money" | "stories" | "churn";
const TAB_LABELS: Record<BusinessTab, string> = { overview: "Overview", leads: "Leads", money: "Payments and income", stories: "Stories", churn: "Who left" };

const STAGE_STYLE: Record<LeadStage, { pill: string; dot: string }> = {
  New: { pill: "bg-surface text-muted", dot: "bg-faint" },
  Contacted: { pill: "bg-tintWarning text-warning", dot: "bg-warning" },
  "Call booked": { pill: "bg-tintInfo text-recovery", dot: "bg-recovery" },
  Trial: { pill: "bg-tintSuccess text-success", dot: "bg-success" },
  Converted: { pill: "bg-ink text-card", dot: "bg-ink" },
  Lost: { pill: "bg-tintBrand text-brandInk", dot: "bg-brand" },
};

const LOST_REASONS = ["Price", "Chose another coach", "Not ready", "No reply", "Wanted in-person only"];

export function BusinessWorkspace({
  clients,
  leads: initialLeads,
  calls: initialCalls,
  goalInr,
  callers,
  revenue,
  former,
  coachPage,
  stories,
  measurements,
  photoSets,
  coachName,
  initialTab = "overview",
  initialLead,
  availability: sampleHours,
}: {
  /** The coach's call hours, until the copy saved in this browser is read. */
  availability: Availability;
  clients: Client[];
  leads: Lead[];
  calls: SalesCall[];
  goalInr: number;
  /** Who can take a sales call: the owner first, then assistants. */
  callers: string[];
  initialLead?: string;
  revenue: { month: string; inr: number }[];
  former: FormerClient[];
  coachPage: CoachPage;
  stories: Story[];
  measurements: Record<string, Measurement[]>;
  photoSets: Record<string, PhotoSet[]>;
  coachName: string;
  initialTab?: BusinessTab;
}) {
  const [tab, setTab] = useState<BusinessTab>(initialTab);
  const [leads, setLeads] = useState(initialLeads);
  const [calls, setCalls] = useState(initialCalls);
  const [hours] = useAvailability(sampleHours);
  const [goal, setGoal] = useState(goalInr);
  // Payments recorded this session; they count toward this month's income and the goal.
  const [pay, setPay] = useState<Record<string, PayState>>({});
  const collected = clients.filter((c) => pay[c.id] === "paid").reduce((n, c) => n + (c.feeInr ?? 0), 0);

  // Applications from the coach page wait in this browser until the backend stores them;
  // they join the board as New leads, including ones sent from another tab while this is open.
  useEffect(() => {
    const pick = (raw: string | null) => {
      const apps = parseApplications(raw);
      setLeads((l) => mergeApplications(l, apps, coachPage));
      const booked = applicationCalls(apps, callers[0] ?? coachName);
      setCalls((cs) => [...cs, ...booked.filter((b) => !cs.some((c) => c.id === b.id))]);
    };
    try {
      pick(window.localStorage.getItem(APPLICATIONS_KEY));
    } catch {
      // Without storage there are no waiting applications.
    }
    const onStorage = (e: StorageEvent) => e.key === APPLICATIONS_KEY && pick(e.newValue);
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [coachPage]);
  const open = leads.filter((l) => l.stage !== "Converted" && l.stage !== "Lost");
  const due = leads.filter((l) => leadDue(l));

  return (
    <div>
      <PageTitle title="Business" sub="Leads, payments, client stories and who left" />
      <Tabs<BusinessTab> label="Business sections" value={tab} onChange={setTab} options={(Object.keys(TAB_LABELS) as BusinessTab[]).map((k) => ({ key: k, label: TAB_LABELS[k], count: k === "leads" ? due.length || undefined : undefined }))} />

      {tab === "overview" ? (
        <>
          <SalesOverview clients={clients} leads={leads} calls={calls} revenue={revenue} collected={collected} goal={goal} setGoal={setGoal} />
          <Overview clients={clients} revenue={revenue} openLeads={open.length} dueLeads={due.length} former={former} />
        </>
      ) : null}
      {tab === "leads" ? <LeadsBoard leads={leads} setLeads={setLeads} calls={calls} setCalls={setCalls} callers={callers} initialLead={initialLead} availability={hours} /> : null}
      {tab === "money" ? <Money clients={clients} pay={pay} setPay={setPay} /> : null}
      {tab === "stories" ? <StoryLibrary stories={stories} clients={clients} measurements={measurements} photoSets={photoSets} coachName={coachName} coachHandle={coachPage.handle} /> : null}
      {tab === "churn" ? <Churn former={former} clients={clients} /> : null}
    </div>
  );
}

/* ------------------------------------------------------------- overview */

function Overview({ clients, revenue, openLeads, dueLeads, former }: { clients: Client[]; revenue: { month: string; inr: number }[]; openLeads: number; dueLeads: number; former: FormerClient[] }) {
  const paying = clients.filter((c) => c.feeInr);
  const fees = paying.reduce((n, c) => n + (c.feeInr ?? 0), 0);
  const in30 = clients.filter((c) => (daysUntil(c.nextRenewal) ?? 99) <= 30).length;
  const unpaid = clients.filter((c) => !c.feeInr).length;
  const now = revenue[revenue.length - 1];
  const prev = revenue[revenue.length - 2];
  const change = pctChange(prev?.inr, now?.inr);

  return (
    <>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_300px]">
        <Card className="p-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-sm text-muted">Revenue recorded in {now?.month}</p>
              <p className="tnum mt-1 font-mono text-4xl font-medium tracking-[-0.03em]">{now ? inr(now.inr) : "—"}</p>
            </div>
            {change !== null ? (
              <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-sm font-medium ${change >= 0 ? "bg-tintSuccess text-success" : "bg-tintBrand text-brandInk"}`}>
                <Icon name={change >= 0 ? "arrowUp" : "arrowDown"} size={13} />
                {Math.abs(change)}% vs {prev?.month}
              </span>
            ) : null}
          </div>
          <div className="mt-5">
            <Bars values={revenue.map((r) => r.inr)} labels={revenue.map((r) => r.month)} format={inrCompact} height={220} label="Revenue by month" />
          </div>
        </Card>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 xl:grid-cols-1">
          <Stat label="Monthly fees on record" value={inr(fees)} sub={`${paying.length} paying clients`} />
          <Stat label="Renewals in 30 days" value={String(in30)} sub="clients whose fee falls due" />
          <Stat label="Fees not recorded" value={String(unpaid)} sub="not counted in income yet" />
        </div>
      </div>
      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Stat label="Open leads" value={String(openLeads)} sub={dueLeads ? `${dueLeads} follow-ups due today` : "no follow-ups due"} />
        <Stat label="Active clients" value={String(clients.filter((c) => c.status === "active").length)} sub={`of ${clients.length} on your books`} />
        <Stat label="Left in total" value={String(former.length)} sub="reasons under Who left" />
      </div>
    </>
  );
}

/* ------------------------------------------------------- sales overview */

/** Goal, pipeline value and where clients come from (Phase 16). Calm: nothing here is red. */
function SalesOverview({
  clients,
  leads,
  calls,
  revenue,
  collected,
  goal,
  setGoal,
}: {
  clients: Client[];
  leads: Lead[];
  calls: SalesCall[];
  revenue: { month: string; inr: number }[];
  collected: number;
  goal: number;
  setGoal: (n: number) => void;
}) {
  const [period, setPeriod] = useState<Period>("90-days");
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(String(goal));
  const [error, setError] = useState<string | undefined>();
  const today = isoLocal(new Date());

  const now = revenue[revenue.length - 1];
  const income = (now?.inr ?? 0) + collected;
  const avgFee = averageFee(clients);
  const progress = goalProgress(income, goal, avgFee);
  const openLeads = leads.filter((l) => l.stage !== "Converted" && l.stage !== "Lost").length;
  const rate = conversionRate(leads);
  const value = pipelineValue(openLeads, avgFee, rate);
  const rows = sourceConversion(leads, calls, clients, period, today);
  const totals = rows.reduce((t, r) => ({ leads: t.leads + r.leads, calls: t.calls + r.calls, converted: t.converted + r.converted }), { leads: 0, calls: 0, converted: 0 });
  const untraced = rows.reduce((n, r) => n + r.untraced, 0);
  const small = rows.some((r) => r.pct === null);

  const save = () => {
    const n = parseGoal(draft);
    if (n === null) return setError("Enter an amount between ₹1,000 and ₹10,00,00,000.");
    setGoal(n);
    setError(undefined);
    setEditing(false);
  };

  return (
    <div className="mb-6 space-y-4">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-md font-semibold">This month&apos;s goal</p>
              <p className="text-sm text-muted">Income recorded in {now?.month ?? "this month"}{collected ? `, including ${inr(collected)} marked paid today` : ""}</p>
            </div>
            {!editing ? (
              <Button variant="quiet" onClick={() => { setDraft(String(goal)); setEditing(true); }}>
                Change goal
              </Button>
            ) : null}
          </div>
          {editing ? (
            <form className="mt-3 flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); save(); }}>
              <Field id="goal-inr" label="Monthly income goal (₹)" error={error} className="min-w-[180px] flex-1">
                <input {...describe("goal-inr", error)} inputMode="numeric" value={draft} onChange={(e) => setDraft(e.target.value)} className={`${inputClass} h-10`} />
              </Field>
              <Button variant="secondary" type="submit">Save goal</Button>
              <Button variant="quiet" onClick={() => { setEditing(false); setError(undefined); }}>Cancel</Button>
            </form>
          ) : null}
          <p className="tnum mt-3 font-mono text-3xl font-medium tracking-[-0.03em]">
            {inr(income)} <span className="text-lg text-muted">of {inr(goal)}</span>
          </p>
          {progress ? (
            <>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-raised" role="progressbar" aria-label="Progress toward this month's goal" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, progress.pct)}>
                <div className="h-full rounded-full bg-ink" style={{ width: `${Math.min(100, progress.pct)}%` }} />
              </div>
              <p className="mt-2 text-base">
                {progress.gapInr === 0 ? (
                  <>Goal reached: {progress.pct}% of it.</>
                ) : (
                  <>
                    <span className="tnum font-mono">{progress.pct}%</span> there · <span className="tnum font-mono">{inr(progress.gapInr)}</span> to go
                    {progress.clientsNeeded !== null && avgFee !== null ? (
                      <span className="text-muted">
                        {" "}
                        · about {progress.clientsNeeded} more {progress.clientsNeeded === 1 ? "client" : "clients"} at your average fee of {inr(avgFee)}
                      </span>
                    ) : (
                      <span className="text-muted"> · add client fees to see how many clients that is</span>
                    )}
                  </>
                )}
              </p>
            </>
          ) : null}
        </Card>

        <Card>
          <p className="text-md font-semibold">Pipeline value (estimate)</p>
          <p className="text-sm text-muted">What your open leads might bring in each month</p>
          <p className="tnum mt-3 font-mono text-3xl font-medium tracking-[-0.03em]">{value !== null ? `about ${inr(value)}` : "—"}</p>
          <p className="mt-2 text-base text-muted">
            {value !== null && avgFee !== null && rate !== null
              ? `${openLeads} open ${openLeads === 1 ? "lead" : "leads"} × ${inr(avgFee)} average fee × ${Math.round(rate * 100)}% of your closed leads that converted. An estimate, not a promise.`
              : avgFee === null
                ? "Record client fees to estimate this."
                : "Needs at least 5 closed leads (converted or lost) to know how often you convert."}
          </p>
        </Card>
      </div>

      <section aria-labelledby="sources-title">
        <SectionTitle>
          <span id="sources-title">Where clients come from</span>
        </SectionTitle>
        <div className="mb-3">
          <Pills<Period> label="Period" value={period} onChange={setPeriod} options={PERIODS} />
        </div>
        {leads.length === 0 ? (
          <Empty title="No leads yet" body="Share your coach page. Applications arrive here with where they came from." action={<Link href="/coach/settings?tab=page" className={buttonClass("secondary")}>Set up your coach page</Link>} />
        ) : rows.length === 0 ? (
          <Empty title="No leads in this period" body="Pick a longer period to see where clients came from." />
        ) : (
          <Card className="overflow-x-auto p-0">
            <table className="w-full min-w-[560px] text-base">
              <caption className="sr-only">Leads, calls and conversions by source</caption>
              <thead className="border-b border-line bg-surface text-left text-sm text-muted">
                <tr>
                  <th scope="col" className="px-4 py-2.5 font-medium">Source</th>
                  <th scope="col" className="px-4 py-2.5 text-right font-medium">Leads</th>
                  <th scope="col" className="px-4 py-2.5 text-right font-medium">Calls</th>
                  <th scope="col" className="px-4 py-2.5 text-right font-medium">Converted</th>
                  <th scope="col" className="px-4 py-2.5 text-right font-medium">Conversion</th>
                  <th scope="col" className="px-4 py-2.5 text-right font-medium">Monthly fees won</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((r) => (
                  <tr key={r.source}>
                    <th scope="row" className="px-4 py-2.5 text-left font-medium">{r.source}</th>
                    <td className="tnum px-4 py-2.5 text-right font-mono">{r.leads}</td>
                    <td className="tnum px-4 py-2.5 text-right font-mono">{r.calls}</td>
                    <td className="tnum px-4 py-2.5 text-right font-mono">{r.converted}</td>
                    <td className="tnum px-4 py-2.5 text-right font-mono">
                      {r.pct !== null ? `${r.pct}%` : <span title="Fewer than 5 leads: too few to judge">—<span className="sr-only"> (too few to judge)</span></span>}
                    </td>
                    <td className="tnum px-4 py-2.5 text-right font-mono">{r.revenueInr !== null ? inr(r.revenueInr) : <span title="No fee on record for these clients">—<span className="sr-only"> (no fee on record)</span></span>}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="border-t border-line bg-surface">
                <tr>
                  <th scope="row" className="px-4 py-2.5 text-left text-sm font-medium text-muted">All sources</th>
                  <td className="tnum px-4 py-2.5 text-right font-mono font-medium">{totals.leads}</td>
                  <td className="tnum px-4 py-2.5 text-right font-mono font-medium">{totals.calls}</td>
                  <td className="tnum px-4 py-2.5 text-right font-mono font-medium">{totals.converted}</td>
                  <td className="tnum px-4 py-2.5 text-right font-mono font-medium">{totals.leads >= 5 ? `${Math.round((totals.converted / totals.leads) * 100)}%` : "—"}</td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </Card>
        )}
        {rows.length ? (
          <p className="mt-2 text-sm text-muted">
            Counted by the date each lead came in.{small ? " “—” under Conversion: fewer than 5 leads, too few to judge." : ""}
            {untraced ? ` ${untraced} converted ${untraced === 1 ? "lead has" : "leads have"} no fee on record yet, so ${untraced === 1 ? "it isn't" : "they aren't"} counted in fees won.` : ""}
          </p>
        ) : null}
      </section>
    </div>
  );
}

/* ---------------------------------------------------------------- leads */

function LeadsBoard({
  leads,
  setLeads,
  calls,
  setCalls,
  callers,
  initialLead,
  availability,
}: {
  leads: Lead[];
  setLeads: (fn: (l: Lead[]) => Lead[]) => void;
  calls: SalesCall[];
  setCalls: (fn: (c: SalesCall[]) => SalesCall[]) => void;
  callers: string[];
  initialLead?: string;
  availability: Availability;
}) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [view, setView] = useState<"board" | "calls">("board");
  const today = isoLocal(new Date());
  const lead = leads.find((l) => l.id === openId);
  const detailRef = useRef<HTMLElement>(null);

  // A lead named in the address (from a call on Today) opens once the page is in the browser.
  useEffect(() => {
    if (initialLead) setOpenId(initialLead);
  }, [initialLead]);

  // On narrower screens the details sit below the board: bring them into view when a lead opens.
  useEffect(() => {
    const el = detailRef.current;
    if (!openId || !el) return;
    const r = el.getBoundingClientRect();
    if (r.top > window.innerHeight - 80 || r.bottom < 0) el.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [openId]);

  const update = (id: string, patch: Partial<Lead>, note?: string) =>
    setLeads((ls) => ls.map((l) => (l.id === id ? { ...l, ...patch, history: note ? [...l.history, { date: today, text: note }] : l.history } : l)));

  const commit = (next: { lead: Lead; call: SalesCall }) => {
    setLeads((ls) => ls.map((l) => (l.id === next.lead.id ? next.lead : l)));
    setCalls((cs) => (cs.some((c) => c.id === next.call.id) ? cs.map((c) => (c.id === next.call.id ? next.call : c)) : [...cs, next.call]));
  };

  if (leads.length === 0) {
    return (
      <Empty
        title="No leads yet"
        body="When someone applies through your coach page, they appear here as a new lead with every answer kept."
        action={<Link href="/coach/settings?tab=page" className={buttonClass("secondary")}>Set up your coach page</Link>}
      />
    );
  }

  const now = nowStamp();

  return (
    <>
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <Pills<"board" | "calls">
        value={view}
        onChange={setView}
        label="Leads view"
        options={[
          { key: "board", label: "Board" },
          { key: "calls", label: "Calls calendar", count: calls.filter((c) => !c.outcome && c.at > now).length },
        ]}
      />
      <Link href="/coach/settings?tab=calendar" className="text-sm font-medium text-muted hover:text-brandInk">
        Your call hours
      </Link>
    </div>
    <div className="grid grid-cols-1 gap-5 2xl:grid-cols-[minmax(0,1fr)_340px]">
      {view === "calls" ? (
        <CallsCalendar calls={calls} leads={leads} today={today} now={now} openId={openId} onOpen={setOpenId} availability={availability} />
      ) : (
      <div className="pb-2 lg:overflow-x-auto">
        <div className="grid grid-cols-1 gap-3 lg:min-w-[1120px] lg:grid-cols-6">
          {LEAD_STAGES.map((stage) => {
            const items = leads.filter((l) => l.stage === stage);
            return (
              <section key={stage} aria-labelledby={`lead-${stage.replace(/\s+/g, "-")}`} className="flex min-w-0 flex-col rounded-xl border border-line bg-surface">
                <header className="flex items-center justify-between border-b border-line px-3 py-2.5">
                  <h2 id={`lead-${stage.replace(/\s+/g, "-")}`} className="flex items-center gap-2 text-base font-semibold">
                    <span className={`h-2 w-2 rounded-full ${STAGE_STYLE[stage].dot}`} aria-hidden />
                    {stage}
                  </h2>
                  <span className="tnum font-mono text-sm text-muted">{items.length}</span>
                </header>
                <ul className="space-y-2 p-2 lg:min-h-[200px]">
                  {items.length === 0 ? <li className="px-2 py-4 text-center text-xs text-muted">None</li> : null}
                  {items.map((l) => {
                    const isDue = leadDue(l);
                    const late = isOverdue(l, today);
                    const next = upcomingCall(calls, l.id, now);
                    const awaiting = callAwaitingOutcome(calls, l.id, now);
                    return (
                      <li key={l.id}>
                        <button
                          type="button"
                          onClick={() => setOpenId(l.id)}
                          aria-current={openId === l.id ? "true" : undefined}
                          className={`block w-full rounded-lg border bg-card p-3 text-left shadow-sm transition-[border-color,transform] duration-[120ms] ease-quiet hover:border-strong active:scale-[0.99] ${
                            openId === l.id ? "border-brand" : isDue ? "border-brand" : "border-line"
                          }`}
                        >
                          <span className="flex items-center gap-2">
                            <Avatar name={l.name} size={26} />
                            <span className="min-w-0 truncate text-base font-medium">{l.name}</span>
                          </span>
                          <span className="mt-1.5 block truncate text-xs text-muted">{l.goal}</span>
                          {late ? (
                            <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-tintBrand px-2 py-0.5 text-xs font-semibold text-brandInk">
                              <Icon name="clock" size={11} /> Follow-up overdue
                            </span>
                          ) : null}
                          {awaiting ? (
                            <span className="mt-2 block text-xs font-medium text-recovery">Call done: add the outcome</span>
                          ) : next ? (
                            <span className="tnum mt-2 block font-mono text-xs text-recovery">
                              Call {relativeDay(callDate(next)).toLowerCase()} · {callTime(next)}
                            </span>
                          ) : null}
                          <span className="mt-2 flex items-center justify-between gap-2 text-xs">
                            <span className="text-muted">{l.source}</span>
                            {l.stage === "Lost" ? (
                              <span className="text-brandInk">{l.lostReason}</span>
                            ) : l.stage === "Converted" ? (
                              <span className="text-success">Client</span>
                            ) : (
                              <span className={`tnum font-mono ${isDue ? "font-medium text-brandInk" : "text-muted"}`}>{relativeDay(l.due)}</span>
                            )}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>
      </div>

      )}

      <aside ref={detailRef} className="scroll-mt-20">
        {lead ? (
          <LeadDetail
            key={lead.id}
            lead={lead}
            calls={calls.filter((c) => c.leadId === lead.id)}
            allCalls={calls}
            availability={availability}
            callers={callers}
            onUpdate={update}
            onCommit={commit}
            onClose={() => setOpenId(null)}
          />
        ) : (
          <Empty title="Pick a lead" body="Open a card to book a call, record how it went, copy a follow-up or move it along." />
        )}
      </aside>
    </div>
    </>
  );
}

function LeadDetail({
  lead,
  calls,
  allCalls,
  availability,
  callers,
  onUpdate,
  onCommit,
  onClose,
}: {
  lead: Lead;
  calls: SalesCall[];
  /** Everyone's calls, so the booking picker can show who is free. */
  allCalls: SalesCall[];
  availability: Availability;
  callers: string[];
  onUpdate: (id: string, patch: Partial<Lead>, note?: string) => void;
  onCommit: (next: { lead: Lead; call: SalesCall }) => void;
  onClose: () => void;
}) {
  const [note, setNote] = useState("");
  const [lostReason, setLostReason] = useState(LOST_REASONS[0] as string);
  const [booking, setBooking] = useState(false);
  const today = isoLocal(new Date());
  const now = nowStamp();
  const idx = LEAD_STAGES.indexOf(lead.stage);
  const next = LEAD_STAGES[idx + 1];
  const closed = lead.stage === "Converted" || lead.stage === "Lost";
  const followUp = addDays(today, 2);
  const awaiting = closed ? undefined : callAwaitingOutcome(calls, lead.id, now);
  const upcoming = closed ? undefined : upcomingCall(calls, lead.id, now);

  return (
    <Card className="2xl:sticky 2xl:top-20">
      <div className="flex items-start gap-3">
        <Avatar name={lead.name} size={40} />
        <div className="min-w-0 flex-1">
          <p className="text-lg font-semibold">{lead.name}</p>
          <p className="text-sm text-muted">
            {lead.goal} · {lead.source}
          </p>
        </div>
        <button type="button" onClick={onClose} aria-label="Close lead" className="grid h-10 w-10 place-items-center rounded-lg text-muted hover:bg-surface hover:text-ink">
          <Icon name="close" size={15} />
        </button>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className={`rounded-full px-2.5 py-0.5 text-sm font-medium ${STAGE_STYLE[lead.stage].pill}`}>{lead.stage}</span>
        {!closed ? (
          <span className={`tnum font-mono text-sm ${leadDue(lead) ? "font-medium text-brandInk" : "text-muted"}`}>
            {isOverdue(lead, today) ? "Overdue: " : ""}Follow up {relativeDay(lead.due).toLowerCase()}
          </span>
        ) : null}
      </div>

      {awaiting ? (
        <CallOutcomeForm call={awaiting} onSave={(outcome, text) => onCommit(applyCallOutcome(lead, awaiting, outcome, text, today))} />
      ) : !closed ? (
        <div className="mt-4 space-y-2">
          {upcoming ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-tintInfo px-3 py-2.5">
              <p className="text-base">
                <span className="font-medium">Call {relativeDay(callDate(upcoming)).toLowerCase()} at {callTime(upcoming)}</span>
                <span className="block text-sm text-muted">with {upcoming.owner}</span>
              </p>
              <Button variant="secondary" onClick={() => setBooking(true)}>
                Change
              </Button>
            </div>
          ) : null}
          {next && next !== "Lost" ? (
            <Button className="w-full" onClick={() => onUpdate(lead.id, { stage: next, due: followUp }, next === "Converted" ? "Converted to a client" : `Moved to ${next}`)}>
              {next === "Converted" ? "Convert to client" : `Move to ${next}`}
            </Button>
          ) : null}
          {!upcoming ? (
            <Button variant="secondary" className="w-full" onClick={() => setBooking(true)}>
              <Icon name="calendar" size={14} /> Book a call
            </Button>
          ) : null}
          <div className="flex gap-2">
            <label htmlFor="lost-reason" className="sr-only">
              Reason lost
            </label>
            <select id="lost-reason" value={lostReason} onChange={(e) => setLostReason(e.target.value)} className={`${inputClass} h-10`}>
              {LOST_REASONS.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
            <Button variant="secondary" onClick={() => onUpdate(lead.id, { stage: "Lost", lostReason }, `Lost: ${lostReason}`)}>
              Mark lost
            </Button>
          </div>
        </div>
      ) : lead.stage === "Converted" ? (
        <p className="mt-4 rounded-lg bg-surface px-3 py-2.5 text-base">Now a client. This history stays with them.</p>
      ) : (
        <Button variant="secondary" className="mt-4 w-full" onClick={() => onUpdate(lead.id, { stage: "New", lostReason: undefined, due: followUp }, "Reopened")}>
          Reopen lead
        </Button>
      )}

      {!closed ? <FollowUpCopy lead={lead} /> : null}

      <SectionTitle>History</SectionTitle>
      <ol className="space-y-3">
        {lead.history.map((h, i) => (
          <li key={i} className="flex gap-3 text-base">
            <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-strong" aria-hidden />
            <span className="min-w-0 flex-1">
              {h.text}
              <span className="tnum block font-mono text-xs text-muted">{longDate(h.date)}</span>
            </span>
          </li>
        ))}
      </ol>
      <form
        className="mt-4 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (note.trim()) onUpdate(lead.id, {}, note.trim());
          setNote("");
        }}
      >
        <label htmlFor="lead-note" className="sr-only">
          Log a touch
        </label>
        <input id="lead-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Called, sent pricing…" className={`${inputClass} h-10`} />
        <Button variant="secondary" type="submit" disabled={!note.trim()}>
          Log
        </Button>
      </form>

      {booking ? (
        <BookCallDialog
          lead={lead}
          existing={upcoming}
          callers={callers}
          calls={allCalls}
          availability={availability}
          onClose={() => setBooking(false)}
          onBook={(call) => {
            onCommit(bookCall(lead, call, today, !!upcoming));
            setBooking(false);
          }}
        />
      ) : null}
    </Card>
  );
}

/** "How did the call go?": four big choices and a note. The outcome moves the lead. */
function CallOutcomeForm({ call, onSave }: { call: SalesCall; onSave: (outcome: CallOutcome, note: string) => void }) {
  const [outcome, setOutcome] = useState<CallOutcome | null>(null);
  const [text, setText] = useState("");
  return (
    <form
      className="mt-4 rounded-lg border border-line p-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (outcome) onSave(outcome, text);
      }}
    >
      <fieldset>
        <legend className="text-md font-semibold">How did the call go?</legend>
        <p className="text-sm text-muted">
          {relativeDay(callDate(call))} at {callTime(call)} with {call.owner}
        </p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          {OUTCOMES.map((o) => {
            const on = outcome === o.key;
            return (
              <label
                key={o.key}
                className={`flex min-h-16 cursor-pointer flex-col justify-center rounded-lg border px-3 py-2 transition-colors duration-[120ms] ease-quiet has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ink ${
                  on ? "border-ink bg-ink text-card" : "border-line bg-card hover:border-strong"
                }`}
              >
                <input type="radio" name={`outcome-${call.id}`} value={o.key} checked={on} onChange={() => setOutcome(o.key)} className="sr-only" />
                <span className="text-base font-semibold">{o.label}</span>
                <span className={`text-xs ${on ? "text-card opacity-80" : "text-muted"}`}>{o.hint}</span>
              </label>
            );
          })}
        </div>
      </fieldset>
      <label htmlFor={`outcome-note-${call.id}`} className="mb-1.5 mt-3 flex items-baseline gap-1.5 text-sm font-medium">
        Note <span className="font-normal text-faint">optional</span>
      </label>
      <textarea id={`outcome-note-${call.id}`} rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder="Budget, start date, what they asked…" className={`${inputClass} py-2`} />
      <Button type="submit" className="mt-3 w-full" disabled={!outcome}>
        Save outcome
      </Button>
    </form>
  );
}

/** Book or move a call: date, time and who takes it. */
function BookCallDialog({
  lead,
  existing,
  callers,
  calls,
  availability,
  onClose,
  onBook,
}: {
  lead: Lead;
  existing?: SalesCall;
  callers: string[];
  calls: SalesCall[];
  availability: Availability;
  onClose: () => void;
  onBook: (call: SalesCall) => void;
}) {
  const today = isoLocal(new Date());
  const now = nowStamp();
  const [mode, setMode] = useState<"hours" | "other">("hours");
  const [slot, setSlot] = useState<string | null>(null);
  const [date, setDate] = useState(existing ? callDate(existing) : addDays(today, 1));
  const [time, setTime] = useState(existing ? existing.at.slice(11, 16) : "19:00");
  const [owner, setOwner] = useState(existing?.owner ?? callers[0] ?? "");
  const [error, setError] = useState<string | undefined>();
  const sales = availability.types.find((t) => t.key === "sales");
  // The call being moved doesn't block its own time.
  const busy = useMemo(() => busyFor(calls.filter((c) => c.id !== existing?.id), owner, availability), [calls, existing?.id, owner, availability]);

  return (
    <Dialog title={existing ? `Change the call with ${lead.name}` : `Book a call with ${lead.name}`} onClose={onClose} wide>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          const at = mode === "hours" ? slot : `${date}T${time}`;
          if (!at || (mode === "other" && (!date || !time))) return setError(mode === "hours" ? "Pick a time." : "Pick a date and a time.");
          if (at <= now) return setError("Pick a time that hasn't passed yet.");
          onBook({ id: existing?.id ?? `k-${lead.id}-${Date.now()}`, leadId: lead.id, at, owner });
        }}
      >
        {callers.length > 1 ? (
          <Field id="call-owner" label="Who takes the call">
            <select id="call-owner" value={owner} onChange={(e) => { setOwner(e.target.value); setSlot(null); }} className={`${inputClass} h-10`}>
              {callers.map((c, i) => (
                <option key={c} value={c}>
                  {c}
                  {i === 0 ? " (you)" : ""}
                </option>
              ))}
            </select>
          </Field>
        ) : null}
        <Pills<"hours" | "other">
          value={mode}
          onChange={(m) => { setMode(m); setError(undefined); }}
          label="How to pick the time"
          options={[
            { key: "hours", label: "In your call hours" },
            { key: "other", label: "Another time" },
          ]}
        />
        {mode === "hours" ? (
          <>
            <p className="text-sm text-muted">
              {sales ? `${sales.name}, ${sales.minutes} minutes.` : ""} Crossed-out times are already booked or too soon.
            </p>
            <SlotPicker
              availability={availability}
              minutes={sales?.minutes ?? 30}
              busy={busy}
              today={today}
              now={now}
              value={slot}
              onChange={(s) => { setSlot(s); setError(undefined); }}
              label="Call time"
            />
            {error ? <p className="text-sm text-danger" role="alert">{error}</p> : null}
          </>
        ) : (
        <div className="grid grid-cols-2 gap-3">
          <Field id="call-date" label="Date" error={error}>
            <input {...describe("call-date", error)} type="date" min={today} value={date} onChange={(e) => setDate(e.target.value)} className={`${inputClass} h-10`} />
          </Field>
          <Field id="call-time" label="Time">
            <input id="call-time" type="time" value={time} onChange={(e) => setTime(e.target.value)} className={`${inputClass} h-10`} />
          </Field>
        </div>
        )}
        {callers.length > 1 ? null : <p className="text-base text-muted">You take this call.</p>}
        <p className="text-sm text-muted">The call shows on Today and in the calls calendar. Reminders and Google Calendar sync start once the backend is connected.</p>
        <div className="flex justify-end gap-2">
          <Button variant="quiet" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit">{existing ? "Save call" : "Book call"}</Button>
        </div>
      </form>
    </Dialog>
  );
}

/** Pick a short WhatsApp follow-up and copy it. If copying is blocked, the text is shown to copy by hand. */
function FollowUpCopy({ lead }: { lead: Lead }) {
  const [templateId, setTemplateId] = useState(FOLLOW_UP_TEMPLATES[0]?.id ?? "");
  const [status, setStatus] = useState<"idle" | "copied" | "blocked">("idle");
  const template = FOLLOW_UP_TEMPLATES.find((t) => t.id === templateId) ?? FOLLOW_UP_TEMPLATES[0];
  const text = template ? fillTemplate(template.text, lead) : "";

  const copy = async () => {
    try {
      if (!navigator.clipboard) throw new Error("no clipboard");
      await navigator.clipboard.writeText(text);
      setStatus("copied");
    } catch {
      setStatus("blocked");
    }
  };

  return (
    <div className="mt-5">
      <label htmlFor={`template-${lead.id}`} className="mb-1.5 block text-sm font-medium">
        Follow-up message
      </label>
      <div className="flex gap-2">
        <select
          id={`template-${lead.id}`}
          value={templateId}
          onChange={(e) => {
            setTemplateId(e.target.value);
            setStatus("idle");
          }}
          className={`${inputClass} h-10`}
        >
          {FOLLOW_UP_TEMPLATES.map((t) => (
            <option key={t.id} value={t.id}>
              {t.label}
            </option>
          ))}
        </select>
        <Button variant="secondary" onClick={copy}>
          Copy follow-up message
        </Button>
      </div>
      {status === "blocked" ? (
        <>
          <label htmlFor={`template-text-${lead.id}`} className="mt-2 block text-sm text-muted">
            Copying is blocked in this browser. Select the text and copy it yourself.
          </label>
          <textarea id={`template-text-${lead.id}`} readOnly rows={3} value={text} onFocus={(e) => e.currentTarget.select()} className={`${inputClass} mt-1 py-2`} />
        </>
      ) : (
        <p className="mt-2 rounded-lg bg-surface px-3 py-2 text-sm text-muted">{text}</p>
      )}
      <p className="mt-1 text-sm text-success" role="status">
        {status === "copied" ? "Copied. Paste it in WhatsApp." : ""}
      </p>
    </div>
  );
}

/* ---------------------------------------------------------------- money */

type PayState = "idle" | "requested" | "paid" | "failed";

function Money({ clients, pay, setPay }: { clients: Client[]; pay: Record<string, PayState>; setPay: (fn: (p: Record<string, PayState>) => Record<string, PayState>) => void }) {
  const online = useOnline();
  const renewals = useMemo(
    () =>
      clients
        .filter((c) => {
          const d = daysUntil(c.nextRenewal);
          return d !== null && d <= 30;
        })
        .sort((a, b) => (a.nextRenewal ?? "").localeCompare(b.nextRenewal ?? "")),
    [clients],
  );
  const paying = clients.filter((c) => c.feeInr).sort((a, b) => (b.feeInr ?? 0) - (a.feeInr ?? 0));
  const total = paying.reduce((n, c) => n + (c.feeInr ?? 0), 0);
  const requested = Object.values(pay).filter((s) => s === "requested").length;
  const collected = renewals.filter((c) => pay[c.id] === "paid").reduce((n, c) => n + (c.feeInr ?? 0), 0);

  const request = (c: Client) => setPay((p) => ({ ...p, [c.id]: online ? "requested" : "failed" }));

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
      <section>
        <SectionTitle right={<span className="tnum font-mono">{requested} requested · {inr(collected)} collected</span>}>Renewals in the next 30 days</SectionTitle>
        {renewals.length === 0 ? (
          <Empty title="No renewals due" body="Clients with a renewal in the next 30 days appear here." />
        ) : (
          <Card className="divide-y divide-line p-0">
            {renewals.map((c) => {
              const state = pay[c.id] ?? "idle";
              return (
                <div key={c.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                  <Avatar name={c.name} size={32} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-base font-medium">{c.name}</p>
                    <p className="tnum text-xs text-muted">
                      {c.feeInr ? inr(c.feeInr) : "fee not set"} · renews {relativeDay(c.nextRenewal).toLowerCase()}
                    </p>
                  </div>
                  {state === "idle" ? (
                    <Button variant="secondary" onClick={() => request(c)} disabled={!c.feeInr}>
                      Request payment
                    </Button>
                  ) : state === "requested" ? (
                    <span className="flex items-center gap-2">
                      <span className="text-sm text-muted">UPI request sent</span>
                      <Button variant="secondary" onClick={() => setPay((p) => ({ ...p, [c.id]: "paid" }))}>
                        Mark paid
                      </Button>
                    </span>
                  ) : state === "paid" ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-tintSuccess px-2.5 py-1 text-sm font-medium text-success">
                      <Icon name="check" size={13} /> Paid
                    </span>
                  ) : (
                    <span className="flex items-center gap-2 text-sm text-danger">
                      Couldn&apos;t send. Check your connection.
                      <Button variant="secondary" onClick={() => request(c)}>
                        Retry
                      </Button>
                    </span>
                  )}
                </div>
              );
            })}
          </Card>
        )}
      </section>

      <section>
        <SectionTitle right={<span className="tnum font-mono">{inr(total)} / month</span>}>Income by client</SectionTitle>
        <Card className="p-0">
          <table className="w-full text-base">
            <thead className="border-b border-line bg-surface text-left text-sm text-muted">
              <tr>
                <th className="px-4 py-2.5 font-medium">Client</th>
                <th className="px-4 py-2.5 text-right font-medium">Monthly fee</th>
                <th className="px-4 py-2.5 text-right font-medium">Share</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {paying.slice(0, 12).map((c) => (
                <tr key={c.id}>
                  <td className="px-4 py-2.5">{c.name}</td>
                  <td className="tnum px-4 py-2.5 text-right font-mono">{inr(c.feeInr ?? 0)}</td>
                  <td className="px-4 py-2.5">
                    <span className="flex items-center justify-end gap-2">
                      <span className="h-1.5 w-20 overflow-hidden rounded-full bg-raised" aria-hidden>
                        <span className="block h-full rounded-full bg-ink" style={{ width: `${((c.feeInr ?? 0) / (paying[0]?.feeInr ?? 1)) * 100}%` }} />
                      </span>
                      <span className="tnum w-10 text-right font-mono text-xs text-muted">{(((c.feeInr ?? 0) / total) * 100).toFixed(1)}%</span>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot className="border-t border-line bg-surface">
              <tr>
                <td className="px-4 py-2.5 text-sm text-muted">
                  {paying.length > 12 ? `and ${paying.length - 12} more · ` : ""}
                  {paying.length} paying clients
                </td>
                <td className="tnum px-4 py-2.5 text-right font-mono font-medium">{inr(total)}</td>
                <td />
              </tr>
            </tfoot>
          </table>
        </Card>
      </section>
    </div>
  );
}

/* ---------------------------------------------------------------- churn */

function Churn({ former, clients }: { former: FormerClient[]; clients: Client[] }) {
  const reasons = churnByReason(former);
  const months = churnByMonth(former);
  const max = Math.max(1, ...reasons.map((r) => r.count));
  const rate = Math.round((former.length / (former.length + clients.length)) * 100);

  if (former.length === 0) return <Empty title="Nobody has left" body="When a client stops, record why. Reasons roll up here." />;

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
      <Card className="p-6">
        <p className="text-sm text-muted">Clients who left, by month</p>
        <p className="tnum mt-1 font-mono text-4xl font-medium tracking-[-0.03em]">{former.length}</p>
        <p className="mt-1 text-sm text-muted">{rate}% of everyone you have coached</p>
        <div className="mt-5">
          <Bars values={months.map((m) => m.count)} labels={months.map((m) => m.month)} height={200} label="Departures by month" />
        </div>
      </Card>
      <div className="space-y-5">
        <Card>
          <p className="mb-3 text-md font-semibold">Why they left</p>
          <ul className="space-y-3">
            {reasons.map((r, i) => (
              <li key={r.reason}>
                <div className="flex items-baseline justify-between gap-3 text-base">
                  <span>{r.reason}</span>
                  <span className="tnum font-mono text-sm text-muted">{r.count}</span>
                </div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-raised" aria-hidden>
                  <div className={`h-full rounded-full ${i === 0 ? "bg-brand" : "bg-strong"}`} style={{ width: `${(r.count / max) * 100}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </Card>
        <Card>
          <p className="mb-3 text-md font-semibold">Where in the journey</p>
          <ul className="space-y-2">
            {JOURNEY_STAGES.map((s) => {
              const n = former.filter((f) => f.stageAtExit === s.key).length;
              return (
                <li key={s.key} className="flex items-baseline justify-between text-base">
                  <span className="text-muted">{s.label}</span>
                  <span className="tnum font-mono">{n}</span>
                </li>
              );
            })}
          </ul>
        </Card>
      </div>
    </div>
  );
}

/**
 * Every sales call by day, a week at a time, with the coach's hours for each day. A call opens
 * its lead. Calls from the coach page show here as soon as someone books one.
 */
function CallsCalendar({
  calls,
  leads,
  today,
  now,
  openId,
  onOpen,
  availability,
}: {
  calls: SalesCall[];
  leads: Lead[];
  today: string;
  now: string;
  openId: string | null;
  onOpen: (id: string) => void;
  availability: Availability;
}) {
  const [offset, setOffset] = useState(0);
  const dates = weekDates(today, offset);
  const byDate = callsByDate(calls, dates);
  const name = (id: string) => leads.find((l) => l.id === id)?.name ?? "Lead";
  const range = `${longDate(dates[0] ?? today)} – ${longDate(dates[6] ?? today)}`;
  const total = dates.reduce((n, d) => n + (byDate[d]?.length ?? 0), 0);
  return (
    <section aria-label="Calls calendar" className="min-w-0">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Button variant="secondary" onClick={() => setOffset((o) => o - 1)} aria-label="Previous week" className="w-10 px-0">
          <Icon name="chevron" size={18} className="rotate-180" />
        </Button>
        <Button variant="secondary" onClick={() => setOffset((o) => o + 1)} aria-label="Next week" className="w-10 px-0">
          <Icon name="chevron" size={18} />
        </Button>
        {offset !== 0 ? (
          <Button variant="quiet" onClick={() => setOffset(0)}>
            This week
          </Button>
        ) : null}
        <h2 className="tnum ml-1 font-mono text-base font-medium" aria-live="polite">
          {range} <span className="font-sans text-sm font-normal text-muted">· {total} {total === 1 ? "call" : "calls"}</span>
        </h2>
      </div>
      <div className="pb-2 lg:overflow-x-auto">
        <ol className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:min-w-[980px] lg:grid-cols-7">
          {dates.map((d) => {
            const h = availability.days[weekdayOf(d)];
            const list = byDate[d] ?? [];
            const isToday = d === today;
            return (
              <li key={d} className={`flex min-h-[160px] flex-col rounded-xl border bg-surface ${isToday ? "border-brand" : "border-line"}`}>
                <div className="border-b border-line px-3 py-2">
                  <p className="flex items-baseline justify-between gap-2">
                    <span className="text-base font-semibold">
                      {WEEKDAY_SHORT[weekdayOf(d)]} <span className="tnum font-mono font-medium">{Number(d.slice(8, 10))}</span>
                    </span>
                    {isToday ? <span className="text-xs font-medium text-brandInk">Today</span> : null}
                  </p>
                  <p className="tnum text-xs text-muted">{h?.on ? `${clock12(h.from)} – ${clock12(h.to)}` : "No call hours"}</p>
                </div>
                <ul className="flex-1 space-y-1.5 p-2">
                  {list.length === 0 ? <li className="px-1 py-2 text-xs text-muted">No calls</li> : null}
                  {list.map((c) => {
                    const past = c.at <= now;
                    return (
                      <li key={c.id}>
                        <button
                          type="button"
                          onClick={() => onOpen(c.leadId)}
                          aria-current={openId === c.leadId ? "true" : undefined}
                          className={`block w-full rounded-lg border bg-card px-2.5 py-2 text-left shadow-sm transition-colors duration-[120ms] ease-quiet hover:border-strong ${openId === c.leadId ? "border-brand" : "border-line"} ${past && c.outcome ? "opacity-70" : ""}`}
                        >
                          <span className="tnum block font-mono text-sm font-medium text-recovery">{callTime(c)}</span>
                          <span className="block truncate text-sm font-medium">{name(c.leadId)}</span>
                          <span className="block truncate text-xs text-muted">
                            {c.outcome ? OUTCOMES.find((o) => o.key === c.outcome)?.label : past ? "Add the outcome" : c.owner}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}

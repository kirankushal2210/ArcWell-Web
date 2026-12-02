"use client";

import Link from "next/link";
import { useEffect, useId, useState, type ReactNode } from "react";
import type { DietType, Food, PlanDay } from "@/lib/data";
import { PHASE_LABEL, dietTotals, isRestDay, longDate, rpeLabel, setsSummary, weekSummary } from "@/lib/domain";
import { groupInfo, groupRest } from "@/lib/sets";
import { parseSavedPlan } from "@/lib/blocks";
import {
  DIET_PRINT_KEY,
  PLAN_PRINT_KEY,
  PLAN_SAVED_KEY,
  SAMPLE_DIET_DAY,
  foodSwaps,
  householdMeasure,
  otherNames,
  parseDietPrint,
  parsePlanPrint,
  phaseDates,
  restLabel,
  type DietDay,
} from "@/lib/print";
import { Button, Empty, buttonClass } from "./ui";
import { Icon } from "./icons";
import { PrintButton } from "./PrintButton";
import { WorkspaceMark } from "./Brand";

/** `branded`: white-label is on the coach's plan, so their logo and name head the page. */
type Coach = { name: string; email: string; branded?: boolean };
type PrintClient = { id: string; name: string; goal: string };

/* ------------------------------------------------------------ the button */

/**
 * "Download PDF" from a builder: hands the builder's current state to the print tab, then
 * opens it. `window.open` without "noopener" copies this tab's sessionStorage into the new
 * tab, which is how unsaved edits reach the print page.
 */
export function DownloadPdfButton({ href, disabledReason, onPrepare, label = "Download PDF" }: { href: string; disabledReason?: string; onPrepare: () => void; label?: string }) {
  const reasonId = useId();
  if (disabledReason) {
    return (
      <span title={disabledReason}>
        <Button variant="secondary" disabled aria-describedby={reasonId}>
          <Icon name="send" size={14} /> {label}
        </Button>
        <span id={reasonId} className="sr-only">
          {disabledReason}
        </span>
      </span>
    );
  }
  return (
    <a
      href={href}
      target="_blank"
      className={buttonClass("secondary")}
      onClick={(e) => {
        onPrepare();
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        e.preventDefault();
        window.open(href, "_blank");
      }}
    >
      <Icon name="send" size={14} /> {label}
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}

/* ---------------------------------------------------------------- shared */

/** A4 with even margins, colours kept, and nothing but the document on paper. */
function PrintStyles() {
  return (
    <style>{`
      @page { size: A4; margin: 14mm 12mm; }
      @media print {
        html, body { height: auto; background: var(--card); }
        .print-exact { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      }
    `}</style>
  );
}

function Option({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 text-base">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="h-4 w-4 accent-[var(--brand)]" />
      {label}
    </label>
  );
}

/** Back link, where the content came from, the options, and the one red action. Screen only. */
function Toolbar({ back, backLabel, source, children }: { back: string; backLabel: string; source: string; children: ReactNode }) {
  return (
    <div className="mb-5 space-y-3 print:hidden">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href={back} className="inline-flex items-center gap-1 text-base text-muted hover:text-brandInk">
          <Icon name="chevron" size={14} className="rotate-180" /> {backLabel}
        </Link>
        <PrintButton />
      </div>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-1 rounded-xl border border-line bg-card px-4 py-2 shadow-sm">
        <p className="text-sm text-muted" role="status">
          {source}
        </p>
        <fieldset className="flex flex-wrap items-center gap-x-5">
          <legend className="sr-only">What to include in the PDF</legend>
          {children}
        </fieldset>
      </div>
    </div>
  );
}

function DocHeader({ kind, client, coach, line }: { kind: string; client: PrintClient; coach: Coach; line: ReactNode }) {
  return (
    <header className="flex items-start justify-between gap-6 border-b border-line pb-5">
      <div className="min-w-0">
        <p className="text-sm text-muted">{kind}</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-[-0.03em]">{client.name}</h1>
        <p className="mt-1 text-md text-muted">{line}</p>
      </div>
      <div className="shrink-0 text-right">
        <div className="flex justify-end">
          <WorkspaceMark enabled={!!coach.branded} size={24} />
        </div>
        <p className="mt-2 text-sm text-muted">Coach {coach.name}</p>
      </div>
    </header>
  );
}

function DocFooter({ coach, today, children }: { coach: Coach; today: string; children: ReactNode }) {
  return (
    <footer className="mt-6 flex flex-wrap items-end justify-between gap-3 border-t border-line pt-4 break-inside-avoid">
      <div>
        <p className="text-md font-semibold">{children}</p>
        <p className="mt-1 text-sm text-muted">
          Questions? Coach {coach.name} · {coach.email}
        </p>
      </div>
      <p className="tnum font-mono text-sm text-muted">Printed {longDate(today)}</p>
    </footer>
  );
}

const article = "rounded-xl border border-line bg-card p-8 shadow-sm print:border-0 print:p-0 print:shadow-none";

/* -------------------------------------------------------- training plan */

type PlanSource = "saved" | "unsaved";
const PLAN_SOURCE: Record<PlanSource, string> = {
  saved: "Saved plan: what the client sees in their Arcwell app",
  unsaved: "From your plan builder, including edits not saved yet. Save the plan so the app matches this PDF.",
};

/** A client's training week as a printable A4 document. */
export function TrainingPlanPrint({
  client,
  coach,
  today,
  savedDays,
  week: savedWeek,
  weeks: savedWeeks,
  library,
}: {
  client: PrintClient;
  coach: Coach;
  today: string;
  /** The saved plan's days, empty when the client has no plan. */
  savedDays: PlanDay[];
  week: number;
  weeks: number;
  library: { name: string; demo: boolean; cues: string[] }[];
}) {
  const [days, setDays] = useState(savedDays);
  const [week, setWeek] = useState(savedWeek);
  const [weeks, setWeeks] = useState(savedWeeks);
  const [source, setSource] = useState<PlanSource>("saved");
  const [notes, setNotes] = useState(true);
  const [restLoad, setRestLoad] = useState(true);
  const [demos, setDemos] = useState(true);

  // What the builder handed over wins; then a save made in this browser; then the saved plan.
  useEffect(() => {
    try {
      const handed = parsePlanPrint(window.sessionStorage.getItem(PLAN_PRINT_KEY(client.id)));
      if (handed) {
        setDays(handed.days);
        setWeek(handed.week);
        if (handed.weeks) setWeeks(handed.weeks);
        setSource(handed.unsaved ? "unsaved" : "saved");
        return;
      }
      const saved = parseSavedPlan(window.localStorage.getItem(PLAN_SAVED_KEY(client.id)), savedWeeks);
      if (saved?.weeks.length) {
        setWeeks(saved.weeks.length);
        setDays(saved.weeks[Math.min(savedWeek, saved.weeks.length) - 1] ?? []);
      }
    } catch {
      // Storage can be unavailable; the saved sample plan still prints.
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client.id]);

  const first = client.name.split(" ")[0];
  const back = `/coach/plans?client=${client.id}`;
  const exerciseCount = days.reduce((n, d) => n + d.exercises.length, 0);

  if (exerciseCount === 0) {
    return (
      <div className="mx-auto max-w-3xl">
        <Empty
          title={`${first} has no training plan yet`}
          body="Build their first week in Plans, then come back here to download it as a PDF."
          action={
            <Link href={back} className={buttonClass("secondary")}>
              Open {first}&apos;s plan
            </Link>
          }
        />
      </div>
    );
  }

  const dates = phaseDates(week, weeks, today);
  const withRpe = days.some((d) => d.exercises.some((e) => e.rpe));
  const find = (name: string) => library.find((e) => e.name.toLowerCase() === name.toLowerCase());

  return (
    <div className="mx-auto max-w-3xl">
      <PrintStyles />
      <Toolbar back={back} backLabel={`Back to ${first}'s plan`} source={PLAN_SOURCE[source]}>
        <Option label="Include notes" checked={notes} onChange={setNotes} />
        <Option label="Include rest and load" checked={restLoad} onChange={setRestLoad} />
        <Option label="Include demo lines" checked={demos} onChange={setDemos} />
      </Toolbar>

      <article className={article}>
        <DocHeader
          kind="Training plan"
          client={client}
          coach={coach}
          line={
            <>
              {client.goal} · Current phase, week <span className="tnum font-mono">{Math.min(week, weeks)}</span> of <span className="tnum font-mono">{weeks}</span>
              <br />
              <span className="tnum font-mono text-base">
                {longDate(dates.start)} – {longDate(dates.end)}
              </span>
            </>
          }
        />

        <p className="mt-5 text-base text-muted">
          {weekSummary(days)} a week, in this order.
        </p>

        {days.map((day, di) => (
          <section key={`${day.name}-${di}`} className="mt-6 break-inside-avoid" aria-labelledby={`print-day-${di}`}>
            <h2 id={`print-day-${di}`} className="border-b border-strong pb-1.5 text-lg font-semibold">
              {day.name}
            </h2>
            {day.note?.trim() && !isRestDay(day) ? <p className="pt-2 text-base italic text-muted">{day.note}</p> : null}
            {isRestDay(day) ? (
              <p className="py-3 text-base text-muted">
                Rest day{day.note?.trim() ? <span className="text-ink">: {day.note}</span> : ": no training planned."}
              </p>
            ) : day.exercises.length === 0 ? (
              <p className="py-3 text-base text-muted">No exercises planned yet.</p>
            ) : (
              // Fixed widths so the columns line up from one day to the next on paper.
              <table className="w-full table-fixed text-base">
                <colgroup>
                  <col />
                  <col className="w-[7.5rem]" />
                  {restLoad ? (
                    <>
                      <col className="w-[5rem]" />
                      <col className="w-[6.5rem]" />
                    </>
                  ) : null}
                  {withRpe ? <col className="w-[6rem]" /> : null}
                </colgroup>
                <thead className="text-left text-sm text-muted">
                  <tr>
                    <th scope="col" className="py-2 font-medium">
                      Exercise
                    </th>
                    <th scope="col" className="whitespace-nowrap py-2 pl-3 text-right font-medium">
                      Sets × reps
                    </th>
                    {restLoad ? (
                      <>
                        <th scope="col" className="whitespace-nowrap py-2 pl-3 text-right font-medium">
                          Rest
                        </th>
                        <th scope="col" className="whitespace-nowrap py-2 pl-3 text-right font-medium">
                          Load
                        </th>
                      </>
                    ) : null}
                    {withRpe ? (
                      <th scope="col" className="whitespace-nowrap py-2 pl-3 text-right font-medium">
                        Effort
                      </th>
                    ) : null}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {day.exercises.map((e, i) => {
                    const lib = find(e.name);
                    const g = groupInfo(day.exercises)[i] ?? null;
                    const bySet = !!e.setRows?.length;
                    return (
                      <tr key={`${e.name}-${i}`} className="break-inside-avoid align-top">
                        <td className="py-2 pr-3">
                          {g ? <span className="tnum mr-1.5 font-mono text-sm font-semibold text-brandInk">{g.letter}{g.position}</span> : null}
                          <span className="font-medium">{e.name}</span>
                          {g && g.position === 1 ? <span className="ml-2 text-sm text-muted">{g.kind}: do {g.letter}1–{g.letter}{g.size} back to back</span> : null}
                          {bySet ? <span className="tnum mt-0.5 block font-mono text-sm">{setsSummary(e.setRows ?? [])}</span> : null}
                          {e.phase ? <span className="ml-2 text-sm text-muted">{PHASE_LABEL[e.phase]}</span> : null}
                          {notes && lib?.cues.length ? <span className="mt-0.5 block text-sm text-muted">{lib.cues.join(" · ")}</span> : null}
                          {demos && lib?.demo ? <span className="mt-0.5 block text-sm text-muted">Demo: open {e.name} in your Arcwell app</span> : null}
                        </td>
                        <td className="tnum whitespace-nowrap py-2 pl-3 text-right font-mono">
                          {bySet ? `${e.sets} sets` : `${e.sets} × ${e.reps}`}
                        </td>
                        {restLoad ? (
                          <>
                            <td className="tnum whitespace-nowrap py-2 pl-3 text-right font-mono">{groupRest(g) === "none" ? "None" : restLabel(e.restSec)}</td>
                            <td className="tnum whitespace-nowrap py-2 pl-3 text-right font-mono">{bySet ? "By set" : e.load?.trim() ? e.load : "—"}</td>
                          </>
                        ) : null}
                        {withRpe ? <td className="tnum whitespace-nowrap py-2 pl-3 text-right font-mono">{bySet ? "By set" : e.rpe ? rpeLabel(e.rpe) : "—"}</td> : null}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </section>
        ))}

        {days.some((d) => d.exercises.some((e) => e.group)) ? (
          <p className="mt-4 text-sm text-muted">Exercises with the same letter (A1, A2) are a superset: do one set of each back to back, then rest.</p>
        ) : null}
        {restLoad && days.some((d) => d.exercises.some((e) => !e.load?.trim() && !e.setRows?.length)) ? (
          <p className="mt-4 text-sm text-muted">Load “—”: no load set yet. Ask Coach {coach.name} before your first session.</p>
        ) : null}
        {withRpe ? (
          <p className="mt-2 text-sm text-muted">Effort is RPE, from 1 (very easy) to 10 (nothing left). RPE 8 means you could do about 2 more reps.</p>
        ) : null}

        <DocFooter coach={coach} today={today}>
          Log every session in your Arcwell app
        </DocFooter>
      </article>
    </div>
  );
}

/* ------------------------------------------------------------ diet plan */

/** A client's day of eating as a printable A4 document. */
export function DietPlanPrint({
  client,
  coach,
  today,
  foods,
  slots,
  targets,
  dietLine = null,
  diet = null,
}: {
  client: PrintClient;
  coach: Coach;
  today: string;
  foods: Food[];
  slots: readonly string[];
  targets: { kcal: number; protein: number } | null;
  /** From the client's intake: "Diet: Jain · Allergies: peanuts". Null without an intake. */
  dietLine?: string | null;
  /** Diet type and allergies from the intake, so swaps never suggest a food they can't eat. */
  diet?: { type: DietType; allergies: string[] } | null;
}) {
  const [day, setDay] = useState<DietDay>(SAMPLE_DIET_DAY);
  const [swaps, setSwaps] = useState(true);
  const [fromBuilder, setFromBuilder] = useState(false);
  const [macros, setMacros] = useState(true);
  const [names, setNames] = useState(true);

  useEffect(() => {
    try {
      const handed = parseDietPrint(window.sessionStorage.getItem(DIET_PRINT_KEY(client.id)), slots);
      if (handed && slots.some((s) => (handed[s] ?? []).length > 0)) {
        setDay(handed);
        setFromBuilder(true);
      }
    } catch {
      // Storage can be unavailable; the sample day still prints.
    }
  }, [client.id, slots]);

  const first = client.name.split(" ")[0];
  const all = slots.flatMap((s) => day[s] ?? []);
  const totals = dietTotals(all, foods);

  return (
    <div className="mx-auto max-w-3xl">
      <PrintStyles />
      <Toolbar back="/coach/plans/diet" backLabel="Back to diet plans" source={fromBuilder ? "From your diet builder" : `Sample day: build ${first}'s own day in Diet plans, then download it from there`}>
        <Option label="Include macros" checked={macros} onChange={setMacros} />
        <Option label="Include other food names" checked={names} onChange={setNames} />
        <Option label="Include swaps" checked={swaps} onChange={setSwaps} />
      </Toolbar>

      <article className={article}>
        <DocHeader kind="Diet plan" client={client} coach={coach} line={client.goal} />
        {dietLine ? <p className="mt-4 rounded-lg border border-strong px-3 py-2 text-base font-medium">{dietLine}</p> : null}

        <section className="mt-5 grid grid-cols-2 gap-4 border-b border-line pb-5 sm:grid-cols-4 break-inside-avoid" aria-label="Day totals">
          <Total label="Calories" value={`${Math.round(totals.kcal)} kcal`} target={targets ? `of ${targets.kcal} kcal` : null} />
          <Total label="Protein" value={`${Math.round(totals.protein)} g`} target={targets ? `of ${targets.protein} g` : null} />
          {macros ? (
            <>
              <Total label="Carbs" value={`${Math.round(totals.carbs)} g`} />
              <Total label="Fat" value={`${Math.round(totals.fat)} g`} />
            </>
          ) : null}
        </section>
        {targets ? null : <p className="mt-3 text-sm text-muted">Targets: — (they come from a weigh-in, and {first} has none yet).</p>}

        {slots.map((slot) => {
          const items = day[slot] ?? [];
          const t = dietTotals(items, foods);
          return (
            <section key={slot} className="mt-6 break-inside-avoid" aria-labelledby={`print-slot-${slot.replace(/\W+/g, "-")}`}>
              <div className="flex items-baseline justify-between gap-3 border-b border-strong pb-1.5">
                <h2 id={`print-slot-${slot.replace(/\W+/g, "-")}`} className="text-lg font-semibold">
                  {slot}
                </h2>
                {macros && items.length ? (
                  <p className="tnum font-mono text-sm text-muted">
                    {Math.round(t.kcal)} kcal · {Math.round(t.protein)} g protein
                  </p>
                ) : null}
              </div>
              {items.length === 0 ? (
                <p className="py-3 text-base text-muted">Nothing planned.</p>
              ) : (
                <ul className="divide-y divide-line">
                  {items.map((it, i) => {
                    const f = foods.find((x) => x.id === it.foodId);
                    if (!f) return null;
                    return (
                      <li key={`${it.foodId}-${i}`} className="flex items-baseline justify-between gap-4 py-2 text-base">
                        <span className="min-w-0">
                          <span className="font-medium">{f.name}</span>
                          {names && f.aka.length ? <span className="text-sm text-muted"> ({otherNames(f)})</span> : null}
                          {swaps && foodSwaps(f, foods, diet).length ? (
                            <span className="block text-sm text-muted">
                              Or swap for {foodSwaps(f, foods, diet).map((s) => `${s.name} (${s.measure})`).join(" or ")}
                            </span>
                          ) : null}
                        </span>
                        <span className="tnum shrink-0 text-right font-mono">
                          {householdMeasure(it.qty, f.measure)}
                          {macros ? (
                            <span className="block text-sm text-muted">
                              {Math.round(f.kcal * it.qty)} kcal · {Math.round(f.protein * it.qty * 10) / 10} g protein
                            </span>
                          ) : null}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          );
        })}

        <DocFooter coach={coach} today={today}>
          Log every meal in your Arcwell app
        </DocFooter>
      </article>
    </div>
  );
}

function Total({ label, value, target }: { label: string; value: string; target?: string | null }) {
  return (
    <div>
      <p className="text-sm text-muted">{label}</p>
      <p className="tnum mt-1 font-mono text-xl font-medium">{value}</p>
      {target ? <p className="tnum font-mono text-sm text-muted">{target}</p> : null}
    </div>
  );
}

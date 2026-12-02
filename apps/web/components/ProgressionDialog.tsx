"use client";

import { useMemo, useState } from "react";
import type { Block } from "@/lib/blocks";
import { applyProgression, briefLine, parseKg, progressionChoices, ruleIsEmpty, targetKey, type ProgressionRule } from "@/lib/progression";
import { Dialog } from "./controls";
import { Button, inputClass } from "./ui";

type LoadMode = "none" | "kg" | "pct";

/** The shared input look without its full width, so each field can be sized. */
const field = inputClass.replace("w-full ", "");

/**
 * Apply a progression: pick exercises, a range of weeks and a rule, check the preview, apply.
 * Applying only changes the draft; the coach still saves the plan.
 */
export function ProgressionDialog({ block, start, onClose, onApply }: { block: Block; start: number; onClose: () => void; onApply: (next: Block, summary: string) => void }) {
  const last = block.length - 1;
  const [from, setFrom] = useState(Math.min(start, Math.max(0, last - 1)));
  const [to, setTo] = useState(last);
  const choices = progressionChoices(block[from]);
  // Lifts with a load in kg are the usual ones to progress, so they start ticked.
  const [targets, setTargets] = useState<string[]>(() =>
    progressionChoices(block[Math.min(start, Math.max(0, last - 1))]).flatMap((c) =>
      c.names.filter((n) => parseKg(block[start]?.[c.day]?.exercises.find((e) => e.name === n)?.load) !== null).map((n) => targetKey(c.day, n)),
    ),
  );
  const [loadMode, setLoadMode] = useState<LoadMode>("kg");
  const [loadKg, setLoadKg] = useState("2.5");
  const [loadPct, setLoadPct] = useState("2.5");
  const [roundKg, setRoundKg] = useState("2.5");
  const [repsOn, setRepsOn] = useState(false);
  const [reps, setReps] = useState("-1");
  const [setsOn, setSetsOn] = useState(false);
  const [setsEvery, setSetsEvery] = useState("2");
  const [rpeOn, setRpeOn] = useState(false);
  const [rpe, setRpe] = useState("0.5");
  const [deload, setDeload] = useState<number | null>(null);

  const num = (s: string) => (Number.isFinite(Number(s)) ? Number(s) : 0);
  const rule: ProgressionRule = {
    loadKg: loadMode === "kg" ? num(loadKg) : undefined,
    loadPct: loadMode === "pct" ? num(loadPct) : undefined,
    roundKg: num(roundKg),
    reps: repsOn ? Math.trunc(num(reps)) : undefined,
    setsEvery: setsOn ? Math.max(1, Math.trunc(num(setsEvery))) : undefined,
    rpe: rpeOn ? num(rpe) : undefined,
    deload: deload !== null && deload > from && deload <= to ? deload : null,
  };
  const result = useMemo(() => applyProgression(block, { from, to, targets, rule }), [block, from, to, targets, JSON.stringify(rule)]); // eslint-disable-line react-hooks/exhaustive-deps
  const weeks = Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => from + i);
  const rows = choices.flatMap((c) => c.names.filter((n) => targets.includes(targetKey(c.day, n))).map((n) => ({ day: c.day, dayName: c.dayName, name: n })));
  const toggle = (k: string) => setTargets((t) => (t.includes(k) ? t.filter((x) => x !== k) : [...t, k]));
  const allKeys = choices.flatMap((c) => c.names.map((n) => targetKey(c.day, n)));
  const cell = (b: Block, w: number, d: number, n: string) => b[w]?.[d]?.exercises.find((e) => e.name === n);

  return (
    <Dialog title="Apply a progression" onClose={onClose} wide>
      <div className="space-y-5">
        <div className="flex flex-wrap items-end gap-3">
          <label className="block">
            <span className="mb-1 block text-sm font-medium">Start from week</span>
            <select value={from} onChange={(e) => { const v = Number(e.target.value); setFrom(v); if (to <= v) setTo(Math.min(last, v + 1)); }} className={`${field} h-10 w-32`}>
              {block.slice(0, -1).map((_, i) => (
                <option key={i} value={i}>
                  Week {i + 1}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-medium">Through week</span>
            <select value={to} onChange={(e) => setTo(Number(e.target.value))} className={`${field} h-10 w-32`}>
              {block.map((_, i) => (i > from ? <option key={i} value={i}>Week {i + 1}</option> : null))}
            </select>
          </label>
          <p className="pb-2 text-sm text-muted">Week {from + 1} stays as it is; it is the starting point.</p>
        </div>

        <fieldset>
          <legend className="mb-2 flex w-full items-baseline justify-between gap-3 text-sm font-medium">
            <span>Exercises</span>
            <span className="flex gap-3 font-normal">
              <button type="button" className="text-brandInk hover:underline" onClick={() => setTargets(allKeys)}>
                All
              </button>
              <button type="button" className="text-muted hover:underline" onClick={() => setTargets([])}>
                None
              </button>
            </span>
          </legend>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {choices.map((c) => (
              <div key={c.day} className="rounded-lg border border-line p-3">
                <p className="mb-1.5 text-xs font-medium text-muted">{c.dayName}</p>
                {c.names.map((n) => (
                  <label key={n} className="flex min-h-9 items-center gap-2 text-base">
                    <input type="checkbox" checked={targets.includes(targetKey(c.day, n))} onChange={() => toggle(targetKey(c.day, n))} className="h-4 w-4 accent-[var(--brand)]" />
                    {n}
                  </label>
                ))}
              </div>
            ))}
          </div>
        </fieldset>

        <fieldset className="space-y-3">
          <legend className="mb-2 text-sm font-medium">Rule</legend>
          <div className="flex flex-wrap items-center gap-2 text-base">
            <span className="w-14 text-muted">Load</span>
            <select aria-label="How the load changes" value={loadMode} onChange={(e) => setLoadMode(e.target.value as LoadMode)} className={`${field} h-9 w-36`}>
              <option value="none">No change</option>
              <option value="kg">+ kg a week</option>
              <option value="pct">+ % a week</option>
            </select>
            {loadMode === "kg" ? <input aria-label="Kilograms added each week" type="number" step="0.5" value={loadKg} onChange={(e) => setLoadKg(e.target.value)} className={`${field} h-9 w-24`} /> : null}
            {loadMode === "pct" ? (
              <>
                <input aria-label="Percent added each week" type="number" step="0.5" value={loadPct} onChange={(e) => setLoadPct(e.target.value)} className={`${field} h-9 w-24`} />
                <label className="flex items-center gap-1.5 text-sm text-muted">
                  rounded to
                  <select value={roundKg} onChange={(e) => setRoundKg(e.target.value)} className={`${field} h-9 w-24`}>
                    <option value="0.5">0.5 kg</option>
                    <option value="1">1 kg</option>
                    <option value="2.5">2.5 kg</option>
                  </select>
                </label>
              </>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center gap-2 text-base">
            <label className="flex w-14 items-center gap-1.5">
              <input type="checkbox" checked={repsOn} onChange={(e) => setRepsOn(e.target.checked)} className="h-4 w-4 accent-[var(--brand)]" />
              Reps
            </label>
            <input aria-label="Reps added each week, negative to take reps off" type="number" step="1" value={reps} onChange={(e) => setReps(e.target.value)} disabled={!repsOn} className={`${field} h-9 w-24 disabled:opacity-50`} />
            <span className="text-sm text-muted">a week (−1 takes a rep off each week)</span>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-base">
            <label className="flex w-14 items-center gap-1.5">
              <input type="checkbox" checked={setsOn} onChange={(e) => setSetsOn(e.target.checked)} className="h-4 w-4 accent-[var(--brand)]" />
              Sets
            </label>
            <span className="text-sm text-muted">+ 1 set every</span>
            <input aria-label="Add a set every this many weeks" type="number" min={1} step="1" value={setsEvery} onChange={(e) => setSetsEvery(e.target.value)} disabled={!setsOn} className={`${field} h-9 w-20 disabled:opacity-50`} />
            <span className="text-sm text-muted">weeks</span>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-base">
            <label className="flex w-14 items-center gap-1.5">
              <input type="checkbox" checked={rpeOn} onChange={(e) => setRpeOn(e.target.checked)} className="h-4 w-4 accent-[var(--brand)]" />
              RPE
            </label>
            <select aria-label="RPE added each week" value={rpe} onChange={(e) => setRpe(e.target.value)} disabled={!rpeOn} className={`${field} h-9 w-24 disabled:opacity-50`}>
              <option value="0.5">+ 0.5</option>
              <option value="1">+ 1</option>
            </select>
            <span className="text-sm text-muted">a week, never above 10</span>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-base">
            <span className="w-14 text-muted">Lighter</span>
            <select aria-label="Lighter week" value={deload ?? ""} onChange={(e) => setDeload(e.target.value === "" ? null : Number(e.target.value))} className={`${field} h-9 w-40`}>
              <option value="">No lighter week</option>
              {weeks.slice(1).map((w) => (
                <option key={w} value={w}>
                  Week {w + 1}
                </option>
              ))}
            </select>
            <span className="text-sm text-muted">sets −40 %, load −10 %, RPE −2 that week</span>
          </div>
        </fieldset>

        <div>
          <h3 className="mb-2 text-sm font-medium">Preview</h3>
          {rows.length === 0 || ruleIsEmpty(rule) ? (
            <p className="rounded-lg border border-dashed border-line px-3 py-4 text-center text-sm text-muted">Pick at least one exercise and a rule to see the weeks.</p>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-line">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b border-line bg-surface text-left text-xs text-muted">
                    <th scope="col" className="px-3 py-2 font-medium">Exercise</th>
                    {weeks.map((w) => (
                      <th key={w} scope="col" className="whitespace-nowrap px-3 py-2 font-medium">
                        W{w + 1}
                        {rule.deload === w ? " · lighter" : ""}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={targetKey(r.day, r.name)} className="border-b border-line last:border-0">
                      <th scope="row" className="px-3 py-2 text-left font-medium">
                        {r.name}
                        <span className="block text-2xs font-normal text-muted">{r.dayName}</span>
                      </th>
                      {weeks.map((w) => {
                        const now = cell(result.block, w, r.day, r.name);
                        const was = cell(block, w, r.day, r.name);
                        const diff = now && was && briefLine(now) !== briefLine(was);
                        return (
                          <td key={w} className={`tnum whitespace-nowrap px-3 py-2 font-mono ${diff ? "bg-tintWarning text-ink" : "text-muted"}`}>
                            {now ? briefLine(now) : "—"}
                            {diff ? <span className="sr-only"> (changes)</span> : null}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {result.skipped.length ? (
            <ul className="mt-2 space-y-0.5 text-sm text-warning" aria-label="Not changed">
              {result.skipped.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2">
          <p className="mr-auto text-sm text-muted">Applies to your draft. Check What changed, then save.</p>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={() => onApply(result.block, `Progression applied to ${result.changed} exercise-${result.changed === 1 ? "week" : "weeks"}, weeks ${from + 2}–${to + 1}.`)}
            disabled={result.changed === 0}
          >
            Apply to {result.changed} {result.changed === 1 ? "exercise-week" : "exercise-weeks"}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import type { PlanDay, PlanExercise } from "@/lib/data";
import { PHASE_LABEL, isRestDay, parseRpe, rpeLabel, setsSummary } from "@/lib/domain";
import { parseRest } from "@/lib/onboarding";
import { parseDelimited } from "@/lib/sheet";
import { Card } from "./ui";

/** Editable columns, in order. Part is a select; the rest are text. */
const COLS = ["name", "phase", "sets", "reps", "load", "rpe", "rest"] as const;
type Col = (typeof COLS)[number];
const HEAD: Record<Col, string> = { name: "Exercise", phase: "Part", sets: "Sets", reps: "Reps", load: "Load", rpe: "RPE", rest: "Rest (s)" };
const BY_SET: Col[] = ["sets", "reps", "load", "rpe"];

const shown = (e: PlanExercise, c: Col): string =>
  c === "name" ? e.name : c === "phase" ? e.phase ?? "main" : c === "sets" ? String(e.sets) : c === "reps" ? e.reps : c === "load" ? e.load ?? "" : c === "rpe" ? rpeLabel(e.rpe).replace("RPE ", "") : String(e.restSec);

/** Applies one typed value; returns the reason when it can't be used. */
function applyCell(e: PlanExercise, c: Col, v: string): { e: PlanExercise } | { error: string } {
  const t = v.trim();
  switch (c) {
    case "name":
      return t ? { e: { ...e, name: t } } : { error: "An exercise needs a name" };
    case "phase":
      return { e: { ...e, phase: t === "primer" || t === "finisher" ? t : undefined } };
    case "sets": {
      const n = Number(t);
      return Number.isInteger(n) && n >= 1 && n <= 20 ? { e: { ...e, sets: n } } : { error: "Sets: a whole number from 1 to 20" };
    }
    case "reps":
      return t ? { e: { ...e, reps: t.replace(/–/g, "-") } } : { error: "Reps can't be empty" };
    case "load":
      return { e: { ...e, load: /^\d+(\.\d+)?$/.test(t) ? `${t} kg` : t || undefined } };
    case "rpe": {
      const r = parseRpe(t);
      return r === null ? { error: "RPE: 1 to 10, like 8 or 7-8" } : { e: { ...e, rpe: r } };
    }
    case "rest": {
      const s = parseRest(t);
      return s === null ? { error: "Rest: seconds like 90, or 2m" } : { e: { ...e, restSec: s } };
    }
  }
}

type Row = { day: number; ex: number };

/**
 * The open week as one table, like a sheet. Arrow keys move between cells (left and right at the
 * ends of the text), Enter saves and moves down, Esc puts the cell back. Pasting a block of cells
 * fills from the cell you are in, down and across; extra rows become new exercises on that day.
 */
export function SheetView({ days, onChange }: { days: PlanDay[]; onChange: (days: PlanDay[]) => void }) {
  const rows: Row[] = days.flatMap((d, di) => (isRestDay(d) ? [] : d.exercises.map((_, ei) => ({ day: di, ex: ei }))));
  const [note, setNote] = useState<string | null>(null);
  const table = useRef<HTMLTableElement>(null);

  const focusCell = (r: number, c: number) =>
    requestAnimationFrame(() => table.current?.querySelector<HTMLElement>(`[data-r="${r}"][data-c="${c}"]`)?.focus());

  const setExercise = (row: Row, e: PlanExercise) =>
    onChange(days.map((d, di) => (di === row.day ? { ...d, exercises: d.exercises.map((x, ei) => (ei === row.ex ? e : x)) } : d)));

  const pasteGrid = (r0: number, c0: number, text: string) => {
    const grid = parseDelimited(text).filter((r) => r.length);
    let next = days.map((d) => ({ ...d, exercises: [...d.exercises] }));
    const errors: string[] = [];
    let added = 0;
    grid.forEach((cells, k) => {
      const at = rows[r0 + k];
      const dayIdx = at?.day ?? rows[rows.length - 1]?.day ?? 0;
      const day = next[dayIdx] as PlanDay;
      let e: PlanExercise | undefined = at ? day.exercises[at.ex] : undefined;
      if (!e) {
        if (COLS[c0] !== "name") return;
        e = { name: "", sets: 3, reps: "8-12", restSec: 90 };
      }
      cells.forEach((v, j) => {
        const c = COLS[c0 + j];
        if (!c || !e) return;
        if (e.setRows?.length && BY_SET.includes(c)) return;
        const out = applyCell(e, c, c === "phase" ? v.toLowerCase() : v);
        if ("error" in out) errors.push(`Row ${r0 + k + 1}, ${HEAD[c]}: ${out.error}`);
        else e = out.e;
      });
      if (!e.name) return;
      if (at) day.exercises[at.ex] = e;
      else {
        day.exercises.push(e);
        added += 1;
      }
    });
    next = next.map((d) => ({ ...d }));
    onChange(next);
    setNote(
      [`Pasted ${grid.length} ${grid.length === 1 ? "row" : "rows"}${added ? `, ${added} new` : ""}.`, errors.length ? `Not used: ${errors.slice(0, 3).join("; ")}${errors.length > 3 ? "…" : ""}` : ""]
        .filter(Boolean)
        .join(" "),
    );
  };

  if (!rows.length) {
    return <Card className="text-center text-sm text-muted">No exercises in this week yet. Add some in the columns view, or paste rows there.</Card>;
  }

  return (
    <Card className="overflow-x-auto p-0">
      <table ref={table} className="w-full min-w-[820px] border-collapse text-sm">
        <caption className="px-4 pt-3 text-left text-sm text-muted">
          Edit like a sheet: arrow keys move, Enter saves and goes down, Esc undoes the cell. Paste cells from Excel to fill several at once.
        </caption>
        <thead>
          <tr className="border-b border-line text-left text-xs text-muted">
            <th scope="col" className="px-3 py-2 font-medium">
              Day
            </th>
            <th scope="col" className="w-8 px-1 py-2 font-medium">
              #
            </th>
            {COLS.map((c) => (
              <th key={c} scope="col" className="px-1 py-2 font-medium">
                {HEAD[c]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, r) => {
            const day = days[row.day] as PlanDay;
            const e = day.exercises[row.ex] as PlanExercise;
            const first = row.ex === 0;
            return (
              <tr key={`${row.day}-${row.ex}`} className={`${first ? "border-t-2 border-line" : "border-t border-line"}`}>
                <th scope="row" className="whitespace-nowrap px-3 py-1 text-left text-xs font-medium text-muted">
                  {first ? day.name : <span className="sr-only">{day.name}</span>}
                </th>
                <td className="tnum px-1 font-mono text-xs text-faint">
                  {e.group ? `${e.group}` : ""}
                  {row.ex + 1}
                </td>
                {COLS.map((c, ci) =>
                  e.setRows?.length && BY_SET.includes(c) ? (
                    c === "sets" ? (
                      <td key={c} colSpan={4} className="px-2 py-1 font-mono text-xs text-muted">
                        By set: {setsSummary(e.setRows)} <span className="font-sans">(edit in Columns)</span>
                      </td>
                    ) : null
                  ) : (
                    <td key={c} className="p-0.5">
                      <Cell
                        r={r}
                        c={ci}
                        col={c}
                        value={shown(e, c)}
                        label={`${HEAD[c]}, ${e.name}, ${day.name}`}
                        onCommit={(v) => {
                          const out = applyCell(e, c, v);
                          if ("error" in out) return out.error;
                          setExercise(row, out.e);
                          return null;
                        }}
                        onMove={(dr, dc) => {
                          const nr = Math.max(0, Math.min(rows.length - 1, r + dr));
                          let nc = Math.max(0, Math.min(COLS.length - 1, ci + dc));
                          const target = days[rows[nr]?.day ?? 0]?.exercises[rows[nr]?.ex ?? 0];
                          // Skip the merged set-by-set cells.
                          if (target?.setRows?.length && BY_SET.includes(COLS[nc] as Col)) nc = dc < 0 ? 1 : dr !== 0 ? ci : 6;
                          focusCell(nr, nc);
                        }}
                        onPasteGrid={(text) => pasteGrid(r, ci, text)}
                      />
                    </td>
                  ),
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
      {note ? (
        <p role="status" className="border-t border-line px-4 py-2 text-sm text-muted">
          {note}
        </p>
      ) : null}
    </Card>
  );
}

function Cell({
  r,
  c,
  col,
  value,
  label,
  onCommit,
  onMove,
  onPasteGrid,
}: {
  r: number;
  c: number;
  col: Col;
  value: string;
  label: string;
  /** Returns an error to show, or null when the value was used. */
  onCommit: (v: string) => string | null;
  onMove: (dr: number, dc: number) => void;
  onPasteGrid: (text: string) => void;
}) {
  const [local, setLocal] = useState(value);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => setLocal(value), [value]);
  const commit = () => {
    if (local === value) return true;
    const problem = onCommit(local);
    setError(problem);
    return !problem;
  };
  const key = (e: KeyboardEvent<HTMLInputElement | HTMLSelectElement>) => {
    const el = e.currentTarget;
    const atStart = el instanceof HTMLInputElement ? el.selectionStart === 0 && el.selectionEnd === 0 : true;
    const atEnd = el instanceof HTMLInputElement ? el.selectionStart === el.value.length : true;
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      setLocal(value);
      setError(null);
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (commit()) onMove(1, 0);
    } else if (e.key === "ArrowDown" && el instanceof HTMLInputElement) {
      e.preventDefault();
      if (commit()) onMove(1, 0);
    } else if (e.key === "ArrowUp" && el instanceof HTMLInputElement) {
      e.preventDefault();
      if (commit()) onMove(-1, 0);
    } else if (e.key === "ArrowRight" && atEnd && (el instanceof HTMLInputElement || e.altKey)) {
      e.preventDefault();
      if (commit()) onMove(0, 1);
    } else if (e.key === "ArrowLeft" && atStart && (el instanceof HTMLInputElement || e.altKey)) {
      e.preventDefault();
      if (commit()) onMove(0, -1);
    }
  };
  const cls = `w-full rounded border bg-transparent px-1.5 py-1 outline-none transition-colors duration-[120ms] ease-quiet hover:border-line focus:border-brand focus:bg-card ${error ? "border-danger" : "border-transparent"}`;
  if (col === "phase") {
    return (
      <select
        data-r={r}
        data-c={c}
        value={local}
        aria-label={label}
        onKeyDown={key}
        onChange={(e) => {
          setLocal(e.target.value);
          onCommit(e.target.value);
        }}
        className={`${cls} min-w-[100px] text-xs`}
      >
        {(["primer", "main", "finisher"] as const).map((k) => (
          <option key={k} value={k}>
            {PHASE_LABEL[k]}
          </option>
        ))}
      </select>
    );
  }
  return (
    <>
      <input
        data-r={r}
        data-c={c}
        value={local}
        aria-label={label}
        aria-invalid={error ? true : undefined}
        title={error ?? undefined}
        onChange={(e) => {
          setLocal(e.target.value);
          setError(null);
        }}
        onBlur={commit}
        onKeyDown={key}
        onPaste={(e) => {
          const t = e.clipboardData.getData("text");
          if (/[\t\n]/.test(t.trim())) {
            e.preventDefault();
            onPasteGrid(t);
          }
        }}
        className={`${cls} ${col === "name" ? "min-w-[160px] font-medium" : "tnum min-w-[56px] font-mono"}`}
      />
      {error ? (
        <span role="alert" className="block px-1.5 text-2xs text-danger">
          {error}
        </span>
      ) : null}
    </>
  );
}

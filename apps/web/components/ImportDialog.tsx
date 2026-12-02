"use client";

import { useMemo, useState } from "react";
import type { Block } from "@/lib/blocks";
import { MAX_WEEKS } from "@/lib/blocks";
import { FIELD_LABEL, SHEET_FIELDS, defaultMapping, firstFilledRow, guessMapping, matchName, parseDelimited, rowsToBlock, type Mapping, type SheetField } from "@/lib/sheet";
import { readXlsx } from "@/lib/xlsx";
import { Dialog } from "./controls";
import { Button, inputClass } from "./ui";

type Mode = "replace" | "append";

/**
 * Bring a program in from Excel, Google Sheets or CSV: read it, match the columns, check the
 * exercise names, then replace the phase or add the weeks after it. Lands as a draft.
 */
export function ImportDialog({
  library,
  weeksNow,
  onClose,
  onImport,
}: {
  library: string[];
  /** Weeks in the phase now; 0 when the plan is empty. */
  weeksNow: number;
  onClose: () => void;
  onImport: (block: Block, mode: Mode, summary: string) => void;
}) {
  const [rows, setRows] = useState<string[][] | null>(null);
  const [source, setSource] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [paste, setPaste] = useState("");
  const [hasHeader, setHasHeader] = useState(true);
  const [cols, setCols] = useState<(SheetField | "")[]>([]);
  const [rename, setRename] = useState<Record<string, string>>({});
  const [mode, setMode] = useState<Mode>(weeksNow ? "replace" : "replace");
  const [busy, setBusy] = useState(false);

  const load = (r: string[][], from: string) => {
    if (!r.some((x) => x.length)) {
      setError("That has no rows in it.");
      return;
    }
    const h = firstFilledRow(r);
    const width = Math.max(...r.map((x) => x.length));
    const guess = guessMapping(r[h] ?? []);
    const m = guess ?? defaultMapping(width);
    const byCol: (SheetField | "")[] = Array.from({ length: width }, (_, c) => SHEET_FIELDS.find((f) => m[f] === c) ?? "");
    setRows(r);
    setSource(from);
    setHasHeader(!!guess);
    setCols(byCol);
    setRename({});
    setError(null);
  };

  const readFile = async (file: File) => {
    setBusy(true);
    setError(null);
    try {
      if (/\.xlsx$/i.test(file.name)) {
        const x = await readXlsx(await file.arrayBuffer());
        load(x.rows, `${file.name}, sheet “${x.sheetName}”${x.sheets > 1 ? ` (only the first of ${x.sheets} sheets is read)` : ""}`);
      } else if (/\.(csv|tsv|txt)$/i.test(file.name)) load(parseDelimited(await file.text()), file.name);
      else setError("Use an .xlsx, .csv or .tsv file. From Google Sheets: File › Download › Microsoft Excel or CSV.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't read that file.");
    } finally {
      setBusy(false);
    }
  };

  const h = rows ? firstFilledRow(rows) : 0;
  const data = rows ? rows.slice(hasHeader ? h + 1 : h) : [];
  const firstRow = (hasHeader ? h + 1 : h) + 1;
  const mapping: Mapping = useMemo(() => {
    const m = Object.fromEntries(SHEET_FIELDS.map((f) => [f, cols.indexOf(f)])) as Mapping;
    return m;
  }, [cols]);
  const result = useMemo(() => (rows && mapping.exercise >= 0 ? rowsToBlock(data, mapping, firstRow, rename) : null), [rows, data, mapping, firstRow, rename]); // eslint-disable-line react-hooks/exhaustive-deps
  const names = useMemo(() => {
    if (mapping.exercise < 0) return [];
    const seen = [...new Set(data.map((r) => (r[mapping.exercise] ?? "").trim()).filter(Boolean))];
    return seen.map((n) => matchName(n, library));
  }, [data, mapping.exercise, library]); // eslint-disable-line react-hooks/exhaustive-deps
  const exact = names.filter((n) => n.kind === "exact").length;
  const weeks = result?.block.length ?? 0;
  const tooMany = mode === "append" ? weeksNow + weeks > MAX_WEEKS : weeks > MAX_WEEKS;
  const setCol = (c: number, f: SheetField | "") => setCols((cs) => cs.map((x, k) => (k === c ? f : f && x === f ? "" : x)));

  return (
    <Dialog title="Import a program from a sheet" onClose={onClose} wide>
      <div className="space-y-5">
        <section aria-labelledby="imp-1">
          <h3 id="imp-1" className="text-sm font-semibold">
            1. Bring the sheet in
          </h3>
          <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="flex min-h-[96px] cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-strong p-3 text-center text-sm hover:border-brand">
              <span className="font-medium">Choose a file</span>
              <span className="text-xs text-muted">Excel (.xlsx) or CSV. Only the first sheet of an Excel file is read.</span>
              <input
                type="file"
                accept=".xlsx,.csv,.tsv,.txt,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                className="sr-only"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void readFile(f);
                  e.target.value = "";
                }}
              />
            </label>
            <div>
              <label htmlFor="imp-paste" className="block text-sm font-medium">
                Or paste cells
              </label>
              <textarea
                id="imp-paste"
                value={paste}
                onChange={(e) => setPaste(e.target.value)}
                onPaste={(e) => {
                  const t = e.clipboardData.getData("text");
                  if (t.includes("\t") || t.includes("\n")) {
                    e.preventDefault();
                    setPaste(t);
                    load(parseDelimited(t), "pasted cells");
                  }
                }}
                rows={3}
                placeholder="Copy the cells in Excel or Google Sheets, header row included, and paste here"
                className={`${inputClass} mt-1 h-auto py-2 font-mono text-sm`}
              />
              <Button variant="secondary" className="mt-1.5" onClick={() => load(parseDelimited(paste), "pasted cells")} disabled={!paste.trim()}>
                Read the cells
              </Button>
            </div>
          </div>
          {busy ? <p className="mt-2 text-sm text-muted">Reading…</p> : null}
          {error ? (
            <p role="alert" className="mt-2 text-sm text-danger">
              {error}
            </p>
          ) : null}
        </section>

        {rows ? (
          <>
            <section aria-labelledby="imp-2">
              <h3 id="imp-2" className="text-sm font-semibold">
                2. Match the columns <span className="font-normal text-muted">from {source}</span>
              </h3>
              <label className="mt-1 flex items-center gap-2 text-sm">
                <input type="checkbox" checked={hasHeader} onChange={(e) => setHasHeader(e.target.checked)} className="h-4 w-4 accent-[var(--brand)]" />
                The first row is a header
              </label>
              <div className="mt-2 overflow-x-auto rounded-lg border border-line">
                <table className="w-full border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-line bg-surface">
                      {cols.map((f, c) => (
                        <th key={c} scope="col" className="min-w-[110px] p-1.5 text-left font-normal">
                          <select
                            value={f}
                            onChange={(e) => setCol(c, e.target.value as SheetField | "")}
                            aria-label={`Column ${c + 1}${hasHeader && rows[h]?.[c] ? ` (“${rows[h]?.[c]}”)` : ""} is`}
                            className={`w-full rounded-md border px-1 py-1 text-xs outline-none focus:border-brand ${f ? "border-strong bg-card font-medium" : "border-line bg-card text-muted"}`}
                          >
                            <option value="">Not used</option>
                            {SHEET_FIELDS.map((k) => (
                              <option key={k} value={k}>
                                {FIELD_LABEL[k]}
                              </option>
                            ))}
                          </select>
                          {hasHeader ? <span className="mt-1 block truncate px-1 text-2xs text-muted">{rows[h]?.[c] || " "}</span> : null}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {data.filter((r) => r.length).slice(0, 4).map((r, i) => (
                      <tr key={i} className="border-b border-line last:border-0">
                        {cols.map((_, c) => (
                          <td key={c} className="max-w-[160px] truncate px-2.5 py-1.5 font-mono text-xs text-muted">
                            {r[c] ?? ""}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-1 text-xs text-muted">Blank Week and Day cells carry down from the row above. The same exercise on the next row adds its sets, set by set.</p>
              {mapping.exercise < 0 ? (
                <p role="alert" className="mt-2 text-sm text-danger">
                  Pick which column holds the exercise names.
                </p>
              ) : null}
            </section>

            {result ? (
              <section aria-labelledby="imp-3">
                <h3 id="imp-3" className="text-sm font-semibold">
                  3. Check it
                </h3>
                <p className="tnum mt-1 font-mono text-sm">
                  {weeks} {weeks === 1 ? "week" : "weeks"} · {result.block.reduce((n, w) => n + w.length, 0)} days · {result.exercises} exercises
                </p>
                {result.problems.length ? (
                  <div className="mt-2 rounded-lg border border-warning bg-tintWarning p-3">
                    <p className="text-sm font-medium">
                      {result.problems.length} {result.problems.length === 1 ? "row" : "rows"} skipped, nothing guessed:
                    </p>
                    <ul className="mt-1 max-h-28 space-y-0.5 overflow-y-auto text-sm">
                      {result.problems.map((p) => (
                        <li key={p.row}>
                          <span className="tnum font-mono">Row {p.row}</span> · {p.reason}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                <div className="mt-3">
                  <p className="text-sm">
                    Exercise names: <span className="tnum font-mono">{exact}</span> of <span className="tnum font-mono">{names.length}</span> are in your library.
                  </p>
                  {names.some((n) => n.kind !== "exact") ? (
                    <ul className="mt-1.5 max-h-44 divide-y divide-line overflow-y-auto rounded-lg border border-line" aria-label="Names not in your library">
                      {names
                        .filter((n) => n.kind !== "exact")
                        .map((n) => {
                          const used = rename[n.name];
                          return (
                            <li key={n.name} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-sm">
                              <span className="font-medium">{n.name}</span>
                              {n.kind === "close" && n.suggestion ? (
                                used ? (
                                  <>
                                    <span className="text-success">→ {used}</span>
                                    <button type="button" className="ml-auto text-muted hover:underline" onClick={() => setRename((r) => Object.fromEntries(Object.entries(r).filter(([k]) => k !== n.name)))}>
                                      Keep as typed
                                    </button>
                                  </>
                                ) : (
                                  <>
                                    <span className="text-muted">close to {n.suggestion}</span>
                                    <button type="button" className="ml-auto font-medium text-brandInk hover:underline" onClick={() => setRename((r) => ({ ...r, [n.name]: n.suggestion as string }))}>
                                      Use {n.suggestion}
                                    </button>
                                  </>
                                )
                              ) : (
                                <span className="text-muted">new, kept as typed</span>
                              )}
                            </li>
                          );
                        })}
                    </ul>
                  ) : null}
                  {names.some((n) => n.kind === "close" && n.suggestion && !rename[n.name]) ? (
                    <button
                      type="button"
                      className="mt-1.5 text-sm font-medium text-brandInk hover:underline"
                      onClick={() => setRename(Object.fromEntries(names.filter((n) => n.kind === "close" && n.suggestion).map((n) => [n.name, n.suggestion as string])))}
                    >
                      Use every library match
                    </button>
                  ) : null}
                </div>
              </section>
            ) : null}

            {result && weeks > 0 ? (
              <section aria-labelledby="imp-4">
                <h3 id="imp-4" className="text-sm font-semibold">
                  4. Bring it in
                </h3>
                {weeksNow > 0 ? (
                  <fieldset className="mt-2 space-y-1.5">
                    <legend className="sr-only">Where the weeks go</legend>
                    <label className="flex items-center gap-2 text-base">
                      <input type="radio" name="imp-mode" checked={mode === "replace"} onChange={() => setMode("replace")} className="h-4 w-4 accent-[var(--brand)]" />
                      Replace the whole phase ({weeksNow} {weeksNow === 1 ? "week" : "weeks"} now)
                    </label>
                    <label className="flex items-center gap-2 text-base">
                      <input type="radio" name="imp-mode" checked={mode === "append"} onChange={() => setMode("append")} className="h-4 w-4 accent-[var(--brand)]" />
                      Add after week {weeksNow}
                    </label>
                  </fieldset>
                ) : null}
                {tooMany ? (
                  <p role="alert" className="mt-2 text-sm text-danger">
                    A phase has {MAX_WEEKS} weeks at most. Import fewer weeks, or replace instead of adding.
                  </p>
                ) : null}
              </section>
            ) : null}
          </>
        ) : null}

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line pt-4">
          <p className="mr-auto text-sm text-muted">Lands as a draft. Nothing reaches the client until you save.</p>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={!result || weeks === 0 || tooMany}
            onClick={() =>
              result &&
              onImport(
                result.block,
                mode,
                `Imported ${weeks} ${weeks === 1 ? "week" : "weeks"} and ${result.exercises} exercises from ${source}${result.problems.length ? `; ${result.problems.length} rows skipped` : ""}.`,
              )
            }
          >
            Import {weeks ? `${weeks} ${weeks === 1 ? "week" : "weeks"}` : ""}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

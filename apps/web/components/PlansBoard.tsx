"use client";

import { useEffect, useMemo, useRef, useState, type DragEvent as ReactDragEvent, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react";
import type { Plan, PlanDay, PlanExercise, PlanSet, PlanTemplate, SetType } from "@/lib/data";
import {
  PHASE_LABEL,
  PLAN_FILTER_LABELS,
  clockTime,
  cloneDays,
  isRestDay,
  moveItem,
  parseRpe,
  planNextAction,
  rpeLabel,
  sortPlans,
  weekSummary,
  type PlanChange,
  type PlanFilter,
} from "@/lib/domain";
import {
  CUSTOM_TEMPLATES_KEY,
  MAX_WEEKS,
  addWeek,
  blockDiff,
  blockOf,
  cellChanged,
  cellSummary,
  cloneBlock,
  copyOfPrevious,
  copyWeekTo,
  deleteWeek,
  duplicateWeek,
  editWeek,
  followers,
  moveAcrossDays,
  moveWeek,
  neighbourTrainingDay,
  parseCustomTemplates,
  parseSavedPlan,
  parseStoredBlock,
  planConflict,
  repeatWeek,
  sameBlock,
  type Block,
  type CustomTemplate,
  type SavedPlan,
} from "@/lib/blocks";
import { parseExerciseLines } from "@/lib/onboarding";
import { Avatar, Button, Card, Empty, Pills, inputClass } from "./ui";
import { Icon } from "./icons";
import { useOnline, useUnsavedGuard } from "./hooks";
import { Dialog } from "./controls";
import { DownloadPdfButton } from "./PlanPrint";
import { PLAN_PRINT_KEY, PLAN_SAVED_KEY } from "@/lib/print";
import { clashWarning, injuryClashes, type BuilderIntake } from "@/lib/intake";
import { IntakeLine } from "./IntakeLine";
import { ProgressionDialog } from "./ProgressionDialog";
import { ImportDialog } from "./ImportDialog";
import { SheetView } from "./SheetView";
import { blockToCsv } from "@/lib/sheet";

/** Saves text as a file. A byte-order mark makes Excel read the dashes and ₹ correctly. */
function downloadCsv(csv: string, name: string) {
  const url = URL.createObjectURL(new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
import { SET_TYPES, SET_TYPE_LABEL, groupInfo, groupRest, pairWithNext, rowsUniform, setsSummary, toRows, unpair, withRows, withoutRows, type GroupInfo } from "@/lib/sets";

type LibraryItem = { name: string; muscle: string; equipment: string; demo: boolean };

const STATUS: Record<Plan["status"], { label: string; pill: string }> = {
  none: { label: "Needs a plan", pill: "bg-tintBrand text-brandInk" },
  draft: { label: "Draft", pill: "bg-surface text-muted" },
  active: { label: "Active", pill: "bg-tintSuccess text-success" },
  ending: { label: "Ending", pill: "bg-tintWarning text-warning" },
};

const DRAFT_KEY = (id: string) => `arcwell.plan-draft.${id}`;
const SAVED_KEY = PLAN_SAVED_KEY;
/** Data type used when an exercise is dragged between day columns. */
const DRAG_TYPE = "application/x-arcwell-exercise";

type View = "columns" | "sheet" | "overview";

/**
 * Plans board and builder. The board lists every client by who needs planning first; the
 * builder edits a phase (block) week by week, as day columns. Edits autosave as a draft in this
 * browser and only count once saved; a saved plan is what the client sees in the Arcwell app.
 */
export function PlansBoard({
  plans,
  templates,
  library,
  initialClientId,
  intakes = {},
}: {
  /** Each client's intake, boiled down for the header. Missing when they haven't filled it. */
  intakes?: Record<string, BuilderIntake | null>;
  plans: Plan[];
  templates: PlanTemplate[];
  library: LibraryItem[];
  /** Opens this client's plan first, e.g. from "Edit plan" on a client profile. */
  initialClientId?: string;
}) {
  const online = useOnline();
  const [filter, setFilter] = useState<PlanFilter>("all");
  const list = useMemo(() => sortPlans(plans, filter), [plans, filter]);
  const [openId, setOpenId] = useState<string | null>(
    plans.some((p) => p.clientId === initialClientId) ? (initialClientId as string) : list[0]?.clientId ?? null,
  );
  const [saved, setSaved] = useState<Record<string, Block>>(() => Object.fromEntries(plans.map((p) => [p.clientId, blockOf(p)])));
  const [drafts, setDrafts] = useState<Record<string, Block>>({});
  /** The client's current week, when the coach restarted the phase here. */
  const [weekOverride, setWeekOverride] = useState<Record<string, number>>({});
  /** The week open in the builder, 0-based, per client. */
  const [openWeek, setOpenWeek] = useState<Record<string, number>>({});
  const [follow, setFollow] = useState(true);
  const [view, setView] = useState<View>("columns");
  const [status, setStatus] = useState<{ kind: "saved" | "failed" | "info"; text: string } | null>(null);
  const [showDiff, setShowDiff] = useState(false);
  const [dialog, setDialog] = useState<"clone" | "copyWeek" | "template" | "progression" | "import" | null>(null);
  const [custom, setCustom] = useState<CustomTemplate[]>([]);

  const open = plans.find((p) => p.clientId === openId);
  const base = open ? saved[open.clientId] ?? [] : [];
  const block = open ? drafts[open.clientId] ?? base : [];
  const dirty = open ? !sameBlock(block, base) : false;
  const anyDirty = plans.some((p) => drafts[p.clientId] && !sameBlock(drafts[p.clientId] as Block, saved[p.clientId] ?? []));
  useUnsavedGuard(anyDirty);

  const nowWeek = open ? Math.min(weekOverride[open.clientId] ?? open.week, Math.max(block.length, 1)) : 1;
  const wi = open ? Math.min(openWeek[open.clientId] ?? nowWeek - 1, Math.max(block.length - 1, 0)) : 0;
  const days = block[wi] ?? [];

  useEffect(() => {
    try {
      setCustom(parseCustomTemplates(window.localStorage.getItem(CUSTOM_TEMPLATES_KEY)));
    } catch {
      // Without storage the coach's own templates can't be kept; the built-in ones still show.
    }
  }, []);

  const storeTemplates = (next: CustomTemplate[]) => {
    setCustom(next);
    try {
      window.localStorage.setItem(CUSTOM_TEMPLATES_KEY, JSON.stringify(next));
    } catch {
      // Kept for this visit only.
    }
  };

  // Restore an autosaved draft for this client from the browser, if one is there.
  useEffect(() => {
    if (!open || drafts[open.clientId]) return;
    try {
      const raw = window.sessionStorage.getItem(DRAFT_KEY(open.clientId));
      const restored = raw ? parseStoredBlock(JSON.parse(raw), open.weeks) : null;
      if (restored) setDrafts((d) => ({ ...d, [open.clientId]: restored }));
    } catch {
      // Storage can be unavailable; the builder still works without the autosave.
    }
    setShowDiff(false);
    setStatus(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open?.clientId]);

  const setBlock = (next: Block) => {
    if (!open) return;
    setDrafts((d) => ({ ...d, [open.clientId]: next }));
    setStatus(null);
    try {
      window.sessionStorage.setItem(DRAFT_KEY(open.clientId), JSON.stringify(next));
    } catch {
      // See above.
    }
  };
  /** Edits the open week; later weeks that matched it follow, unless the coach turned that off. */
  const setDays = (next: PlanDay[]) => setBlock(editWeek(block, wi, next, follow));
  const goWeek = (i: number) => open && setOpenWeek((w) => ({ ...w, [open.clientId]: i }));

  // Saved plans are shared between this browser's tabs, standing in for the server, so the
  // same plan open twice shows a real conflict. Each client's revision is what this tab last
  // loaded or saved.
  const [revs, setRevs] = useState<Record<string, number>>({});
  const [conflict, setConflict] = useState<{ clientId: string; theirs: SavedPlan; changes: PlanChange[] } | null>(null);
  const live = useRef({ drafts, saved, openId });
  live.current = { drafts, saved, openId };

  const clearDraft = (clientId: string) => {
    setDrafts((d) => {
      const n = { ...d };
      delete n[clientId];
      return n;
    });
    try {
      window.sessionStorage.removeItem(DRAFT_KEY(clientId));
    } catch {
      // See above.
    }
  };

  /** Takes on a plan saved elsewhere as this tab's saved version. */
  const adopt = (clientId: string, plan: SavedPlan) => {
    setSaved((s) => ({ ...s, [clientId]: cloneBlock(plan.weeks) }));
    setRevs((r) => ({ ...r, [clientId]: plan.rev }));
  };

  useEffect(() => {
    const read = (p: Plan) => {
      try {
        return parseSavedPlan(window.localStorage.getItem(SAVED_KEY(p.clientId)), p.weeks);
      } catch {
        return null;
      }
    };
    for (const p of plans) {
      const s = read(p);
      if (s) adopt(p.clientId, s);
    }
    // A save in another tab updates this one, unless this tab has unsaved edits to that plan;
    // those meet the conflict check when they are saved.
    const onStorage = (e: StorageEvent) => {
      const p = plans.find((x) => e.key === SAVED_KEY(x.clientId));
      if (!p) return;
      const s = parseSavedPlan(e.newValue, p.weeks);
      const { drafts: d, saved: sv, openId: o } = live.current;
      const editing = d[p.clientId] && !sameBlock(d[p.clientId] as Block, sv[p.clientId] ?? []);
      if (!s || editing) return;
      adopt(p.clientId, s);
      if (p.clientId === o) setStatus({ kind: "info", text: "This plan was just saved in another tab. You're seeing that version." });
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Saves the open plan. Unless `overwrite`, a newer save elsewhere is shown first. */
  const save = (overwrite = false) => {
    if (!open) return;
    if (!online) {
      setStatus({ kind: "failed", text: "Couldn't save: you're offline. Your edits are kept here; save again when you're back online." });
      return;
    }
    let latest: SavedPlan | null = null;
    try {
      latest = parseSavedPlan(window.localStorage.getItem(SAVED_KEY(open.clientId)), open.weeks);
    } catch {
      // Without storage there is nothing to conflict with.
    }
    const baseRev = revs[open.clientId] ?? 0;
    const found = planConflict(baseRev, latest, block);
    if (found && !overwrite) {
      setConflict({ clientId: open.clientId, ...found });
      setStatus(null);
      return;
    }
    const next: SavedPlan = { rev: Math.max(baseRev, latest?.rev ?? 0) + 1, weeks: cloneBlock(block), savedAt: new Date().toISOString() };
    try {
      window.localStorage.setItem(SAVED_KEY(open.clientId), JSON.stringify(next));
    } catch {
      // The save still holds in this tab.
    }
    adopt(open.clientId, next);
    clearDraft(open.clientId);
    setConflict(null);
    setStatus({ kind: "saved", text: `Saved. ${open.clientName.split(" ")[0]}'s Arcwell app shows each week as it comes.` });
  };

  /** Drops this tab's edits and takes the version saved elsewhere. */
  const takeTheirs = () => {
    if (!conflict) return;
    adopt(conflict.clientId, conflict.theirs);
    clearDraft(conflict.clientId);
    setConflict(null);
    setStatus({ kind: "info", text: "Your edits were discarded. You're seeing the version saved in the other tab." });
  };

  const diff = useMemo(() => blockDiff(base, block), [base, block]);
  const exerciseTotal = days.reduce((n, d) => n + d.exercises.length, 0);
  const following = followers(block, wi);

  /** Moves an exercise to another day of the open week, then focuses it there. */
  const moveAcross = (fromDay: number, from: number, toDay: number, toIdx?: number) => {
    const next = moveAcrossDays(days, fromDay, from, toDay, toIdx);
    if (next === days) return;
    setDays(next);
    const at = toIdx ?? (next[toDay]?.exercises.length ?? 1) - 1;
    requestAnimationFrame(() => document.querySelectorAll<HTMLElement>(`[data-day="${toDay}"] [data-row]`)[at]?.focus());
  };

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-[320px_minmax(0,1fr)]">
      <div className="flex max-h-[calc(100vh-200px)] flex-col overflow-hidden rounded-xl border border-line bg-card shadow-sm">
        <div className="border-b border-line p-2">
          <Pills<PlanFilter>
            value={filter}
            onChange={setFilter}
            label="Filter plans"
            options={(Object.keys(PLAN_FILTER_LABELS) as PlanFilter[]).map((k) => ({ key: k, label: PLAN_FILTER_LABELS[k], count: sortPlans(plans, k).length }))}
          />
        </div>
        <ul className="min-h-0 flex-1 overflow-y-auto">
          {list.length === 0 ? <li className="px-4 py-6 text-center text-sm text-muted">Nobody in this filter.</li> : null}
          {list.map((p) => {
            const on = p.clientId === openId;
            const s = STATUS[p.status];
            const next = planNextAction(p);
            const unsaved = drafts[p.clientId] && !sameBlock(drafts[p.clientId] as Block, saved[p.clientId] ?? []);
            const total = (drafts[p.clientId] ?? saved[p.clientId] ?? []).length || p.weeks;
            return (
              <li key={p.clientId}>
                <button
                  onClick={() => setOpenId(p.clientId)}
                  aria-current={on ? "true" : undefined}
                  className={`relative flex w-full items-center gap-3 border-b border-line px-4 py-3 text-left transition-colors duration-[120ms] ease-quiet ${on ? "bg-tintBrand" : "hover:bg-surface"}`}
                >
                  {on ? <span className="absolute inset-y-0 left-0 w-1 bg-brand" aria-hidden /> : null}
                  <Avatar name={p.clientName} size={32} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      <span className="truncate text-base font-medium">{p.clientName}</span>
                      {unsaved ? <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-warning" title="Unsaved changes" aria-label="Unsaved changes" /> : null}
                    </span>
                    <span className={`block text-xs ${next.urgent ? "font-medium text-brandInk" : "text-muted"}`}>
                      {next.label}
                      {p.status !== "none" ? (
                        <span className="tnum whitespace-nowrap font-mono font-normal text-muted">
                          {" "}
                          · wk {Math.min(weekOverride[p.clientId] ?? p.week, total)}/{total}
                        </span>
                      ) : null}
                    </span>
                  </span>
                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${s.pill}`}>{s.label}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      {open ? (
        <div className="min-w-0 space-y-4">
          <Card className="flex flex-wrap items-center gap-4">
            <Avatar name={open.clientName} size={44} />
            <div className="min-w-0 flex-1">
              <p className="text-xl font-semibold tracking-[-0.015em]">{open.clientName}</p>
              <p className="tnum font-mono text-sm text-muted">
                {block.length === 0 ? "No phase yet" : `${block.length}-week phase · now in week ${nowWeek} · ${weekSummary(days)}`}
              </p>
              <IntakeLine
                clientId={open.clientId}
                info={intakes[open.clientId] ?? null}
                warning={clashWarning(injuryClashes(days, library, intakes[open.clientId]?.injuries ?? []))}
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className={`text-sm ${dirty ? "font-medium text-warning" : "text-muted"}`} role="status">
                {dirty ? "Unsaved changes · draft kept in this browser" : "All changes saved"}
              </span>
              {block.length > 0 ? (
                <>
                  <Button variant="secondary" onClick={() => setShowDiff((v) => !v)} disabled={!dirty}>
                    {showDiff ? "Hide what changed" : `What changed${dirty ? ` (${diff.length})` : ""}`}
                  </Button>
                  <Button variant="secondary" onClick={() => setDialog("clone")}>
                    Copy to another client…
                  </Button>
                  {planNextAction(open).label === "Start the next phase" ? (
                    <Button
                      variant="secondary"
                      onClick={() => {
                        setBlock(repeatWeek(block[block.length - 1] ?? [], block.length));
                        setWeekOverride((w) => ({ ...w, [open.clientId]: 1 }));
                        goWeek(0);
                        setStatus({ kind: "info", text: "The next phase starts from the last week of this one, at week 1. Adjust it, then save." });
                      }}
                    >
                      Start the next phase
                    </Button>
                  ) : null}
                </>
              ) : null}
              <DownloadPdfButton
                href={`/coach/plans/${open.clientId}/print`}
                label={block.length > 0 ? `PDF of week ${wi + 1}` : undefined}
                disabledReason={exerciseTotal === 0 ? "Add at least one exercise to this week to download it as a PDF." : undefined}
                onPrepare={() => {
                  // The print tab gets exactly the week on screen, and whether it is saved yet.
                  try {
                    window.sessionStorage.setItem(PLAN_PRINT_KEY(open.clientId), JSON.stringify({ days, week: wi + 1, weeks: block.length, unsaved: dirty }));
                  } catch {
                    // Without storage the print tab shows the saved plan.
                  }
                }}
              />
              <Button onClick={() => save()} disabled={!dirty}>
                Save plan
              </Button>
            </div>
          </Card>

          {status ? (
            <p
              role="status"
              className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-base ${
                status.kind === "failed" ? "border-danger bg-tintBrand text-danger" : status.kind === "saved" ? "border-success bg-tintSuccess text-success" : "border-line bg-surface text-ink"
              }`}
            >
              <span>{status.text}</span>
              {status.kind === "failed" ? (
                <Button variant="secondary" onClick={() => save()} className="py-1">
                  Retry
                </Button>
              ) : null}
            </p>
          ) : null}

          {conflict && conflict.clientId === open.clientId ? (
            <div className="rounded-xl border border-warning bg-card p-5 shadow-sm" role="alert" aria-labelledby="conflict-title">
              <h2 id="conflict-title" className="text-md font-semibold">
                This plan was saved somewhere else
              </h2>
              <p className="mt-1 text-base text-muted">
                Someone saved {open.clientName.split(" ")[0]}&apos;s plan in another tab at <span className="tnum font-mono">{clockTime(conflict.theirs.savedAt)}</span>, after you started
                editing. Saving yours would make these changes to that version:
              </p>
              <ChangeList changes={conflict.changes} />
              <div className="mt-4 flex flex-wrap gap-2">
                <Button onClick={() => save(true)}>Save mine anyway</Button>
                <Button variant="secondary" onClick={takeTheirs}>
                  Use their version
                </Button>
                <Button variant="quiet" onClick={() => setConflict(null)}>
                  Keep editing
                </Button>
              </div>
            </div>
          ) : null}

          {showDiff && dirty ? <DiffPanel changes={diff} /> : null}

          {block.length === 0 ? (
            <StartOptions
              templates={templates}
              custom={custom}
              onDeleteCustom={(id) => storeTemplates(custom.filter((t) => t.id !== id))}
              plans={plans.filter((p) => p.clientId !== open.clientId && (saved[p.clientId]?.length ?? 0) > 0)}
              onStart={(weeks) => {
                setBlock(weeks.length > 1 ? cloneBlock(weeks) : repeatWeek(weeks[0] ?? [], open.weeks));
                goWeek(0);
              }}
              savedFor={(id) => saved[id] ?? []}
              onImport={() => setDialog("import")}
            />
          ) : (
            <>
              <WeekBar
                block={block}
                index={wi}
                nowWeek={nowWeek}
                follow={follow}
                following={following}
                onFollow={setFollow}
                onGo={goWeek}
                view={view}
                onView={setView}
                onAction={(a) => {
                  if (a === "duplicate") {
                    setBlock(duplicateWeek(block, wi));
                    goWeek(wi + 1);
                  } else if (a === "add") {
                    setBlock(addWeek(block));
                    goWeek(block.length);
                  } else if (a === "earlier" || a === "later") {
                    const by = a === "earlier" ? -1 : 1;
                    setBlock(moveWeek(block, wi, by));
                    goWeek(wi + by);
                  } else if (a === "delete") {
                    setBlock(deleteWeek(block, wi));
                    goWeek(Math.max(0, wi - 1));
                    setStatus({ kind: "info", text: `Week ${wi + 1} was removed. What changed lists it until you save; leave without saving to undo.` });
                  } else if (a === "csv") {
                    downloadCsv(blockToCsv(block), `${open.clientName} plan.csv`);
                    setStatus({ kind: "info", text: `Downloaded all ${block.length} weeks as CSV. It opens in Excel and Google Sheets, and imports back here.` });
                  } else setDialog(a);
                }}
              />

              {view === "sheet" ? (
                <SheetView key={`${open.clientId}-${wi}`} days={days} onChange={setDays} />
              ) : view === "overview" ? (
                <WeekOverview
                  block={block}
                  index={wi}
                  nowWeek={nowWeek}
                  onOpen={(w, d) => {
                    goWeek(w);
                    setView("columns");
                    requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-day="${d}"] input`)?.focus());
                  }}
                />
              ) : (
                <>
                  <div className="overflow-x-auto pb-2">
                    <div className="grid auto-cols-[minmax(340px,1fr)] grid-flow-col gap-4">
                      {days.map((day, di) => (
                        <DayColumn
                          key={`${open.clientId}-${wi}-${di}`}
                          day={day}
                          dayIndex={di}
                          library={library}
                          canRemove={days.length > 1}
                          onChange={(d) => setDays(days.map((x, k) => (k === di ? d : x)))}
                          onRemove={() => setDays(days.filter((_, k) => k !== di))}
                          onMoveAcross={moveAcross}
                          neighbour={(by) => neighbourTrainingDay(days, di, by)}
                        />
                      ))}
                      {days.length < 7 ? (
                        <div className="flex w-[200px] flex-col gap-3">
                          <button
                            type="button"
                            onClick={() => setDays([...days, { name: `Day ${days.filter((d) => !isRestDay(d)).length + 1}`, exercises: [] }])}
                            className="flex min-h-[140px] flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-strong text-muted transition-colors duration-[120ms] ease-quiet hover:border-brand hover:text-brandInk"
                          >
                            <Icon name="plus" size={18} /> Add a training day
                          </button>
                          <button
                            type="button"
                            onClick={() => setDays([...days, { name: "Rest", kind: "rest", exercises: [] }])}
                            className="flex min-h-[72px] items-center justify-center gap-2 rounded-xl border border-dashed border-line text-muted transition-colors duration-[120ms] ease-quiet hover:border-recovery hover:text-recovery"
                          >
                            <Icon name="plus" size={16} /> Add a rest day
                          </button>
                        </div>
                      ) : null}
                    </div>
                  </div>
                  <p className="text-sm text-muted">
                    Drag rows to reorder them or move them to another day (Alt and the arrow keys do the same). Type “Back squat 4x5 3m RPE 8”, paste rows from a sheet, or add from the
                    library. Lay out all seven days, rest days included, and the Arcwell app follows that week.
                  </p>
                </>
              )}
            </>
          )}
        </div>
      ) : (
        <Empty title="Pick a client" body="Choose a client on the left to open their plan." />
      )}

      {dialog === "clone" && open ? (
        <CloneDialog
          from={open.clientName}
          weeks={block.length}
          targets={plans.filter((p) => p.clientId !== open.clientId)}
          onClose={() => setDialog(null)}
          onClone={(target) => {
            setDrafts((d) => ({ ...d, [target.clientId]: cloneBlock(block) }));
            setDialog(null);
            setStatus({ kind: "info", text: `Copied to ${target.clientName} as an unsaved draft. Open their plan to review and save it.` });
          }}
        />
      ) : null}
      {dialog === "copyWeek" && open ? (
        <CopyWeekDialog
          weeks={block.length}
          from={wi}
          onClose={() => setDialog(null)}
          onCopy={(targets) => {
            setBlock(copyWeekTo(block, wi, targets));
            setDialog(null);
            setStatus({ kind: "info", text: `Week ${wi + 1} copied to ${targets.length === 1 ? "week" : "weeks"} ${targets.map((t) => t + 1).join(", ")}.` });
          }}
        />
      ) : null}
      {dialog === "progression" && open ? (
        <ProgressionDialog
          block={block}
          start={wi}
          onClose={() => setDialog(null)}
          onApply={(next, summary) => {
            setBlock(next);
            setDialog(null);
            setShowDiff(true);
            setStatus({ kind: "info", text: `${summary} Nothing reaches the client until you save.` });
          }}
        />
      ) : null}
      {dialog === "import" && open ? (
        <ImportDialog
          library={library.map((l) => l.name)}
          weeksNow={block.length}
          onClose={() => setDialog(null)}
          onImport={(weeks, mode, summary) => {
            setBlock(mode === "append" ? [...block, ...cloneBlock(weeks)] : cloneBlock(weeks));
            goWeek(mode === "append" ? block.length : 0);
            setDialog(null);
            setShowDiff(block.length > 0);
            setStatus({ kind: "info", text: `${summary} Check it, then save.` });
          }}
        />
      ) : null}
      {dialog === "template" && open ? (
        <SaveTemplateDialog
          week={wi + 1}
          weeks={block.length}
          onClose={() => setDialog(null)}
          onSave={(name, whole) => {
            const t: CustomTemplate = { id: `t${Date.now().toString(36)}`, name, savedAt: new Date().toISOString(), weeks: whole ? cloneBlock(block) : [cloneDays(days)] };
            storeTemplates([t, ...custom]);
            setDialog(null);
            setStatus({ kind: "info", text: `Saved “${name}” to your templates. It shows when you start a new plan.` });
          }}
        />
      ) : null}
    </div>
  );
}

type WeekAction = "duplicate" | "add" | "earlier" | "later" | "delete" | "copyWeek" | "template" | "progression" | "import" | "csv";

/** The weeks of the phase, the open one, and what can be done to it. */
function WeekBar({
  block,
  index,
  nowWeek,
  follow,
  following,
  onFollow,
  onGo,
  view,
  onView,
  onAction,
}: {
  block: Block;
  index: number;
  nowWeek: number;
  follow: boolean;
  following: number;
  onFollow: (v: boolean) => void;
  onGo: (i: number) => void;
  view: View;
  onView: (v: View) => void;
  onAction: (a: WeekAction) => void;
}) {
  const stripRef = useRef<HTMLDivElement>(null);
  const keyMove = (e: ReactKeyboardEvent, i: number) => {
    const by = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!by) return;
    e.preventDefault();
    const j = (i + by + block.length) % block.length;
    onGo(j);
    requestAnimationFrame(() => stripRef.current?.querySelectorAll<HTMLElement>("button[data-week]")[j]?.focus());
  };
  return (
    <Card className="space-y-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm font-semibold">
          Weeks <span className="tnum font-mono font-normal text-muted">{block.length}</span>
        </p>
        <Pills<View>
          value={view}
          onChange={onView}
          label="How to show the phase"
          options={[
            { key: "columns", label: "Columns" },
            { key: "sheet", label: "Sheet" },
            { key: "overview", label: "All weeks" },
          ]}
        />
      </div>
      <div>
        <div ref={stripRef} className="flex min-w-0 flex-1 flex-wrap gap-1.5" role="group" aria-label="Weeks of this phase">
          {block.map((_, i) => {
            const on = i === index;
            const copy = copyOfPrevious(block, i);
            const now = i + 1 === nowWeek;
            return (
              <button
                key={i}
                type="button"
                data-week
                aria-pressed={on}
                tabIndex={on ? 0 : -1}
                onClick={() => onGo(i)}
                onKeyDown={(e) => keyMove(e, i)}
                aria-label={`Week ${i + 1}${now ? ", the client's current week" : ""}${copy ? `, same as week ${i}` : ""}`}
                className={`relative flex min-h-11 min-w-[52px] shrink-0 flex-col items-center justify-center rounded-lg border px-2.5 py-1 transition-colors duration-[120ms] ease-quiet ${
                  on ? "border-ink bg-ink text-card" : "border-line bg-card text-ink hover:border-strong"
                }`}
              >
                <span className="tnum font-mono text-sm font-semibold">W{i + 1}</span>
                <span className={`text-2xs ${on ? "text-card opacity-80" : "text-muted"}`}>{now ? "Now" : copy ? "= prev" : " "}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => onAction("add")}
            disabled={block.length >= MAX_WEEKS}
            className="flex min-h-11 shrink-0 items-center gap-1 rounded-lg border border-dashed border-strong px-3 text-sm text-muted hover:border-brand hover:text-brandInk disabled:opacity-50"
            title={block.length >= MAX_WEEKS ? `A phase has ${MAX_WEEKS} weeks at most.` : "Adds a copy of the last week"}
          >
            <Icon name="plus" size={14} /> Week
          </button>
        </div>

      </div>
      <div className="grid grid-cols-1 gap-3 border-t border-line pt-3 lg:grid-cols-2">
        <div role="group" aria-label={`Week ${index + 1}`} className="min-w-0">
          <p className="text-xs font-medium text-muted">Week {index + 1}</p>
          <div className="mt-1 flex flex-wrap items-center gap-0.5">
            <WeekAction onClick={() => onAction("duplicate")} disabled={block.length >= MAX_WEEKS}>
              Duplicate
            </WeekAction>
            <WeekAction onClick={() => onAction("copyWeek")} disabled={block.length < 2}>
              Copy to weeks…
            </WeekAction>
            <WeekAction onClick={() => onAction("earlier")} disabled={index === 0} aria-label={`Move week ${index + 1} earlier`}>
              <Icon name="chevron" size={14} className="rotate-180" />
            </WeekAction>
            <WeekAction onClick={() => onAction("later")} disabled={index >= block.length - 1} aria-label={`Move week ${index + 1} later`}>
              <Icon name="chevron" size={14} />
            </WeekAction>
            <WeekAction danger onClick={() => onAction("delete")} disabled={block.length <= 1} aria-label={`Delete week ${index + 1}`}>
              Delete
            </WeekAction>
          </div>
          <label className="mt-1.5 flex items-center gap-2 px-2.5 text-sm text-muted">
            <input type="checkbox" checked={follow} onChange={(e) => onFollow(e.target.checked)} className="h-4 w-4 accent-[var(--brand)]" />
            <span>
              Edits also change later weeks that match this one
              {follow && following > 0 ? <span className="tnum font-mono"> ({following})</span> : null}
            </span>
          </label>
        </div>
        <div role="group" aria-label="The whole phase" className="min-w-0">
          <p className="text-xs font-medium text-muted">Whole phase</p>
          <div className="mt-1 flex flex-wrap items-center gap-0.5">
            <WeekAction onClick={() => onAction("progression")} disabled={block.length < 2}>
              Apply a progression…
            </WeekAction>
            <WeekAction onClick={() => onAction("import")}>Import from a sheet…</WeekAction>
            <WeekAction onClick={() => onAction("csv")}>Download as CSV</WeekAction>
            <WeekAction onClick={() => onAction("template")}>Save as template…</WeekAction>
          </div>
        </div>
      </div>
    </Card>
  );
}

/** A small text button for the open week. */
function WeekAction({ children, onClick, disabled, danger, ...rest }: { children: ReactNode; onClick: () => void; disabled?: boolean; danger?: boolean; "aria-label"?: string }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} {...rest} title={rest["aria-label"]}
      className={`inline-flex min-h-9 items-center rounded-md px-2.5 text-sm font-medium transition-colors duration-[120ms] ease-quiet hover:bg-surface disabled:pointer-events-none disabled:opacity-40 ${danger ? "text-danger" : "text-muted hover:text-ink"}`}>
      {children}
    </button>
  );
}

/** Every week of the phase in one table: weeks down, days across. */
function WeekOverview({ block, index, nowWeek, onOpen }: { block: Block; index: number; nowWeek: number; onOpen: (week: number, day: number) => void }) {
  const cols = Math.max(...block.map((w) => w.length), 1);
  return (
    <Card className="overflow-x-auto p-0">
      <table className="w-full min-w-[640px] border-collapse text-sm">
        <caption className="px-4 pt-3 text-left text-sm text-muted">
          Each cell is one day. <span className="font-medium text-warning">●</span> marks a day that changed from the week before. Pick a cell to open it.
        </caption>
        <thead>
          <tr className="border-b border-line text-left text-xs text-muted">
            <th scope="col" className="w-24 px-4 py-2 font-medium">
              Week
            </th>
            {Array.from({ length: cols }, (_, d) => (
              <th key={d} scope="col" className="px-2 py-2 font-medium">
                {block[index]?.[d]?.name ?? `Day ${d + 1}`}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {block.map((week, w) => (
            <tr key={w} className={`border-b border-line last:border-0 ${w === index ? "bg-tintBrand" : ""}`}>
              <th scope="row" className="px-4 py-2 text-left font-mono text-sm font-semibold">
                W{w + 1}
                {w + 1 === nowWeek ? <span className="ml-1.5 rounded-full bg-tintSuccess px-1.5 py-0.5 font-sans text-2xs font-medium text-success">Now</span> : null}
              </th>
              {Array.from({ length: cols }, (_, d) => {
                const day = week[d];
                const changed = cellChanged(block, w, d);
                return (
                  <td key={d} className="px-1 py-1">
                    {day ? (
                      <button
                        type="button"
                        onClick={() => onOpen(w, d)}
                        aria-label={`Week ${w + 1}, ${day.name}: ${cellSummary(day)}${changed ? ", changed from the week before" : ""}`}
                        className={`flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-left transition-colors duration-[120ms] ease-quiet hover:bg-surface ${isRestDay(day) ? "text-recovery" : ""}`}
                      >
                        {changed ? <span className="text-warning" aria-hidden>●</span> : null}
                        <span className="tnum font-mono">{cellSummary(day)}</span>
                      </button>
                    ) : (
                      <span className="px-2 text-faint">—</span>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

function DayColumn({
  day,
  dayIndex,
  library,
  canRemove,
  onChange,
  onRemove,
  onMoveAcross,
  neighbour,
}: {
  day: PlanDay;
  dayIndex: number;
  library: LibraryItem[];
  canRemove: boolean;
  onChange: (d: PlanDay) => void;
  onRemove: () => void;
  /** Moves exercise `from` of day `fromDay` to day `toDay`, at `toIdx` or the end. A drop passes the source day; a key press passes this one. */
  onMoveAcross: (fromDay: number, from: number, toDay: number, toIdx?: number) => void;
  /** The nearest training day before (-1) or after (1) this one, or null. */
  neighbour: (by: -1 | 1) => number | null;
}) {
  const [line, setLine] = useState("");
  const [errors, setErrors] = useState<string[]>([]);
  const [picker, setPicker] = useState(false);
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState<number | null>(null);
  const id = `day-${day.name.replace(/\W+/g, "-")}`;
  const rowsRef = useRef<HTMLUListElement>(null);

  const add = (text: string) => {
    const { exercises, errors: errs } = parseExerciseLines(text);
    if (exercises.length) onChange({ ...day, exercises: [...day.exercises, ...exercises] });
    setErrors(errs);
    if (!errs.length) setLine("");
  };

  const groups = groupInfo(day.exercises);
  const setEx = (i: number, patch: Partial<PlanDay["exercises"][number]>) =>
    onChange({ ...day, exercises: day.exercises.map((e, k) => (k === i ? { ...e, ...patch } : e)) });

  const reorder = (from: number, to: number) => {
    onChange({ ...day, exercises: moveItem(day.exercises, from, to) });
    requestAnimationFrame(() => rowsRef.current?.querySelectorAll<HTMLElement>("[data-row]")[to]?.focus());
  };

  /** A row dropped here: from this day it reorders, from another day it moves across. */
  const dropAt = (ev: ReactDragEvent, to?: number) => {
    ev.preventDefault();
    let src: { day: number; i: number } | null = null;
    try {
      src = JSON.parse(ev.dataTransfer.getData(DRAG_TYPE)) as { day: number; i: number };
    } catch {
      src = null;
    }
    setDragFrom(null);
    setDragOver(null);
    if (!src || typeof src.day !== "number" || typeof src.i !== "number") return;
    if (src.day === dayIndex) reorder(src.i, to ?? day.exercises.length - 1);
    else onMoveAcross(src.day, src.i, dayIndex, to);
  };

  if (isRestDay(day)) {
    return (
      <div data-day={dayIndex} className="grid">
      <Card className="flex flex-col border-dashed bg-surface p-0">
        <div className="flex items-center gap-2 border-b border-line px-4 py-3">
          <label htmlFor={`${id}-name`} className="sr-only">
            Day name
          </label>
          <input
            id={`${id}-name`}
            value={day.name}
            onChange={(e) => onChange({ ...day, name: e.target.value })}
            className="min-w-0 flex-1 rounded-md border border-transparent bg-transparent px-1.5 py-0.5 text-md font-semibold outline-none transition-colors duration-[120ms] ease-quiet hover:border-line focus:border-brand"
          />
          <span className="shrink-0 rounded-full bg-tintInfo px-2 py-0.5 text-xs font-medium text-recovery">Rest day</span>
          {canRemove ? (
            <button type="button" onClick={onRemove} aria-label={`Remove ${day.name}`} className="-my-2 grid h-10 w-10 shrink-0 place-items-center rounded-md text-faint hover:bg-card hover:text-ink">
              <Icon name="close" size={14} />
            </button>
          ) : null}
        </div>
        <div className="flex flex-1 flex-col gap-3 p-4">
          <label className="block">
            <span className="block text-sm font-medium">What to do instead</span>
            <span className="block text-xs text-muted">Shows in the Arcwell app on this day. Leave empty for full rest.</span>
            <textarea
              value={day.note ?? ""}
              onChange={(e) => onChange({ ...day, note: e.target.value || undefined })}
              rows={3}
              placeholder="30-minute walk and 10 minutes of mobility"
              className={`${inputClass} mt-1.5 h-auto py-2`}
            />
          </label>
          <Button variant="quiet" className="mt-auto self-start" onClick={() => onChange({ name: "Training day", exercises: [], note: day.note })}>
            Make it a training day
          </Button>
        </div>
      </Card>
      </div>
    );
  }

  return (
    <div
      data-day={dayIndex}
      className="grid"
      onDragOver={(ev) => {
        if (ev.dataTransfer.types.includes(DRAG_TYPE)) ev.preventDefault();
      }}
      onDrop={(ev) => dropAt(ev)}
    >
    <Card className="flex flex-col p-0">
      <div className="flex items-center gap-2 border-b border-line px-4 py-3">
        <label htmlFor={`${id}-name`} className="sr-only">
          Day name
        </label>
        <input
          id={`${id}-name`}
          value={day.name}
          onChange={(e) => onChange({ ...day, name: e.target.value })}
          className="min-w-0 flex-1 rounded-md border border-transparent px-1.5 py-0.5 text-md font-semibold outline-none transition-colors duration-[120ms] ease-quiet hover:border-line focus:border-brand"
        />
        <span className="tnum font-mono text-xs text-muted">{day.exercises.length}</span>
        {canRemove ? (
          <button type="button" onClick={onRemove} aria-label={`Remove ${day.name}`} className="-my-2 grid h-10 w-10 shrink-0 place-items-center rounded-md text-faint hover:bg-surface hover:text-ink">
            <Icon name="close" size={14} />
          </button>
        ) : null}
      </div>

      <DayNote note={day.note} onChange={(note) => onChange({ ...day, note })} />

      {day.exercises.length === 0 ? (
        <div className="m-3 rounded-lg border border-dashed border-line px-3 py-5 text-center text-sm text-muted">
          <p>No exercises yet. Type one below or add from the library.</p>
          <button type="button" className="mt-2 font-medium text-recovery hover:underline" onClick={() => onChange({ name: "Rest", kind: "rest", exercises: [], note: day.note })}>
            Make it a rest day
          </button>
        </div>
      ) : (
        <ul ref={rowsRef} className="divide-y divide-line">
          {day.exercises.map((e, i) => (
            <li
              key={`${e.name}-${i}`}
              data-row
              tabIndex={0}
              draggable
              aria-label={`${e.name}, position ${i + 1} of ${day.exercises.length} in ${day.name}. Alt and up or down arrow to reorder, Alt and left or right arrow to move to another day.`}
              onDragStart={(ev) => {
                setDragFrom(i);
                ev.dataTransfer.effectAllowed = "move";
                ev.dataTransfer.setData(DRAG_TYPE, JSON.stringify({ day: dayIndex, i }));
              }}
              onDragOver={(ev) => {
                ev.preventDefault();
                setDragOver(i);
              }}
              onDragLeave={() => setDragOver((o) => (o === i ? null : o))}
              onDragEnd={() => {
                setDragFrom(null);
                setDragOver(null);
              }}
              onDrop={(ev) => {
                ev.stopPropagation();
                dropAt(ev, i);
              }}
              onKeyDown={(ev) => {
                if (ev.target !== ev.currentTarget || !ev.altKey) return;
                if (ev.key === "ArrowUp") {
                  ev.preventDefault();
                  reorder(i, i - 1);
                } else if (ev.key === "ArrowDown") {
                  ev.preventDefault();
                  reorder(i, i + 1);
                } else if (ev.key === "ArrowLeft" || ev.key === "ArrowRight") {
                  ev.preventDefault();
                  const to = neighbour(ev.key === "ArrowLeft" ? -1 : 1);
                  if (to !== null) onMoveAcross(dayIndex, i, to);
                }
              }}
              className={`group px-3 py-2.5 outline-none ${groups[i] ? "shadow-[inset_3px_0_0_var(--brand)]" : ""} transition-colors duration-[120ms] ease-quiet focus-visible:bg-tintBrand ${dragOver === i && dragFrom !== i ? "bg-tintBrand" : ""} ${dragFrom === i ? "opacity-50" : ""}`}
            >
              <div className="flex items-center gap-2">
                <span className="cursor-grab text-faint" aria-hidden>
                  <svg width="10" height="14" viewBox="0 0 10 14" fill="currentColor">
                    <circle cx="2" cy="2" r="1.3" />
                    <circle cx="8" cy="2" r="1.3" />
                    <circle cx="2" cy="7" r="1.3" />
                    <circle cx="8" cy="7" r="1.3" />
                    <circle cx="2" cy="12" r="1.3" />
                    <circle cx="8" cy="12" r="1.3" />
                  </svg>
                </span>
                {groups[i] ? (
                  <span className="tnum shrink-0 rounded bg-tintBrand px-1.5 py-0.5 font-mono text-xs font-semibold text-brandInk" title={`${groups[i]!.kind} ${groups[i]!.letter}`}>
                    {groups[i]!.letter}
                    {groups[i]!.position}
                    <span className="sr-only">, {groups[i]!.kind.toLowerCase()} {groups[i]!.letter}, exercise {groups[i]!.position} of {groups[i]!.size}</span>
                  </span>
                ) : null}
                <span className="min-w-0 flex-1 truncate text-base font-medium">{e.name}</span>
                <label className="shrink-0">
                  <span className="sr-only">Part of the session for {e.name}</span>
                  <select
                    value={e.phase ?? "main"}
                    onChange={(ev) => setEx(i, { phase: ev.target.value === "main" ? undefined : (ev.target.value as "primer" | "finisher") })}
                    className={`rounded-md border px-1.5 py-0.5 text-xs outline-none focus:border-brand ${e.phase ? "border-line bg-surface font-medium text-ink" : "border-transparent bg-transparent text-muted hover:border-line"}`}
                  >
                    {(["primer", "main", "finisher"] as const).map((k) => (
                      <option key={k} value={k}>
                        {PHASE_LABEL[k]}
                      </option>
                    ))}
                  </select>
                </label>
                <button type="button" onClick={() => onChange({ ...day, exercises: day.exercises.filter((_, k) => k !== i) })} aria-label={`Remove ${e.name}`} className="-my-2 grid h-10 w-10 shrink-0 place-items-center rounded-md text-faint transition-opacity duration-[120ms] ease-quiet hover:bg-surface hover:text-ink focus:opacity-100 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:group-focus-within:opacity-100">
                  <Icon name="close" size={13} />
                </button>
              </div>
              <ExerciseBody
                e={e}
                info={groups[i] ?? null}
                nextLabel={groups[i] ? `${groups[i]!.letter}${groups[i]!.position + 1}` : null}
                canPair={i < day.exercises.length - 1 && !(groups[i] && groups[i]!.position < groups[i]!.size)}
                onChange={(next) => onChange({ ...day, exercises: day.exercises.map((x, k) => (k === i ? next : x)) })}
                onPair={() => onChange({ ...day, exercises: pairWithNext(day.exercises, i) })}
                onUnpair={() => onChange({ ...day, exercises: unpair(day.exercises, i) })}
              />
            </li>
          ))}
        </ul>
      )}

      <form
        className="mt-auto flex gap-2 border-t border-line p-3"
        onSubmit={(ev) => {
          ev.preventDefault();
          add(line);
        }}
      >
        <label htmlFor={id} className="sr-only">
          Add an exercise to {day.name}
        </label>
        <input
          id={id}
          value={line}
          onChange={(ev) => setLine(ev.target.value)}
          onPaste={(ev) => {
            const text = ev.clipboardData.getData("text");
            if (/\r?\n/.test(text.trim())) {
              ev.preventDefault();
              add(text);
            }
          }}
          placeholder="Bench press 3x8-10 90s"
          aria-invalid={errors.length ? true : undefined}
          aria-describedby={errors.length ? `${id}-errors` : undefined}
          className={`${inputClass} h-9 min-w-0`}
        />
        <Button variant="secondary" type="submit" className="w-10 shrink-0 px-0">
          <Icon name="plus" size={14} />
          <span className="sr-only">Add</span>
        </Button>
        <Button variant="secondary" onClick={() => setPicker(true)} className="w-10 shrink-0 px-0">
          <Icon name="dumbbell" size={14} />
          <span className="sr-only">Add from library</span>
        </Button>
      </form>
      {errors.length ? (
        <ul id={`${id}-errors`} className="space-y-0.5 px-4 pb-3 text-sm text-danger" role="alert">
          {errors.map((er, k) => (
            <li key={k}>{er}</li>
          ))}
        </ul>
      ) : null}

      {picker ? (
        <LibraryPicker
          library={library}
          dayName={day.name}
          onClose={() => setPicker(false)}
          onPick={(names) => {
            onChange({ ...day, exercises: [...day.exercises, ...names.map((name) => ({ name, sets: 3, reps: "8-12", restSec: 90 }))] });
            setPicker(false);
          }}
        />
      ) : null}
    </Card>
    </div>
  );
}

/**
 * The numbers of one exercise: one line (sets, reps, rest, load, RPE), or set by set with a
 * type per set. Pairing with the next exercise makes a superset or giant set.
 */
function ExerciseBody({
  e,
  info,
  nextLabel,
  canPair,
  onChange,
  onPair,
  onUnpair,
}: {
  e: PlanExercise;
  info: GroupInfo | null;
  /** "A2" when this exercise leads into another in its group. */
  nextLabel: string | null;
  canPair: boolean;
  onChange: (next: PlanExercise) => void;
  onPair: () => void;
  onUnpair: () => void;
}) {
  const [asking, setAsking] = useState(false);
  const set = (patch: Partial<PlanExercise>) => onChange({ ...e, ...patch });
  const rows = e.setRows;
  const setRow = (k: number, patch: Partial<PlanSet>) => rows && onChange(withRows(e, rows.map((r, j) => (j === k ? { ...r, ...patch } : r))));
  const rest = groupRest(info);
  const restField =
    rest === "none" ? (
      <p className="self-end pb-1 text-2xs leading-tight text-muted">No rest, go to {nextLabel}</p>
    ) : (
      <SmallField
        label={rest === "round" ? "Rest after round (s)" : "Rest (s)"}
        value={String(e.restSec)}
        onChange={(v) => set({ restSec: Math.max(0, Math.min(900, Number(v.replace(/\D/g, "")) || e.restSec)) })}
        hint="seconds"
      />
    );
  const rpeField = (value: [number, number] | undefined, onRpe: (r: [number, number] | undefined) => void, label = "RPE", row?: string) => (
    <SmallField
      bare={!!row}
      label={label}
      value={value ? rpeLabel(value).replace("RPE ", "") : ""}
      placeholder="7-8"
      hint={row ? `${row}, target effort 1 to 10` : "target effort, 1 to 10"}
      validate={(v) => (parseRpe(v) === null ? "Use 1 to 10, like 8 or 7-8" : null)}
      onChange={(v) => {
        const r = parseRpe(v);
        if (r !== null) onRpe(r);
      }}
    />
  );

  return (
    <div className="pl-[18px]">
      {rows ? (
        <div className="mt-1.5 space-y-1">
          <p className="tnum font-mono text-xs text-muted">{setsSummary(rows)}</p>
          <div className="grid grid-cols-[16px_76px_44px_minmax(0,1fr)_40px_24px] gap-1.5 text-2xs text-faint" aria-hidden>
            <span>#</span>
            <span>Type</span>
            <span>Reps</span>
            <span>Load</span>
            <span>RPE</span>
            <span />
          </div>
          <ol className="space-y-1" aria-label={`Sets of ${e.name}`}>
            {rows.map((r, k) => (
              <li key={k} className="grid grid-cols-[16px_76px_44px_minmax(0,1fr)_40px_24px] items-center gap-1.5">
                <span className="tnum font-mono text-2xs text-faint">{k + 1}</span>
                <select
                  value={r.type ?? "working"}
                  onChange={(ev) => setRow(k, { type: ev.target.value as SetType })}
                  aria-label={`Set ${k + 1} type`}
                  className="w-full min-w-0 rounded-md border border-line bg-card px-0.5 py-1 text-xs outline-none focus:border-brand"
                >
                  {SET_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {SET_TYPE_LABEL[t]}
                    </option>
                  ))}
                </select>
                <SmallField bare label="Reps" value={r.type === "amrap" ? "AMRAP" : r.reps} onChange={(v) => setRow(k, { reps: v })} hint={`set ${k + 1}`} />
                <SmallField bare label="Load" value={r.load ?? ""} onChange={(v) => setRow(k, { load: v || undefined })} placeholder="60 kg" hint={`set ${k + 1}`} />
                {rpeField(r.rpe, (rpe) => setRow(k, { rpe }), "RPE", `set ${k + 1}`)}
                <button
                  type="button"
                  onClick={() => (rows.length > 1 ? onChange(withRows(e, rows.filter((_, j) => j !== k))) : undefined)}
                  disabled={rows.length <= 1}
                  aria-label={`Remove set ${k + 1} of ${e.name}`}
                  className="grid h-8 w-6 place-items-center rounded-md text-faint hover:bg-surface hover:text-ink disabled:opacity-30"
                >
                  <Icon name="close" size={12} />
                </button>
              </li>
            ))}
          </ol>
          <div className="w-[104px] pt-1">{restField}</div>
          <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs">
            <button type="button" disabled={rows.length >= 20} onClick={() => onChange(withRows(e, [...rows, { ...(rows[rows.length - 1] ?? { reps: e.reps }) }]))} className="font-medium text-brandInk hover:underline disabled:opacity-40">
              + Add a set
            </button>
            <button
              type="button"
              onClick={() => (rowsUniform(rows) ? onChange(withoutRows(e)) : setAsking(true))}
              className="font-medium text-muted hover:text-ink hover:underline"
            >
              Back to one line
            </button>
          </div>
          {asking ? (
            <div role="alert" className="rounded-md border border-warning bg-tintWarning px-2.5 py-2 text-xs text-ink">
              <p>These sets differ. One line uses set 1&apos;s numbers for all {rows.length} sets.</p>
              <div className="mt-1.5 flex gap-3">
                <button
                  type="button"
                  className="font-semibold text-ink hover:underline"
                  onClick={() => {
                    setAsking(false);
                    onChange(withoutRows(e));
                  }}
                >
                  Use one line
                </button>
                <button type="button" className="font-medium text-muted hover:underline" onClick={() => setAsking(false)}>
                  Keep the sets
                </button>
              </div>
            </div>
          ) : null}
        </div>
      ) : (
        <div className="mt-1.5 grid grid-cols-[44px_64px_56px_minmax(0,1fr)_56px] gap-1.5">
          <SmallField label="Sets" value={String(e.sets)} onChange={(v) => set({ sets: Math.max(1, Math.min(20, Number(v.replace(/\D/g, "")) || 1)) })} />
          <SmallField label="Reps" value={e.reps} onChange={(v) => set({ reps: v })} />
          {restField}
          <SmallField label="Load" value={e.load ?? ""} onChange={(v) => set({ load: v })} placeholder="60 kg" />
          {rpeField(e.rpe, (rpe) => set({ rpe }))}
        </div>
      )}
      <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs">
        {!rows ? (
          <button type="button" onClick={() => onChange(withRows(e, toRows(e)))} className="font-medium text-muted hover:text-ink hover:underline">
            Set by set
          </button>
        ) : null}
        {canPair ? (
          <button type="button" onClick={onPair} className="font-medium text-muted hover:text-ink hover:underline">
            Pair with next
          </button>
        ) : null}
        {info ? (
          <button type="button" onClick={onUnpair} className="font-medium text-muted hover:text-ink hover:underline">
            Take out of {info.kind.toLowerCase()} {info.letter}
          </button>
        ) : null}
      </div>
    </div>
  );
}


function SmallField({
  bare = false,
  label,
  value,
  onChange,
  placeholder,
  hint,
  validate,
}: {
  /** Hides the visible label, e.g. under a header row; screen readers still get it. */
  bare?: boolean;
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  hint?: string;
  /** Returns a short message when the text can't be used; the field keeps the old value. */
  validate?: (v: string) => string | null;
}) {
  const [local, setLocal] = useState(value);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => setLocal(value), [value]);
  return (
    <label className="block min-w-0">
      {bare ? null : <span className="block text-2xs text-faint">{label}</span>}
      <input
        value={local}
        placeholder={placeholder}
        onChange={(e) => {
          setLocal(e.target.value);
          setError(null);
        }}
        onBlur={() => {
          const problem = validate?.(local) ?? null;
          setError(problem);
          if (problem) return;
          if (local !== value) onChange(local);
        }}
        onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
        aria-label={`${label}${hint ? `, ${hint}` : ""}`}
        aria-invalid={error ? true : undefined}
        title={error ?? undefined}
        className={`tnum w-full rounded-md border bg-card px-1.5 py-1 font-mono text-sm outline-none transition-colors duration-[120ms] ease-quiet placeholder:text-faint focus:border-brand ${error ? "border-danger" : "border-line"}`}
      />
      {error ? (
        <span role="alert" className="mt-0.5 block text-2xs text-danger">
          {error}
        </span>
      ) : null}
    </label>
  );
}

/** A short note shown above the session in the client's app, e.g. "Keep 2 reps in reserve today". */
function DayNote({ note, onChange }: { note?: string; onChange: (note: string | undefined) => void }) {
  const [open, setOpen] = useState(!!note);
  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)} className="mx-4 mt-2 self-start text-sm font-medium text-muted hover:text-brandInk">
        + Add a note for the client
      </button>
    );
  return (
    <label className="block px-4 pt-3">
      <span className="block text-xs text-muted">Note for the client, shown above the session</span>
      <input
        value={note ?? ""}
        autoFocus={!note}
        onChange={(e) => onChange(e.target.value || undefined)}
        onBlur={(e) => !e.target.value && setOpen(false)}
        placeholder="Keep 2 reps in reserve today"
        className={`${inputClass} mt-1 h-9`}
      />
    </label>
  );
}

function StartOptions({
  templates,
  custom,
  onDeleteCustom,
  plans,
  onStart,
  savedFor,
  onImport,
}: {
  templates: PlanTemplate[];
  custom: CustomTemplate[];
  onDeleteCustom: (id: string) => void;
  plans: Plan[];
  /** One week (repeated over the phase) or a whole block. */
  onStart: (weeks: Block) => void;
  savedFor: (id: string) => Block;
  onImport: () => void;
}) {
  const [cloneId, setCloneId] = useState(plans[0]?.clientId ?? "");
  return (
    <Card>
      <h2 className="text-lg font-semibold">Start this plan</h2>
      <p className="mt-1 text-base text-muted">Pick a starting point. Nothing reaches the client until you save.</p>
      <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
        {templates.map((t) => (
          <button key={t.id} type="button" onClick={() => onStart([t.days])} className="flex flex-col rounded-xl border border-line bg-card p-4 text-left transition-colors duration-[120ms] ease-quiet hover:border-strong hover:bg-surface">
            <span className="text-md font-semibold">{t.name}</span>
            <span className="mt-1 flex-1 text-base text-muted">{t.summary}</span>
            <span className="tnum mt-3 font-mono text-sm text-faint">{t.days.length} days</span>
          </button>
        ))}
        <button type="button" onClick={() => onStart([[{ name: "Day 1", exercises: [] }]])} className="flex flex-col rounded-xl border border-dashed border-strong p-4 text-left transition-colors duration-[120ms] ease-quiet hover:border-brand">
          <span className="text-md font-semibold">Start blank</span>
          <span className="mt-1 flex-1 text-base text-muted">One empty day. Type, paste or add from the library.</span>
        </button>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3 rounded-xl border border-line bg-surface p-4">
        <div className="min-w-0 flex-1">
          <p className="text-md font-semibold">Already have it in Excel or Google Sheets?</p>
          <p className="text-sm text-muted">Bring the whole program in, every week, from an .xlsx or CSV file or pasted cells.</p>
        </div>
        <Button variant="secondary" onClick={onImport}>
          Import from a sheet…
        </Button>
      </div>
      {custom.length ? (
        <div className="mt-5 border-t border-line pt-4">
          <h3 className="text-md font-semibold">Your templates</h3>
          <p className="text-sm text-muted">Saved from your own plans. Kept in this browser for now.</p>
          <ul className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
            {custom.map((t) => (
              <li key={t.id} className="flex items-stretch rounded-xl border border-line transition-colors duration-[120ms] ease-quiet hover:border-strong">
                <button type="button" onClick={() => onStart(t.weeks)} className="flex min-w-0 flex-1 flex-col p-4 text-left">
                  <span className="truncate text-md font-semibold">{t.name}</span>
                  <span className="tnum mt-1 font-mono text-sm text-faint">
                    {t.weeks.length > 1 ? `${t.weeks.length}-week block` : "One week"} · {weekSummary(t.weeks[0] ?? [])}
                  </span>
                </button>
                <button type="button" onClick={() => onDeleteCustom(t.id)} aria-label={`Delete the template ${t.name}`} className="grid w-11 shrink-0 place-items-center rounded-r-xl text-faint hover:bg-surface hover:text-ink">
                  <Icon name="close" size={14} />
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {plans.length ? (
        <div className="mt-5 flex flex-wrap items-end gap-2 border-t border-line pt-4">
          <div className="min-w-[220px] flex-1">
            <label htmlFor="clone-from" className="mb-1.5 block text-sm font-medium">
              Or copy another client&apos;s plan
            </label>
            <select id="clone-from" value={cloneId} onChange={(e) => setCloneId(e.target.value)} className={`${inputClass} h-10`}>
              {plans.map((p) => (
                <option key={p.clientId} value={p.clientId}>
                  {p.clientName}
                </option>
              ))}
            </select>
          </div>
          <Button variant="secondary" onClick={() => onStart(savedFor(cloneId))}>
            Copy plan
          </Button>
        </div>
      ) : null}
    </Card>
  );
}

function DiffPanel({ changes }: { changes: PlanChange[] }) {
  return (
    <Card>
      <h2 className="text-md font-semibold">Changes since the last save</h2>
      <p className="text-sm text-muted">Use this to explain the update to your client.</p>
      <ChangeList changes={changes} />
    </Card>
  );
}

const CHANGE_TONE = { added: "bg-tintSuccess text-success", removed: "bg-tintBrand text-brandInk", changed: "bg-tintWarning text-warning" } as const;

function ChangeList({ changes }: { changes: PlanChange[] }) {
  if (changes.length === 0) return <p className="mt-3 text-base text-muted">No changes.</p>;
  return (
    <ul className="mt-3 divide-y divide-line">
      {changes.map((c, i) => (
        <li key={i} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 py-2 text-base">
          <span className={`rounded-full px-2 py-0.5 text-xs font-medium capitalize ${CHANGE_TONE[c.kind]}`}>{c.kind}</span>
          <span className="text-muted">{c.day}</span>
          <span className="font-medium">{c.name}</span>
          <span className="tnum font-mono text-sm text-muted">{c.detail}</span>
        </li>
      ))}
    </ul>
  );
}


function LibraryPicker({ library, dayName, onClose, onPick }: { library: LibraryItem[]; dayName: string; onClose: () => void; onPick: (names: string[]) => void }) {
  const [q, setQ] = useState("");
  const [chosen, setChosen] = useState<string[]>([]);
  const items = library.filter((e) => `${e.name} ${e.muscle} ${e.equipment}`.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <Dialog title={`Add to ${dayName}`} onClose={onClose}>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search exercise, muscle or equipment" aria-label="Search the library" className={`${inputClass} h-10`} />
      <ul className="mt-3 max-h-72 divide-y divide-line overflow-y-auto rounded-lg border border-line">
        {items.length === 0 ? <li className="px-3 py-4 text-center text-sm text-muted">Nothing matches.</li> : null}
        {items.map((e) => (
          <li key={e.name}>
            <label className="flex cursor-pointer items-center gap-3 px-3 py-2.5 hover:bg-surface">
              <input
                type="checkbox"
                checked={chosen.includes(e.name)}
                onChange={() => setChosen((c) => (c.includes(e.name) ? c.filter((n) => n !== e.name) : [...c, e.name]))}
                className="h-4 w-4 accent-[var(--brand)]"
              />
              <span className="min-w-0 flex-1">
                <span className="block text-base font-medium">{e.name}</span>
                <span className="block text-xs text-muted">
                  {e.muscle} · {e.equipment}
                  {e.demo ? " · demo video" : ""}
                </span>
              </span>
            </label>
          </li>
        ))}
      </ul>
      <div className="mt-4 flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button onClick={() => onPick(chosen)} disabled={!chosen.length}>
          Add {chosen.length || ""}
        </Button>
      </div>
    </Dialog>
  );
}

function CloneDialog({ from, weeks, targets, onClose, onClone }: { from: string; weeks: number; targets: Plan[]; onClose: () => void; onClone: (p: Plan) => void }) {
  const [id, setId] = useState(targets[0]?.clientId ?? "");
  const target = targets.find((t) => t.clientId === id);
  return (
    <Dialog title={`Copy ${from.split(" ")[0]}'s ${weeks}-week phase to…`} onClose={onClose}>
      <label htmlFor="clone-to" className="mb-1.5 block text-sm font-medium">
        Client
      </label>
      <select id="clone-to" value={id} onChange={(e) => setId(e.target.value)} className={`${inputClass} h-10`}>
        {targets.map((t) => (
          <option key={t.clientId} value={t.clientId}>
            {t.clientName}
          </option>
        ))}
      </select>
      <p className="mt-2 text-sm text-muted">Their current plan is replaced by an unsaved draft you can review before saving.</p>
      <div className="mt-4 flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button onClick={() => target && onClone(target)} disabled={!target}>
          Copy phase
        </Button>
      </div>
    </Dialog>
  );
}

/** Copies the open week over chosen weeks of the phase. */
function CopyWeekDialog({ weeks, from, onClose, onCopy }: { weeks: number; from: number; onClose: () => void; onCopy: (targets: number[]) => void }) {
  const others = Array.from({ length: weeks }, (_, i) => i).filter((i) => i !== from);
  const [chosen, setChosen] = useState<number[]>(others.filter((i) => i > from));
  const toggle = (i: number) => setChosen((c) => (c.includes(i) ? c.filter((x) => x !== i) : [...c, i]));
  return (
    <Dialog title={`Copy week ${from + 1} to…`} onClose={onClose}>
      <fieldset>
        <legend className="mb-2 text-sm text-muted">The weeks you tick are replaced by a copy of week {from + 1}.</legend>
        <div className="grid grid-cols-4 gap-2">
          {others.map((i) => (
            <label key={i} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-line px-3 hover:bg-surface">
              <input type="checkbox" checked={chosen.includes(i)} onChange={() => toggle(i)} className="h-4 w-4 accent-[var(--brand)]" />
              <span className="tnum font-mono text-sm">W{i + 1}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="mt-3 flex gap-3 text-sm">
        <button type="button" className="font-medium text-brandInk hover:underline" onClick={() => setChosen(others)}>
          Every other week
        </button>
        <button type="button" className="font-medium text-muted hover:underline" onClick={() => setChosen([])}>
          None
        </button>
      </div>
      <div className="mt-4 flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button onClick={() => onCopy([...chosen].sort((a, b) => a - b))} disabled={!chosen.length}>
          Copy to {chosen.length || ""} {chosen.length === 1 ? "week" : "weeks"}
        </Button>
      </div>
    </Dialog>
  );
}

/** Saves the open week, or the whole phase, as one of the coach's own templates. */
function SaveTemplateDialog({ week, weeks, onClose, onSave }: { week: number; weeks: number; onClose: () => void; onSave: (name: string, whole: boolean) => void }) {
  const [name, setName] = useState("");
  const [whole, setWhole] = useState(weeks > 1);
  const [error, setError] = useState<string | null>(null);
  return (
    <Dialog title="Save as a template" onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) {
            setError("Give the template a name.");
            return;
          }
          onSave(name.trim(), whole);
        }}
      >
        <label htmlFor="tpl-name" className="mb-1.5 block text-sm font-medium">
          Name
        </label>
        <input
          id="tpl-name"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setError(null);
          }}
          placeholder="Strength block, 8 weeks"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "tpl-error" : undefined}
          className={`${inputClass} h-10`}
        />
        {error ? (
          <p id="tpl-error" role="alert" className="mt-1 text-sm text-danger">
            {error}
          </p>
        ) : null}
        <fieldset className="mt-4 space-y-2">
          <legend className="mb-1 text-sm font-medium">What to save</legend>
          <label className="flex items-center gap-2 text-base">
            <input type="radio" name="tpl-scope" checked={!whole} onChange={() => setWhole(false)} className="h-4 w-4 accent-[var(--brand)]" />
            Week {week} only
          </label>
          <label className="flex items-center gap-2 text-base">
            <input type="radio" name="tpl-scope" checked={whole} onChange={() => setWhole(true)} disabled={weeks < 2} className="h-4 w-4 accent-[var(--brand)]" />
            The whole phase ({weeks} {weeks === 1 ? "week" : "weeks"})
          </label>
        </fieldset>
        <p className="mt-3 text-sm text-muted">Client names are not saved, only the training.</p>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit">Save template</Button>
        </div>
      </form>
    </Dialog>
  );
}

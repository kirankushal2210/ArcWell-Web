"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import type { DrawShape, LiftVideo, VideoComment } from "@/lib/data";
import {
  DEFAULT_QUICK_REPLIES,
  FRAME,
  QUICK_REPLIES_KEY,
  VIDEO_FILTER_LABEL,
  clipTime,
  drawingAlt,
  plannedVsLogged,
  previousClip,
  sentAgo,
  sortComments,
  videoQueue,
  withReview,
  type VideoFilter,
} from "@/lib/videos";
import { Avatar, Button, Card, Empty, Kbd, Pills, inputClass } from "./ui";
import { Icon } from "./icons";
import { Dialog } from "./controls";
import { useOnline, useVideoReviews } from "./hooks";
import { VideoPlayer, type DrawTool, type PlayerApi } from "./VideoPlayer";

const TOOLS: { key: DrawTool; label: string }[] = [
  { key: "line", label: "Line" },
  { key: "circle", label: "Circle" },
  { key: "pen", label: "Pen" },
];

/**
 * Lift videos the client filmed in the Arcwell app. The coach watches frame by frame, pins
 * comments to moments (with a drawing if it helps), compares with an earlier clip, and sends.
 */
export function LiftVideos({ videos, initialId }: { videos: LiftVideo[]; initialId?: string }) {
  const [reviews, saveReviews] = useVideoReviews();
  const online = useOnline();
  const list = useMemo(() => videos.map((v) => withReview(v, reviews)), [videos, reviews]);
  const [filter, setFilter] = useState<VideoFilter>(() => (videos.find((v) => v.id === initialId)?.reviewed ? "all" : "review"));
  const queue = videoQueue(list, filter);
  const [openId, setOpenId] = useState<string | null>(initialId && videos.some((v) => v.id === initialId) ? initialId : videoQueue(videos, "review")[0]?.id ?? null);
  const open = list.find((v) => v.id === openId) ?? null;

  const [text, setText] = useState("");
  const [shapes, setShapes] = useState<DrawShape[]>([]);
  const [tool, setTool] = useState<DrawTool | null>(null);
  const [time, setTime] = useState(0);
  const [highlight, setHighlight] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [lastSent, setLastSent] = useState<string | null>(null);
  const [queued, setQueued] = useState<string | null>(null);
  const [compare, setCompare] = useState(false);
  const [help, setHelp] = useState(false);
  const [replies, setReplies] = useState<string[]>(DEFAULT_QUICK_REPLIES);
  const [editReplies, setEditReplies] = useState(false);
  const player = useRef<PlayerApi | null>(null);
  const other = useRef<PlayerApi | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(QUICK_REPLIES_KEY);
      const v = raw ? (JSON.parse(raw) as unknown) : null;
      if (Array.isArray(v) && v.every((x) => typeof x === "string")) setReplies(v as string[]);
    } catch {
      // Defaults stay.
    }
  }, []);

  // A new clip starts clean.
  useEffect(() => {
    setText("");
    setShapes([]);
    setTool(null);
    setTime(0);
    setHighlight(null);
    setError(null);
    setCompare(false);
    if (openId !== lastSent) setStatus(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openId]);

  const comments = open ? sortComments(open.comments) : [];
  const setComments = (id: string, next: VideoComment[]) => saveReviews({ ...reviews, [id]: { ...(reviews[id] ?? { comments: [] }), comments: sortComments(next) } });

  const addComment = () => {
    if (!open) return;
    if (!text.trim() && !shapes.length) {
      setError("Write a note or draw on the frame first.");
      box.current?.focus();
      return;
    }
    const at = Math.round((player.current?.time() ?? time) * 10) / 10;
    const c: VideoComment = { id: `c${Date.now().toString(36)}`, at, text: text.trim() || "See the drawing", ...(shapes.length ? { drawing: shapes } : {}) };
    setComments(open.id, [...comments, c]);
    setText("");
    setShapes([]);
    setTool(null);
    setError(null);
  };

  const send = (id: string) => {
    const v = list.find((x) => x.id === id);
    if (!v) return;
    saveReviews({ ...reviews, [id]: { comments: v.comments, reviewedAt: new Date().toISOString() } });
    setLastSent(id);
    setQueued(null);
    const first = v.clientName.split(" ")[0];
    setStatus(v.comments.length ? `Sent. ${v.comments.length} ${v.comments.length === 1 ? "comment shows" : "comments show"} on set ${v.setNo} of ${v.exercise} in ${first}'s Arcwell app.` : `Marked reviewed. ${first} sees “Coach watched this set” in the Arcwell app.`);
  };

  // Feedback written offline goes out when the connection is back.
  useEffect(() => {
    if (online && queued) send(queued);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [online, queued]);

  const undo = () => {
    if (!lastSent) return;
    const r = reviews[lastSent];
    saveReviews({ ...reviews, [lastSent]: { comments: r?.comments ?? [] } });
    setStatus("Undone. The clip is back in To review and nothing was sent.");
    setLastSent(null);
  };

  const nextClip = () => {
    const next = videoQueue(list, "review").find((v) => v.id !== openId);
    if (next) {
      setFilter("review");
      setOpenId(next.id);
    }
  };

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const tag = (e.target as HTMLElement).tagName;
    if (tag === "TEXTAREA" || tag === "INPUT" || tag === "SELECT" || e.ctrlKey || e.metaKey || e.altKey) return;
    const p = player.current;
    const k = e.key;
    if (k === "?") setHelp(true);
    else if (k === "k" || k === "K" || (k === " " && tag !== "BUTTON")) p?.toggle();
    else if (k === "j" || k === "J") p?.step(-1);
    else if (k === "l" || k === "L") p?.step(1);
    else if (k === ",") p?.step(-FRAME);
    else if (k === ".") p?.step(FRAME);
    else if (k === "c" || k === "C") box.current?.focus();
    else return;
    e.preventDefault();
  };

  const counts = { review: videoQueue(list, "review").length, reviewed: videoQueue(list, "reviewed").length, all: list.length };
  const prev = open ? previousClip(open, list) : null;
  const pv = open ? plannedVsLogged(open) : null;
  const first = open?.clientName.split(" ")[0] ?? "";
  const sentHere = open && lastSent === open.id;

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-[320px_minmax(0,1fr)]">
      <div className="flex max-h-[calc(100vh-240px)] flex-col overflow-hidden rounded-xl border border-line bg-card shadow-sm">
        <div className="border-b border-line p-2">
          <Pills<VideoFilter> value={filter} onChange={setFilter} label="Filter lift videos" options={(Object.keys(VIDEO_FILTER_LABEL) as VideoFilter[]).map((k) => ({ key: k, label: VIDEO_FILTER_LABEL[k], count: counts[k] }))} />
        </div>
        <ul className="min-h-0 flex-1 overflow-y-auto" aria-label="Lift videos">
          {queue.length === 0 ? <li className="px-4 py-6 text-center text-sm text-muted">{filter === "review" ? "Every clip has been reviewed." : "No clips here."}</li> : null}
          {queue.map((v) => {
            const on = v.id === openId;
            return (
              <li key={v.id}>
                <button
                  type="button"
                  onClick={() => setOpenId(v.id)}
                  aria-current={on ? "true" : undefined}
                  className={`relative flex w-full items-center gap-3 border-b border-line px-4 py-3 text-left transition-colors duration-[120ms] ease-quiet ${on ? "bg-tintBrand" : "hover:bg-surface"}`}
                >
                  {on ? <span className="absolute inset-y-0 left-0 w-1 bg-brand" aria-hidden /> : null}
                  <Avatar name={v.clientName} size={32} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-base font-medium">{v.clientName}</span>
                    <span className="block truncate text-xs text-muted">
                      {v.exercise} · set {v.setNo} · <span className="tnum font-mono">{clipTime(v.seconds).replace(/\.0$/, "")}</span>
                    </span>
                    <span className="block text-xs text-faint">{sentAgo(v.sentAt)}</span>
                  </span>
                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${v.reviewed ? "bg-tintSuccess text-success" : "bg-tintBrand text-brandInk"}`}>{v.reviewed ? "Reviewed" : "To review"}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      {!open ? (
        <Empty title="No lift videos yet" body="When clients film a set in the Arcwell app, the clip lands here with what they logged for that set." />
      ) : (
        <div className="min-w-0 space-y-4" onKeyDown={onKey}>
          <Card className="flex flex-wrap items-start gap-4">
            <Avatar name={open.clientName} size={44} />
            <div className="min-w-0 flex-1">
              <h2 className="text-xl font-semibold tracking-[-0.015em]">
                {open.exercise}, set {open.setNo}
              </h2>
              <p className="text-sm text-muted">
                <Link href={`/coach/clients/${open.clientId}?tab=workouts`} className="font-medium text-ink hover:text-brandInk">
                  {open.clientName}
                </Link>{" "}
                · {open.day} · sent {sentAgo(open.sentAt).toLowerCase()}
              </p>
              {pv ? (
                <dl className="tnum mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 font-mono text-sm">
                  <dt className="font-sans text-muted">Planned</dt>
                  <dd>{pv.planned}</dd>
                  <dt className="font-sans text-muted">Logged</dt>
                  <dd className={pv.harder || pv.heavier ? "font-semibold text-warning" : ""}>
                    {pv.logged}
                    {pv.harder ? <span className="ml-2 font-sans text-xs font-medium">harder than planned</span> : null}
                    {pv.heavier ? <span className="ml-2 font-sans text-xs font-medium">heavier than planned</span> : null}
                  </dd>
                </dl>
              ) : null}
              {open.clientNote ? (
                <p className="mt-2 rounded-lg bg-surface px-3 py-2 text-base">
                  <span className="text-xs font-medium text-muted">{first} wrote: </span>“{open.clientNote}”
                </p>
              ) : null}
            </div>
            <button type="button" onClick={() => setHelp(true)} className="flex items-center gap-1.5 text-sm text-muted hover:text-ink">
              <Kbd>?</Kbd> Shortcuts
            </button>
          </Card>

          {status ? (
            <p role="status" className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-base ${sentHere ? "border-success bg-tintSuccess text-success" : "border-line bg-surface"}`}>
              <span>{status}</span>
              <span className="flex gap-2">
                {sentHere ? (
                  <Button variant="secondary" className="py-1" onClick={undo}>
                    Undo
                  </Button>
                ) : null}
                {sentHere && counts.review > 0 ? (
                  <Button variant="secondary" className="py-1" onClick={nextClip}>
                    Next clip
                  </Button>
                ) : null}
              </span>
            </p>
          ) : null}
          {queued === open.id ? (
            <p role="status" className="rounded-xl border border-warning bg-tintWarning px-4 py-2.5 text-base">
              You&apos;re offline. Your feedback is kept and sends by itself when you&apos;re back online.
            </p>
          ) : null}

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-[auto_minmax(0,1fr)]">
            <Card className="p-4">
              {compare && prev ? (
                <div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <p className="mb-1 text-xs font-medium text-muted">This clip · {sentAgo(open.sentAt)}</p>
                      <VideoPlayer compact src={open.src} mime={open.mime} label={`${open.clientName}, ${open.exercise}, set ${open.setNo}`} comments={comments} api={player} onTime={setTime} clientFirst={first} />
                    </div>
                    <div>
                      <p className="mb-1 text-xs font-medium text-muted">Earlier · {sentAgo(prev.sentAt)} · {plannedVsLogged(prev).logged}</p>
                      <VideoPlayer compact src={prev.src} mime={prev.mime} label={`${prev.clientName}, ${prev.exercise}, earlier clip`} comments={prev.comments} api={other} clientFirst={first} />
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button
                      variant="secondary"
                      onClick={() => {
                        player.current?.seek(0);
                        other.current?.seek(0);
                        player.current?.play();
                        other.current?.play();
                      }}
                    >
                      Play both from the start
                    </Button>
                    <Button variant="quiet" onClick={() => setCompare(false)}>
                      Back to one clip
                    </Button>
                  </div>
                </div>
              ) : (
                <>
                  <VideoPlayer
                    src={open.src}
                    mime={open.mime}
                    label={`${open.clientName}, ${open.exercise}, set ${open.setNo}`}
                    comments={comments}
                    pending={shapes}
                    highlight={highlight}
                    tool={open.reviewed ? null : tool}
                    onShape={(s) => setShapes((x) => [...x, s])}
                    onTime={setTime}
                    api={player}
                    clientFirst={first}
                  />
                  <p className="mt-2 text-xs text-muted">Sample clip made for this demo. Real clips come from the Arcwell app.</p>
                  {prev ? (
                    <Button variant="quiet" className="mt-1 px-0" onClick={() => setCompare(true)}>
                      Compare with the clip from {sentAgo(prev.sentAt).toLowerCase()}
                    </Button>
                  ) : (
                    <p className="mt-1 text-sm text-muted">No earlier clip of {open.exercise.toLowerCase()} from {first} to compare with yet.</p>
                  )}
                </>
              )}
            </Card>

            <Card className="flex min-w-0 flex-col gap-4">
              <div>
                <h3 className="text-md font-semibold">
                  Comments <span className="tnum font-mono text-sm font-normal text-muted">{comments.length}</span>
                </h3>
                {comments.length === 0 ? (
                  <p className="mt-1 text-sm text-muted">Pause where it matters and add a note. It shows at that moment of the clip in {first}&apos;s app.</p>
                ) : (
                  <ol className="mt-2 divide-y divide-line" aria-label="Comments by time">
                    {comments.map((c) => (
                      <li key={c.id} className="flex items-start gap-3 py-2">
                        <button
                          type="button"
                          onClick={() => {
                            player.current?.pause();
                            player.current?.seek(c.at);
                            setHighlight(c.id);
                          }}
                          className="tnum shrink-0 rounded-md bg-surface px-1.5 py-0.5 font-mono text-sm font-medium text-brandInk hover:bg-tintBrand"
                          aria-label={`Jump to ${clipTime(c.at)}`}
                        >
                          {clipTime(c.at)}
                        </button>
                        <div className="min-w-0 flex-1">
                          <p className="text-base">{c.text}</p>
                          {c.drawing?.length ? <p className="text-xs text-muted">{drawingAlt(c.drawing)}</p> : null}
                        </div>
                        {!open.reviewed ? (
                          <button
                            type="button"
                            onClick={() => setComments(open.id, comments.filter((x) => x.id !== c.id))}
                            aria-label={`Remove the comment at ${clipTime(c.at)}`}
                            className="grid h-8 w-8 shrink-0 place-items-center rounded-md text-faint hover:bg-surface hover:text-ink"
                          >
                            <Icon name="close" size={12} />
                          </button>
                        ) : null}
                      </li>
                    ))}
                  </ol>
                )}
              </div>

              {open.reviewed ? (
                <p className="rounded-lg bg-tintSuccess px-3 py-2 text-sm text-success">
                  Feedback sent{reviews[open.id]?.reviewedAt ? ` ${sentAgo(reviews[open.id]?.reviewedAt as string).toLowerCase()}` : ""}. It shows on this set in {first}&apos;s Arcwell app.
                </p>
              ) : (
                <div className="space-y-2 border-t border-line pt-4">
                  <label htmlFor="vc-text" className="block text-sm font-medium">
                    Comment at <span className="tnum font-mono">{clipTime(time)}</span>
                  </label>
                  <textarea
                    id="vc-text"
                    ref={box}
                    value={text}
                    onChange={(e) => {
                      setText(e.target.value);
                      setError(null);
                    }}
                    onFocus={() => player.current?.pause()}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                        e.preventDefault();
                        addComment();
                      }
                    }}
                    rows={2}
                    placeholder="Knees cave on rep 4. Push them out over your toes."
                    aria-invalid={error ? true : undefined}
                    aria-describedby={error ? "vc-error" : undefined}
                    className={`${inputClass} h-auto py-2`}
                  />
                  {error ? (
                    <p id="vc-error" role="alert" className="text-sm text-danger">
                      {error}
                    </p>
                  ) : null}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs text-muted">Draw:</span>
                    {TOOLS.map((tl) => (
                      <button
                        key={tl.key}
                        type="button"
                        aria-pressed={tool === tl.key}
                        onClick={() => setTool((x) => (x === tl.key ? null : tl.key))}
                        className={`min-h-9 rounded-md border px-2.5 text-sm ${tool === tl.key ? "border-ink bg-ink text-card" : "border-line hover:bg-surface"}`}
                      >
                        {tl.label}
                      </button>
                    ))}
                    {shapes.length ? (
                      <button type="button" onClick={() => setShapes([])} className="min-h-9 px-2 text-sm text-muted hover:text-ink">
                        Clear drawing ({shapes.length})
                      </button>
                    ) : null}
                    <Button className="ml-auto" variant="secondary" onClick={addComment}>
                      Add comment
                    </Button>
                  </div>
                  <div>
                    <div className="flex items-center justify-between">
                      <p className="text-xs text-muted">Quick replies</p>
                      <button type="button" onClick={() => setEditReplies(true)} className="text-xs font-medium text-muted hover:text-ink hover:underline">
                        Edit
                      </button>
                    </div>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      {replies.map((r) => (
                        <button key={r} type="button" onClick={() => setText((t) => (t.trim() ? `${t.trim()} ${r}` : r))} className="rounded-full border border-line px-2.5 py-1 text-left text-sm hover:border-strong hover:bg-surface">
                          {r}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {!open.reviewed ? (
                <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-line pt-4">
                  <p className="mr-auto text-sm text-muted">{comments.length ? `${comments.length} ${comments.length === 1 ? "comment" : "comments"} ready` : "No comments: sending marks it watched."}</p>
                  <Button
                    onClick={() => {
                      if (!online) {
                        setQueued(open.id);
                        return;
                      }
                      send(open.id);
                    }}
                    disabled={queued === open.id}
                  >
                    {comments.length ? "Send feedback" : "Mark reviewed"}
                  </Button>
                </div>
              ) : null}
            </Card>
          </div>
        </div>
      )}

      {help ? (
        <Dialog title="Keyboard shortcuts" onClose={() => setHelp(false)}>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-base">
            {[
              ["K or Space", "Play or pause"],
              ["J / L", "Back or forward one second"],
              [", / .", "Back or forward one frame"],
              ["C", "Write a comment at this moment"],
              ["Ctrl + Enter", "Add the comment"],
              ["?", "These shortcuts"],
            ].map(([k, d]) => (
              <div key={k} className="contents">
                <dt>
                  <Kbd>{k}</Kbd>
                </dt>
                <dd>{d}</dd>
              </div>
            ))}
          </dl>
        </Dialog>
      ) : null}
      {editReplies ? (
        <QuickRepliesDialog
          replies={replies}
          onClose={() => setEditReplies(false)}
          onSave={(next) => {
            setReplies(next);
            try {
              window.localStorage.setItem(QUICK_REPLIES_KEY, JSON.stringify(next));
            } catch {
              // Kept for this visit.
            }
            setEditReplies(false);
          }}
        />
      ) : null}
    </div>
  );
}

function QuickRepliesDialog({ replies, onClose, onSave }: { replies: string[]; onClose: () => void; onSave: (r: string[]) => void }) {
  const [text, setText] = useState(replies.join("\n"));
  return (
    <Dialog title="Quick replies" onClose={onClose}>
      <label htmlFor="qr-text" className="block text-sm text-muted">
        One per line. They show under the comment box.
      </label>
      <textarea id="qr-text" value={text} onChange={(e) => setText(e.target.value)} rows={7} className={`${inputClass} mt-1.5 h-auto py-2`} />
      <div className="mt-4 flex flex-wrap justify-end gap-2">
        <Button variant="quiet" className="mr-auto" onClick={() => setText(DEFAULT_QUICK_REPLIES.join("\n"))}>
          Reset to the defaults
        </Button>
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button
          onClick={() =>
            onSave(
              text
                .split(/\r?\n/)
                .map((l) => l.trim())
                .filter(Boolean)
                .slice(0, 12),
            )
          }
        >
          Save
        </Button>
      </div>
    </Dialog>
  );
}

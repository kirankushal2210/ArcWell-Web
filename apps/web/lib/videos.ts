// Client lift videos (Phase 25): pure helpers for the review queue and the player.

import type { DrawShape, LiftVideo, VideoComment } from "./data";
import { rpeLabel } from "./domain";

export type VideoFilter = "review" | "reviewed" | "all";
export const VIDEO_FILTER_LABEL: Record<VideoFilter, string> = { review: "To review", reviewed: "Reviewed", all: "All" };

/** What the coach did to a clip in this browser, standing in for the server until the backend. */
export type VideoReview = { comments: VideoComment[]; reviewedAt?: string };
export type VideoReviews = Record<string, VideoReview>;
export const VIDEO_REVIEWS_KEY = "arcwell.video-reviews";
export const QUICK_REPLIES_KEY = "arcwell.video-quick-replies";

export const DEFAULT_QUICK_REPLIES = [
  "Brace before you go down: big breath, then move.",
  "Knees track over your toes.",
  "Control the lowering, about 3 seconds.",
  "The bar drifts forward here. Keep it over mid-foot.",
  "Great rep. Keep exactly this.",
];

/** A clip with this browser's review applied on top of the sample data. */
export function withReview(v: LiftVideo, reviews: VideoReviews): LiftVideo {
  const r = reviews[v.id];
  if (!r) return v;
  return { ...v, comments: r.comments, reviewed: v.reviewed || !!r.reviewedAt };
}

export const toReviewCount = (videos: LiftVideo[], reviews: VideoReviews) => videos.filter((v) => !withReview(v, reviews).reviewed).length;

/** To review first, oldest first (they have waited longest); then reviewed, newest first. */
export function videoQueue(videos: LiftVideo[], filter: VideoFilter): LiftVideo[] {
  const list = videos.filter((v) => (filter === "all" ? true : filter === "review" ? !v.reviewed : v.reviewed));
  return list.sort((a, b) => (a.reviewed === b.reviewed ? (a.reviewed ? b.sentAt.localeCompare(a.sentAt) : a.sentAt.localeCompare(b.sentAt)) : a.reviewed ? 1 : -1));
}

/** The client's latest earlier clip of the same exercise, for side-by-side compare. */
export function previousClip(v: LiftVideo, videos: LiftVideo[]): LiftVideo | null {
  return (
    videos
      .filter((x) => x.id !== v.id && x.clientId === v.clientId && x.exercise === v.exercise && x.sentAt < v.sentAt)
      .sort((a, b) => b.sentAt.localeCompare(a.sentAt))[0] ?? null
  );
}

/** "0:03.4": minutes, seconds and tenths, the precision a coach pins a cue to. */
export function clipTime(sec: number): string {
  const s = Math.max(0, sec);
  const m = Math.floor(s / 60);
  const rest = s - m * 60;
  return `${m}:${rest.toFixed(1).padStart(4, "0")}`;
}

/** "Planned 5 @ 62.5 kg RPE 8 · logged 5 @ 62.5 kg RPE 9" */
export function plannedVsLogged(v: LiftVideo): { planned: string; logged: string; harder: boolean; heavier: boolean } {
  const planned = [v.planned.reps, v.planned.load ? `@ ${v.planned.load}` : "", rpeLabel(v.planned.rpe)].filter(Boolean).join(" ");
  const logged = [v.logged.reps, v.logged.load ? `@ ${v.logged.load}` : "", v.logged.rpe ? `RPE ${v.logged.rpe}` : ""].filter(Boolean).join(" ");
  const kg = (s?: string) => (s ? Number.parseFloat(s) : Number.NaN);
  return {
    planned,
    logged,
    harder: !!(v.planned.rpe && v.logged.rpe && v.logged.rpe > v.planned.rpe[1]),
    heavier: kg(v.logged.load) > kg(v.planned.load),
  };
}

/** "3 hours ago", "Yesterday", "4 days ago". */
export function sentAgo(iso: string, now: Date = new Date()): string {
  const mins = Math.max(0, Math.round((now.getTime() - new Date(iso).getTime()) / 60000));
  if (mins < 60) return mins <= 1 ? "Just now" : `${mins} minutes ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} ${hours === 1 ? "hour" : "hours"} ago`;
  const days = Math.round(hours / 24);
  return days === 1 ? "Yesterday" : `${days} days ago`;
}

/** Comments in time order. */
export const sortComments = (c: VideoComment[]) => [...c].sort((a, b) => a.at - b.at);

/** How long a drawing stays on screen after its moment while the clip plays, in seconds. */
export const DRAWING_SECONDS = 1.5;

/** Drawings to show at time t: those of comments within the last DRAWING_SECONDS. */
export const drawingsAt = (comments: VideoComment[], t: number) => comments.filter((c) => c.drawing?.length && t >= c.at - 0.05 && t <= c.at + DRAWING_SECONDS);

/** A text alternative for a drawing: "Drawing: a line and a circle". */
export function drawingAlt(shapes: DrawShape[] | undefined): string {
  if (!shapes?.length) return "";
  const name = { pen: "a freehand mark", line: "a line", circle: "a circle" } as const;
  const parts = shapes.map((s) => name[s.tool]);
  const text = parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}` : parts[0];
  return `Drawing: ${text}`;
}

/** Reads stored reviews, keeping only well-formed entries. */
export function parseReviews(raw: string | null): VideoReviews {
  if (!raw) return {};
  try {
    const v = JSON.parse(raw) as Record<string, unknown>;
    const out: VideoReviews = {};
    for (const [id, r] of Object.entries(v ?? {})) {
      const x = r as Partial<VideoReview> | null;
      if (!x || !Array.isArray(x.comments)) continue;
      const comments = x.comments.filter((c): c is VideoComment => !!c && typeof c.id === "string" && typeof c.at === "number" && typeof c.text === "string");
      out[id] = { comments, ...(typeof x.reviewedAt === "string" ? { reviewedAt: x.reviewedAt } : {}) };
    }
    return out;
  } catch {
    return {};
  }
}

/** The step of one video frame at 30 frames a second, the rate phones film at. */
export const FRAME = 1 / 30;

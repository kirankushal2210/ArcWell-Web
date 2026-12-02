"use client";

import { useEffect, useRef, useState, type MutableRefObject, type PointerEvent as ReactPointerEvent } from "react";
import type { DrawShape, VideoComment } from "@/lib/data";
import { FRAME, clipTime, drawingsAt } from "@/lib/videos";
import { Icon } from "./icons";

export type PlayerApi = { seek: (t: number) => void; toggle: () => void; step: (by: number) => void; play: () => void; pause: () => void; time: () => number };
export type DrawTool = "pen" | "line" | "circle";

const SPEEDS = [0.25, 0.5, 1] as const;

/**
 * A clip with frame-accurate controls, comment markers on the timeline, and drawings shown at
 * their moment. With a draw tool chosen, the clip pauses and the coach draws on the frame.
 */
export function VideoPlayer({
  src,
  mime,
  label,
  comments = [],
  pending = [],
  highlight,
  tool = null,
  onShape,
  onTime,
  api,
  compact = false,
  clientFirst,
}: {
  src: string;
  mime: string;
  /** What the clip is, for screen readers: "Priya Nair, Back squat, set 3". */
  label: string;
  comments?: VideoComment[];
  /** Shapes drawn for the comment being written. */
  pending?: DrawShape[];
  /** A comment the coach jumped to: its drawing stays on screen while paused. */
  highlight?: string | null;
  tool?: DrawTool | null;
  onShape?: (s: DrawShape) => void;
  onTime?: (t: number) => void;
  api?: MutableRefObject<PlayerApi | null>;
  compact?: boolean;
  clientFirst?: string;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const [t, setT] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<number>(1);
  const [state, setState] = useState<"ok" | "error" | "unsupported">("ok");
  const [attempt, setAttempt] = useState(0);
  const [aspect, setAspect] = useState(9 / 16);
  const [draft, setDraft] = useState<DrawShape | null>(null);

  useEffect(() => {
    // Phones can send formats a browser can't play (HEVC .mov from iPhones). Say so up front.
    const can = document.createElement("video").canPlayType(mime);
    setState(can === "" ? "unsupported" : "ok");
    setT(0);
    setPlaying(false);
  }, [src, mime]);

  // Smooth time while playing; timeupdate alone is only about four times a second.
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    const tick = () => {
      const now = video.current?.currentTime ?? 0;
      setT(now);
      onTime?.(now);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, onTime]);

  const seek = (to: number) => {
    const v = video.current;
    if (!v) return;
    const max = Number.isFinite(v.duration) ? v.duration : duration;
    v.currentTime = Math.max(0, Math.min(max || 0, to));
    setT(v.currentTime);
    onTime?.(v.currentTime);
  };
  const toggle = () => {
    const v = video.current;
    if (!v) return;
    if (v.paused) void v.play().catch(() => undefined);
    else v.pause();
  };
  const step = (by: number) => {
    video.current?.pause();
    seek((video.current?.currentTime ?? 0) + by);
  };
  if (api) api.current = { seek, toggle, step, play: () => void video.current?.play().catch(() => undefined), pause: () => video.current?.pause(), time: () => video.current?.currentTime ?? 0 };

  const W = 1000;
  const H = Math.round(W / aspect);
  const point = (e: ReactPointerEvent<SVGSVGElement>): [number, number] => {
    const r = e.currentTarget.getBoundingClientRect();
    return [Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), Math.max(0, Math.min(1, (e.clientY - r.top) / r.height))];
  };
  const shown = [...comments.filter((c) => c.id === highlight && !playing), ...drawingsAt(comments, t)].flatMap((c) => c.drawing ?? []);
  const all = [...shown, ...pending, ...(draft ? [draft] : [])];

  const box = compact ? "h-[min(46vh,420px)]" : "h-[min(58vh,540px)]";

  if (state !== "ok") {
    return (
      <div className={`grid ${box} place-items-center rounded-xl bg-nav p-6 text-center text-navText`} style={{ aspectRatio: `${aspect}` }} role="alert">
        {state === "unsupported" ? (
          <div className="max-w-[260px] space-y-2 text-sm">
            <p className="font-semibold">This browser can&apos;t play this clip</p>
            <p className="opacity-80">
              It came from the phone as {mime === "video/quicktime" ? "an iPhone .mov (HEVC)" : mime}. Ask {clientFirst ?? "the client"} to set the iPhone camera to “Most Compatible”, or open it in Safari on a Mac.
            </p>
            <a href={src} download className="inline-block font-medium underline">
              Download the clip
            </a>
          </div>
        ) : (
          <div className="max-w-[260px] space-y-3 text-sm">
            <p className="font-semibold">Couldn&apos;t load this clip</p>
            <p className="opacity-80">Check your connection, then try again.</p>
            <button
              type="button"
              onClick={() => {
                setState("ok");
                setAttempt((a) => a + 1);
              }}
              className="rounded-lg bg-card px-3 py-1.5 font-medium text-ink"
            >
              Try again
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className={`relative mx-auto ${box} overflow-hidden rounded-xl bg-black`} style={{ aspectRatio: `${aspect}` }}>
        <video
          key={`${src}-${attempt}`}
          ref={video}
          src={src}
          playsInline
          preload="metadata"
          aria-label={label}
          className="h-full w-full object-contain"
          onLoadedMetadata={(e) => {
            const v = e.currentTarget;
            setDuration(v.duration);
            if (v.videoWidth && v.videoHeight) setAspect(v.videoWidth / v.videoHeight);
            v.playbackRate = speed;
          }}
          onTimeUpdate={(e) => {
            if (!playing) {
              setT(e.currentTarget.currentTime);
              onTime?.(e.currentTarget.currentTime);
            }
          }}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => setPlaying(false)}
          onError={() => setState("error")}
          onClick={tool ? undefined : toggle}
        />
        <svg
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="none"
          className={`absolute inset-0 h-full w-full ${tool ? "cursor-crosshair touch-none" : "pointer-events-none"}`}
          aria-hidden
          onPointerDown={(e) => {
            if (!tool) return;
            video.current?.pause();
            e.currentTarget.setPointerCapture(e.pointerId);
            const p = point(e);
            setDraft({ tool, points: [p, p] });
          }}
          onPointerMove={(e) => {
            if (!tool || !draft) return;
            const p = point(e);
            setDraft(tool === "pen" ? { ...draft, points: [...draft.points, p] } : { ...draft, points: [draft.points[0] as [number, number], p] });
          }}
          onPointerUp={() => {
            if (draft) {
              const [a, b] = [draft.points[0], draft.points[draft.points.length - 1]] as [[number, number], [number, number]];
              const size = Math.hypot(a[0] - b[0], a[1] - b[1]);
              if (size > 0.01 || draft.points.length > 3) onShape?.(draft);
            }
            setDraft(null);
          }}
        >
          {all.map((s, i) => (
            <Shape key={i} s={s} W={W} H={H} />
          ))}
        </svg>
        {tool ? <p className="pointer-events-none absolute inset-x-0 top-0 bg-[color-mix(in_srgb,black_55%,transparent)] px-3 py-1.5 text-center text-xs text-white">Drawing: drag on the frame</p> : null}
      </div>

      <div className="relative pt-3">
        {duration
          ? comments.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  video.current?.pause();
                  seek(c.at);
                }}
                aria-label={`Jump to the comment at ${clipTime(c.at)}: ${c.text}`}
                title={`${clipTime(c.at)} ${c.text}`}
                className="absolute top-0 h-3 w-3 -translate-x-1/2 rounded-full border-2 border-card bg-brand"
                style={{ left: `${(c.at / duration) * 100}%` }}
              />
            ))
          : null}
        <input
          type="range"
          min={0}
          max={duration || 0}
          step={FRAME}
          value={Math.min(t, duration || 0)}
          onChange={(e) => seek(Number(e.target.value))}
          aria-label="Position in the clip"
          aria-valuetext={clipTime(t)}
          className="w-full accent-[var(--brand)]"
        />
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <button type="button" onClick={toggle} aria-label={playing ? "Pause" : "Play"} className="grid h-10 w-10 place-items-center rounded-lg bg-ink text-card">
          {playing ? (
            <svg width="14" height="14" viewBox="0 0 14 14" fill="currentColor" aria-hidden>
              <rect x="2" y="1" width="3.5" height="12" rx="1" />
              <rect x="8.5" y="1" width="3.5" height="12" rx="1" />
            </svg>
          ) : (
            <Icon name="play" size={16} />
          )}
        </button>
        <button type="button" onClick={() => step(-FRAME)} aria-label="Back one frame" title="Back one frame (,)" className="grid h-10 w-10 place-items-center rounded-lg border border-line text-muted hover:bg-surface hover:text-ink">
          <Icon name="chevron" size={14} className="rotate-180" />
        </button>
        <button type="button" onClick={() => step(FRAME)} aria-label="Forward one frame" title="Forward one frame (.)" className="grid h-10 w-10 place-items-center rounded-lg border border-line text-muted hover:bg-surface hover:text-ink">
          <Icon name="chevron" size={14} />
        </button>
        <span className="tnum px-1 font-mono text-sm" aria-live="off">
          {clipTime(t)} <span className="text-muted">/ {clipTime(duration)}</span>
        </span>
        <div className="ml-auto flex items-center gap-1" role="group" aria-label="Playback speed">
          {SPEEDS.map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={speed === s}
              onClick={() => {
                setSpeed(s);
                if (video.current) video.current.playbackRate = s;
              }}
              className={`tnum min-h-9 rounded-md px-2 font-mono text-xs ${speed === s ? "bg-ink text-card" : "text-muted hover:bg-surface"}`}
            >
              {s}×
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function Shape({ s, W, H }: { s: DrawShape; W: number; H: number }) {
  const p = s.points.map(([x, y]) => [x * W, y * H] as const);
  const stroke = { stroke: "var(--brand)", strokeWidth: 8, fill: "none", strokeLinecap: "round" as const, strokeLinejoin: "round" as const, vectorEffect: "non-scaling-stroke" as const };
  const style = { ...stroke, strokeWidth: 3 };
  if (s.tool === "pen") return <polyline points={p.map(([x, y]) => `${x},${y}`).join(" ")} {...style} />;
  const [a, b] = [p[0], p[p.length - 1]] as [readonly [number, number], readonly [number, number]];
  if (s.tool === "line") return <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} {...style} />;
  return <circle cx={a[0]} cy={a[1]} r={Math.hypot(b[0] - a[0], b[1] - a[1])} {...style} />;
}

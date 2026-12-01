"use client";

// Draws a story onto a <canvas> for download as PNG. No library: colours and fonts are read from
// the design tokens on the page, so the image matches the brand wherever the tokens change.

import type { StoryPhoto, StoryTemplate } from "@/lib/data";
import { dayMonth, VERIFIED_MARK, type Figure } from "@/lib/stories";
import { BODY_PATH } from "./StoryVisuals";

export type StoryFormat = "feed" | "story";
export const FORMAT_SIZE: Record<StoryFormat, { w: number; h: number; label: string }> = {
  feed: { w: 1080, h: 1350, label: "feed post" },
  story: { w: 1080, h: 1920, label: "story" },
};

export type StoryDrawModel = {
  coachName: string;
  name: string;
  goal: string;
  template: StoryTemplate;
  figures: Figure[];
  timeline: { date: string; label: string }[];
  quote: string;
  before: StoryPhoto | null;
  after: StoryPhoto | null;
  blurFaces: boolean;
};

type Palette = { bg: string; card: string; surface: string; line: string; ink: string; muted: string; faint: string; brand: string; onBrand: string; success: string };

function palette(): Palette {
  const s = getComputedStyle(document.documentElement);
  const v = (n: string) => s.getPropertyValue(n).trim();
  return {
    bg: v("--bg"),
    card: v("--card"),
    surface: v("--surface"),
    line: v("--border"),
    ink: v("--text"),
    muted: v("--text-muted"),
    faint: v("--text-faint"),
    brand: v("--brand"),
    onBrand: v("--on-brand"),
    success: v("--success"),
  };
}

function fonts() {
  const sans = getComputedStyle(document.body).fontFamily || "sans-serif";
  const monoVar = getComputedStyle(document.documentElement).getPropertyValue("--font-mono").trim();
  return { sans, mono: monoVar ? `${monoVar}, monospace` : "monospace" };
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Wraps text to a width; returns the lines. */
function wrap(ctx: CanvasRenderingContext2D, text: string, width: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > width && line) {
      lines.push(line);
      line = w;
    } else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

function photo(ctx: CanvasRenderingContext2D, p: Palette, f: { sans: string; mono: string }, x: number, y: number, w: number, h: number, ph: StoryPhoto | null, caption: string, blur: boolean) {
  const capH = 56;
  roundRect(ctx, x, y, w, h - capH, 24);
  ctx.fillStyle = p.surface;
  ctx.fill();
  if (ph) {
    // The 48×80 outline, scaled to fit the frame.
    const box = h - capH - 60;
    const scale = Math.min((w - 60) / 48, box / 80);
    const ox = x + (w - 48 * scale) / 2;
    const oy = y + (h - capH - 80 * scale) / 2;
    ctx.save();
    ctx.translate(ox, oy);
    ctx.scale(scale, scale);
    ctx.strokeStyle = p.faint;
    ctx.fillStyle = p.faint;
    ctx.lineWidth = 1.6;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.stroke(new Path2D(BODY_PATH));
    if (blur) {
      // A solid patch hides the face even where the canvas blur filter is unsupported.
      ctx.filter = "blur(3px)";
      ctx.beginPath();
      ctx.arc(24, 10, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.filter = "none";
    } else {
      ctx.beginPath();
      ctx.arc(24, 10, 7, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.fillStyle = p.muted;
  ctx.font = `500 30px ${f.mono}`;
  ctx.textAlign = "center";
  ctx.fillText(ph ? `${caption} · ${dayMonth(ph.date)}` : caption, x + w / 2, y + h - 14);
  ctx.textAlign = "left";
}

function figureRow(ctx: CanvasRenderingContext2D, p: Palette, f: { sans: string; mono: string }, figures: Figure[], x: number, y: number, w: number) {
  const items = figures.slice(0, 3);
  if (!items.length) return;
  const col = w / items.length;
  items.forEach((fig, i) => {
    const cx = x + col * i;
    ctx.fillStyle = p.muted;
    ctx.font = `500 30px ${f.sans}`;
    ctx.fillText(fig.label, cx, y + 30);
    ctx.fillStyle = p.ink;
    ctx.font = `500 64px ${f.mono}`;
    ctx.fillText(fig.value, cx, y + 104);
  });
}

/** Draws the whole card. Every figure comes from the model, which comes from the client's logs. */
export function drawStory(canvas: HTMLCanvasElement, format: StoryFormat, m: StoryDrawModel) {
  const { w: W, h: H } = FORMAT_SIZE[format];
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const p = palette();
  const f = fonts();
  const pad = 72;
  ctx.textBaseline = "alphabetic";

  ctx.fillStyle = p.bg;
  ctx.fillRect(0, 0, W, H);

  // Brand band: who coached, who it is about, and the goal.
  const band = format === "story" ? 420 : 320;
  ctx.fillStyle = p.brand;
  ctx.fillRect(0, 0, W, band);
  ctx.fillStyle = p.onBrand;
  ctx.globalAlpha = 0.85;
  ctx.font = `600 34px ${f.sans}`;
  ctx.fillText(`Coached by ${m.coachName}`, pad, band - 196);
  ctx.globalAlpha = 1;
  ctx.font = `700 84px ${f.sans}`;
  ctx.fillText(m.name, pad, band - 100);
  ctx.globalAlpha = 0.85;
  ctx.font = `500 40px ${f.sans}`;
  ctx.fillText(m.goal, pad, band - 44);
  ctx.globalAlpha = 1;

  const top = band + 64;
  const footer = H - 120;
  const inner = W - pad * 2;

  if (m.template === "before-after") {
    const rowH = m.figures.length ? 140 : 0;
    const ph = footer - top - rowH - 40;
    const gap = 32;
    const pw = (inner - gap) / 2;
    photo(ctx, p, f, pad, top, pw, ph, m.before, "Before", m.blurFaces);
    photo(ctx, p, f, pad + pw + gap, top, pw, ph, m.after, "After", m.blurFaces);
    figureRow(ctx, p, f, m.figures, pad, top + ph + 40, inner);
  } else if (m.template === "numbers") {
    const items = m.figures.slice(0, 4);
    const cols = items.length > 1 ? 2 : 1;
    const rows = Math.ceil(items.length / cols) || 1;
    const gap = 32;
    const cw = (inner - gap * (cols - 1)) / cols;
    const ch = Math.min(360, (footer - top - 40 - gap * (rows - 1)) / rows);
    items.forEach((fig, i) => {
      const x = pad + (i % cols) * (cw + gap);
      const y = top + Math.floor(i / cols) * (ch + gap);
      roundRect(ctx, x, y, cw, ch, 28);
      ctx.fillStyle = p.card;
      ctx.fill();
      ctx.strokeStyle = p.line;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = p.muted;
      ctx.font = `500 34px ${f.sans}`;
      ctx.fillText(fig.label, x + 40, y + 70);
      ctx.fillStyle = p.ink;
      ctx.font = `500 104px ${f.mono}`;
      ctx.fillText(fig.value, x + 40, y + 70 + 120);
      ctx.fillStyle = p.muted;
      ctx.font = `400 28px ${f.sans}`;
      wrap(ctx, fig.detail, cw - 80).slice(0, 2).forEach((l, k) => ctx.fillText(l, x + 40, y + 70 + 180 + k * 38));
    });
  } else if (m.template === "timeline") {
    const steps = m.timeline.slice(0, 7);
    const step = Math.min(150, (footer - top - 40) / Math.max(1, steps.length));
    steps.forEach((s, i) => {
      const y = top + i * step;
      ctx.fillStyle = i === steps.length - 1 ? p.brand : p.ink;
      ctx.beginPath();
      ctx.arc(pad + 14, y + 24, 14, 0, Math.PI * 2);
      ctx.fill();
      if (i < steps.length - 1) {
        ctx.fillStyle = p.line;
        ctx.fillRect(pad + 12, y + 44, 4, step - 40);
      }
      ctx.fillStyle = p.muted;
      ctx.font = `500 28px ${f.mono}`;
      ctx.fillText(dayMonth(s.date), pad + 60, y + 14);
      ctx.fillStyle = p.ink;
      ctx.font = `600 44px ${f.sans}`;
      ctx.fillText(s.label, pad + 60, y + 66);
    });
  } else {
    ctx.fillStyle = p.brand;
    ctx.font = `700 200px ${f.sans}`;
    ctx.fillText("“", pad - 10, top + 150);
    ctx.fillStyle = p.ink;
    const size = format === "story" ? 64 : 56;
    ctx.font = `600 ${size}px ${f.sans}`;
    const lines = wrap(ctx, m.quote, inner).slice(0, format === "story" ? 12 : 8);
    lines.forEach((l, i) => ctx.fillText(l, pad, top + 220 + i * size * 1.3));
    const after = top + 220 + lines.length * size * 1.3 + 40;
    ctx.fillStyle = p.muted;
    ctx.font = `500 34px ${f.sans}`;
    ctx.fillText(`— ${m.name}`, pad, after);
    if (after + 200 < footer) figureRow(ctx, p, f, m.figures, pad, Math.max(after + 60, footer - 180), inner);
  }

  // Footer: the verified mark.
  ctx.fillStyle = p.line;
  ctx.fillRect(pad, footer, inner, 2);
  ctx.strokeStyle = p.success;
  ctx.lineWidth = 6;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(pad, footer + 60);
  ctx.lineTo(pad + 14, footer + 74);
  ctx.lineTo(pad + 40, footer + 46);
  ctx.stroke();
  ctx.fillStyle = p.muted;
  ctx.font = `500 32px ${f.sans}`;
  ctx.fillText(VERIFIED_MARK, pad + 60, footer + 72);
}

/** Draws the story and saves it as a PNG through a download link. */
export async function downloadStory(format: StoryFormat, model: StoryDrawModel, fileBase: string): Promise<boolean> {
  try {
    await document.fonts?.ready;
  } catch {
    // Fonts not ready: the system fallback draws instead.
  }
  const canvas = document.createElement("canvas");
  drawStory(canvas, format, model);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) return false;
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${fileBase}-${format}-${FORMAT_SIZE[format].w}x${FORMAT_SIZE[format].h}.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return true;
}

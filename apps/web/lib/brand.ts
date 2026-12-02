// White-label (Phase 10, screens): the coach's own name, logo and colours. Pure helpers; the
// brand waits in this browser until the backend stores it and serves it on the coach's domain.

import { contrastRatio } from "./domain";

export type Brand = {
  /** Shown instead of "Arcwell" in the workspace, PDFs and emails. Empty = Arcwell. */
  name: string;
  /** "#rrggbb"; empty = the Arcwell colour. */
  primary: string;
  accent: string;
  /** A data: URL of the logo, small enough to keep in the browser. */
  logo: string | null;
  domain: string;
};

export const EMPTY_BRAND: Brand = { name: "", primary: "", accent: "", logo: null, domain: "" };

/** Browser key where the brand waits until the backend stores it. */
export const BRAND_KEY = "arcwell.brand";

/** Logos are kept in the browser for now, so they stay small. */
export const MAX_LOGO_BYTES = 200 * 1024;

const HEX = /^#[0-9a-f]{6}$/i;

export function parseBrand(raw: string | null): Brand | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<Brand>;
    if (typeof v.name !== "string" || typeof v.primary !== "string" || typeof v.accent !== "string" || typeof v.domain !== "string") return null;
    if (v.logo !== null && (typeof v.logo !== "string" || !v.logo.startsWith("data:image/"))) return null;
    return { name: v.name, primary: v.primary, accent: v.accent, logo: v.logo, domain: v.domain };
  } catch {
    return null;
  }
}

/** Whether anything differs from the Arcwell brand. */
export const brandIsSet = (b: Brand) => !!(b.name.trim() || HEX.test(b.primary) || HEX.test(b.accent) || b.logo);

/** The name to show: the coach's workspace name, or Arcwell. */
export const brandName = (b: Brand | null) => b?.name.trim() || "Arcwell";

/**
 * Colour tokens to override for this brand. The primary is used for buttons and the active menu
 * item with white text, and for brand-coloured text on white, so it is only applied when white
 * on it (and it on white) reads at 4.5:1 or better. Otherwise the Arcwell colour stays.
 */
export function brandVars(b: Brand, onBrand = "#ffffff"): Record<string, string> {
  const out: Record<string, string> = {};
  if (HEX.test(b.primary) && contrastRatio(onBrand, b.primary) >= 4.5) {
    out["--brand"] = b.primary;
    out["--brand-ink"] = b.primary;
    out["--brand-hover"] = `color-mix(in srgb, ${b.primary} 88%, black)`;
    out["--brand-press"] = `color-mix(in srgb, ${b.primary} 76%, black)`;
    out["--tint-brand"] = `color-mix(in srgb, ${b.primary} 10%, white)`;
    out["--focus"] = b.primary;
  }
  if (HEX.test(b.accent)) out["--accent-2"] = b.accent;
  return out;
}

/** White-label is part of the Business and Elite plans. */
export const hasWhiteLabel = (plan: string) => plan === "Business" || plan === "Elite";

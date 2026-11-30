import type { Config } from "tailwindcss";
import defaultTheme from "tailwindcss/defaultTheme";
import { WIDE_PX } from "./lib/breakpoints";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    // `lg` is the wide-shell breakpoint, shared with lib/breakpoints.ts.
    screens: { ...defaultTheme.screens, lg: `${WIDE_PX}px` },
    extend: {
      colors: {
        bg: "var(--bg)",
        surface: "var(--surface)",
        raised: "var(--raised)",
        card: "var(--card)",
        nav: "var(--nav)",
        navRaised: "var(--nav-raised)",
        navLine: "var(--nav-line)",
        navText: "var(--nav-text)",
        navMuted: "var(--nav-muted)",
        navFaint: "var(--nav-faint)",
        brandInk: "var(--brand-ink)",
        brandPress: "var(--brand-press)",
        ink: "var(--text)",
        muted: "var(--text-muted)",
        faint: "var(--text-faint)",
        brand: "var(--brand)",
        brandHover: "var(--brand-hover)",
        onBrand: "var(--on-brand)",
        success: "var(--success)",
        warning: "var(--warning)",
        danger: "var(--danger)",
        line: "var(--border)",
        strong: "var(--strong)",
        focus: "var(--focus)",
        accent2: "var(--accent-2)",
        training: "var(--pillar-training)",
        nutrition: "var(--pillar-nutrition)",
        recovery: "var(--pillar-recovery)",
        tintBrand: "var(--tint-brand)",
        tintSuccess: "var(--tint-success)",
        tintWarning: "var(--tint-warning)",
        tintInfo: "var(--tint-info)",
      },
      fontFamily: {
        sans: ["var(--font-sans)", "Plus Jakarta Sans", "system-ui", "-apple-system", "Segoe UI", "Roboto", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
      },
      boxShadow: {
        sm: "var(--shadow-sm)",
        md: "var(--shadow-md)",
      },
      fontSize: {
        // Readable first (2026-11-30 redesign): body copy is 15 px and nothing is under 12 px.
        // 2xs and xs are both 12 px so older labels can't shrink below the floor.
        "2xs": ["12px", { lineHeight: "16px" }],
        xs: ["12px", { lineHeight: "18px" }],
        sm: ["13px", { lineHeight: "20px" }],
        base: ["15px", { lineHeight: "22px" }],
        md: ["16px", { lineHeight: "24px" }],
        lg: ["17px", { lineHeight: "26px" }],
        xl: ["21px", { lineHeight: "28px" }],
        "2xl": ["26px", { lineHeight: "32px" }],
        "3xl": ["30px", { lineHeight: "38px" }],
        "4xl": ["36px", { lineHeight: "42px" }],
      },
      borderRadius: {
        sm: "6px",
        md: "8px",
        lg: "12px",
        xl: "16px",
      },
      spacing: {
        0.5: "2px",
        1.5: "6px",
        2.5: "10px",
        4.5: "18px",
        11: "44px",
      },
      transitionTimingFunction: {
        quiet: "cubic-bezier(0.2, 0, 0, 1)",
      },
    },
  },
  plugins: [],
};

export default config;

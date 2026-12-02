"use client";

import { useEffect, useRef, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "./icons";

/**
 * Section tabs: switch between parts of one screen (Business, Library, Settings, a client).
 * Underlined, so they never look like filters. Left and right arrows move between tabs.
 */
export function Tabs<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: { key: T; label: string; count?: number }[];
  onChange: (v: T) => void;
  label: string;
}) {
  const move = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const by = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!by) return;
    e.preventDefault();
    const next = options[(i + by + options.length) % options.length];
    if (next) {
      onChange(next.key);
      requestAnimationFrame(() => document.getElementById(`tab-${next.key}`)?.focus());
    }
  };
  return (
    <div className="-mx-1 mb-6 overflow-x-auto border-b border-line px-1" role="tablist" aria-label={label}>
      <div className="flex gap-6">
        {options.map((o, i) => {
          const on = o.key === value;
          return (
            <button
              key={o.key}
              id={`tab-${o.key}`}
              type="button"
              role="tab"
              aria-selected={on}
              tabIndex={on ? 0 : -1}
              onClick={() => onChange(o.key)}
              onKeyDown={(e) => move(e, i)}
              className={`-mb-px inline-flex min-h-11 items-center gap-2 whitespace-nowrap border-b-2 text-md transition-colors duration-[120ms] ease-quiet ${
                on ? "border-brand font-semibold text-ink" : "border-transparent text-muted hover:text-ink"
              }`}
            >
              {o.label}
              {typeof o.count === "number" ? (
                <span className={`tnum grid min-w-5 place-items-center rounded-full px-1.5 font-mono text-xs ${on ? "bg-brand text-onBrand" : "bg-surface text-muted"}`}>{o.count}</span>
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([tabindex="-1"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * What every pop-up needs: focus moves in (to `first`, or the first field), Tab and Shift+Tab
 * cycle inside, Escape closes, and focus goes back to what opened it on close. Callers may pass a
 * new onClose each render; the latest is used without re-running the setup, which would pull
 * focus back to the first field on every keystroke.
 */
export function useModal(ref: RefObject<HTMLElement | null>, onClose: () => void, first = "input, select, textarea, button:not([data-close])") {
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    (ref.current?.querySelector<HTMLElement>(first) ?? ref.current?.querySelector<HTMLElement>(FOCUSABLE))?.focus();
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") {
        close.current();
        return;
      }
      if (e.key !== "Tab" || !ref.current) return;
      const items = [...ref.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.getClientRects().length > 0);
      const head = items[0];
      const tail = items[items.length - 1];
      if (!head || !tail) return;
      const inside = ref.current.contains(document.activeElement);
      if (e.shiftKey && (document.activeElement === head || !inside)) {
        e.preventDefault();
        tail.focus();
      } else if (!e.shiftKey && (document.activeElement === tail || !inside)) {
        e.preventDefault();
        head.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      before?.focus?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}

/**
 * The one dialog, built on useModal, announced with its title. Every pop-up in the app uses
 * this or useModal.
 */
export function Dialog({ title, onClose, children, wide = false }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useModal(ref, onClose);
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-[color-mix(in_srgb,var(--text)_50%,transparent)] p-4" role="dialog" aria-modal="true" aria-label={title} onClick={onClose}>
      <div ref={ref} className={`max-h-[calc(100vh-32px)] w-full overflow-y-auto rounded-xl border border-line bg-card p-6 shadow-md ${wide ? "max-w-3xl" : "max-w-md"}`} onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-start justify-between gap-4">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button type="button" data-close onClick={onClose} aria-label="Close" className="-mr-2 -mt-1 grid h-10 w-10 shrink-0 place-items-center rounded-lg text-muted hover:bg-surface hover:text-ink">
            <Icon name="close" size={16} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}


/**
 * Links between the pages of one area, drawn like Tabs. Used where an area spans several
 * addresses (Plans: workouts, diet plans, library), so each page keeps its own link.
 */
export function SectionNav({ label, links }: { label: string; links: { href: string; label: string }[] }) {
  const path = usePathname() ?? "";
  // The longest matching link wins, so /coach/plans/diet doesn't also light up /coach/plans.
  const current = links
    .filter((l) => path === l.href || path.startsWith(`${l.href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;
  return (
    <nav aria-label={label} className="-mx-1 mb-6 overflow-x-auto border-b border-line px-1">
      <ul className="flex gap-6">
        {links.map((l) => {
          const on = l.href === current;
          return (
            <li key={l.href}>
              <Link
                href={l.href}
                aria-current={on ? "page" : undefined}
                className={`-mb-px inline-flex min-h-11 items-center whitespace-nowrap border-b-2 text-md transition-colors duration-[120ms] ease-quiet ${
                  on ? "border-brand font-semibold text-ink" : "border-transparent text-muted hover:text-ink"
                }`}
              >
                {l.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** The three pages of Plans. */
export const PLANS_LINKS = [
  { href: "/coach/plans", label: "Workouts" },
  { href: "/coach/plans/diet", label: "Diet plans" },
  { href: "/coach/library", label: "Exercise and food library" },
];

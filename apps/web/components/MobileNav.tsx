"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Icon, type IconName } from "./icons";
import { useOnline } from "./hooks";
import { isActive, navItems, useLiveCounts, type NavCounts } from "./Sidebar";

/** Business and the coach's own settings sit behind More; the five daily jobs are one tap away. */
const MORE: { href: string; label: string; icon: IconName }[] = [
  { href: "/coach/business", label: "Business", icon: "briefcase" },
  { href: "/coach/settings", label: "Settings", icon: "settings" },
  { href: "/coach/billing", label: "Your Arcwell plan", icon: "rupee" },
];

const active = (path: string, href: string) => isActive(path, { href });

/** Below 1024 px the rail gives way to a bottom tab bar with the same names as the rail. */
export function MobileNav({ counts }: { counts: NavCounts }) {
  const path = usePathname() ?? "/coach";
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);
  const moreActive = MORE.some((m) => active(path, m.href));
  const live = useLiveCounts(counts);
  const MAIN = navItems(live).filter((i) => i.href !== "/coach/business");

  return (
    <>
      {open ? (
        <div className="fixed inset-0 z-30 bg-[color-mix(in_srgb,var(--text)_40%,transparent)] lg:hidden" onClick={() => setOpen(false)} aria-hidden />
      ) : null}
      {open ? (
        <div id="more-menu" className="fixed inset-x-3 bottom-20 z-40 rounded-xl border border-line bg-card p-2 shadow-md lg:hidden" role="menu">
          {MORE.map((m) => (
            <Link key={m.href} href={m.href} role="menuitem" className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-md ${active(path, m.href) ? "bg-tintBrand font-medium text-brandInk" : "hover:bg-surface"}`}>
              <Icon name={m.icon} size={18} className="text-muted" />
              {m.label}
            </Link>
          ))}
        </div>
      ) : null}
      <nav aria-label="Main" className="material fixed inset-x-0 bottom-0 z-30 border-t border-line bg-[color-mix(in_srgb,var(--card)_90%,transparent)] pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden print:hidden">
        <ul className="grid grid-cols-6">
          {MAIN.map((m) => {
            const on = isActive(path, m);
            return (
              <li key={m.href}>
                <Link href={m.href} aria-current={on ? "page" : undefined} className={`relative flex min-h-14 flex-col items-center justify-center gap-0.5 py-1.5 text-2xs ${on ? "font-semibold text-brandInk" : "text-muted"}`}>
                  <Icon name={m.icon} size={21} />
                  {m.label}
                  {m.badge ? (
                    <span className="tnum absolute right-[calc(50%-20px)] top-1 grid h-4 min-w-4 place-items-center rounded-full bg-brand px-1 font-mono text-2xs leading-none text-onBrand">
                      {m.badge}
                      <span className="sr-only"> waiting</span>
                    </span>
                  ) : null}
                </Link>
              </li>
            );
          })}
          <li>
            <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-controls={open ? "more-menu" : undefined} className={`flex min-h-14 w-full flex-col items-center justify-center gap-0.5 py-1.5 text-2xs ${open || moreActive ? "font-semibold text-brandInk" : "text-muted"}`}>
              <Icon name="more" size={20} className="[stroke-width:3]" />
              More
            </button>
          </li>
        </ul>
      </nav>
    </>
  );
}

/** A thin banner whenever the browser loses its connection. */
export function OfflineBanner() {
  const online = useOnline();
  if (online) return null;
  return (
    <p role="status" className="border-b border-warning bg-tintWarning px-6 py-2 text-center text-sm text-warning print:hidden">
      You&apos;re offline. You can keep reading; anything you save or send is held until the connection is back.
    </p>
  );
}

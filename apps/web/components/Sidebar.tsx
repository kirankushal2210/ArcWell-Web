"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon, type IconName } from "./icons";
import { Avatar } from "./ui";
import type { PlanUsage } from "@/lib/domain";

type Item = { href: string; label: string; icon: IconName; badge?: number; also?: string[] };

/** Counts shown beside menu items, from the coach's data. */
export type NavCounts = { checkIns: number; unread: number };

/**
 * Six places, named for the job, the same on the laptop and the phone (2026-11-30 redesign).
 * Plans covers workouts, diet plans and the library; Settings sits with the coach's name.
 */
export function navItems(counts: NavCounts): Item[] {
  return [
    { href: "/coach/today", label: "Today", icon: "sun" },
    { href: "/coach", label: "Clients", icon: "users" },
    { href: "/coach/check-ins", label: "Check-ins", icon: "check", badge: counts.checkIns },
    { href: "/coach/plans", label: "Plans", icon: "list", also: ["/coach/library"] },
    { href: "/coach/messages", label: "Messages", icon: "message", badge: counts.unread },
    { href: "/coach/business", label: "Business", icon: "briefcase" },
  ];
}

/** Clients stays selected on a client's own pages; Plans on the library; others own their path. */
export function isActive(path: string, item: { href: string; also?: string[] }): boolean {
  if (item.href === "/coach") return path === "/coach" || path.startsWith("/coach/clients");
  return [item.href, ...(item.also ?? [])].some((h) => path === h || path.startsWith(`${h}/`));
}

/** The mark: an arc over a bar, a loaded barbell seen side-on. */
export function BrandMark({ size = 28 }: { size?: number }) {
  return (
    <span
      className="grid shrink-0 place-items-center rounded-lg bg-brand text-onBrand shadow-sm"
      style={{ width: size, height: size }}
      aria-hidden
    >
      <svg width={size * 0.62} height={size * 0.62} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round">
        <path d="M4 17a8 8 0 0 1 16 0" />
        <path d="M3 20h18" />
      </svg>
    </span>
  );
}

export function Sidebar({ coach, usage, counts }: { coach: { name: string; email: string; plan: string }; usage: PlanUsage; counts: NavCounts }) {
  const path = usePathname() ?? "/coach";
  return (
    <aside className="flex w-[248px] shrink-0 flex-col bg-nav px-3 py-4 text-navText" aria-label="Coach workspace">
      <Link href="/coach/today" className="flex items-center gap-2.5 rounded-lg px-2 py-1 transition-colors duration-[120ms] ease-quiet hover:bg-navRaised">
        <BrandMark />
        <span className="min-w-0">
          <span className="block truncate text-md font-semibold leading-5 tracking-[-0.01em]">Arcwell</span>
          <span className="block truncate text-xs leading-4 text-navMuted">Coach workspace</span>
        </span>
      </Link>

      <nav className="mt-6 flex-1 overflow-y-auto" aria-label="Main">
        <ul className="space-y-1">
          {navItems(counts).map((item) => {
            const active = isActive(path, item);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`group flex h-11 items-center gap-3 rounded-lg px-3 text-md transition-[background-color,color,transform] duration-[120ms] ease-quiet active:scale-[0.98] ${
                    active ? "bg-brand font-semibold text-onBrand shadow-sm" : "text-navMuted hover:bg-navRaised hover:text-navText"
                  }`}
                >
                  <Icon name={item.icon} size={19} className={active ? "text-onBrand" : "text-navFaint group-hover:text-navText"} />
                  <span className="flex-1 truncate">{item.label}</span>
                  {item.badge ? (
                    <span
                      className={`tnum grid h-6 min-w-6 place-items-center rounded-full px-1.5 font-mono text-xs font-medium ${
                        active ? "bg-card text-brandInk" : "bg-navRaised text-navText"
                      }`}
                    >
                      {item.badge}
                      <span className="sr-only"> waiting</span>
                    </span>
                  ) : null}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <Link href="/coach/billing" className="block rounded-xl border border-navLine bg-navRaised p-3 transition-colors duration-[120ms] ease-quiet hover:border-navMuted">
        <div className="flex items-baseline justify-between">
          <span className="text-sm font-medium">{coach.plan} plan</span>
          <span className="tnum font-mono text-xs text-navMuted">
            {usage.active} / {usage.limit}
            <span className="sr-only"> active clients</span>
          </span>
        </div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-navLine" aria-hidden>
          <div className={`h-full rounded-full ${usage.over ? "bg-brand" : "bg-navText"}`} style={{ width: `${usage.pct}%` }} />
        </div>
        <p className="mt-2 text-xs text-navMuted">
          {usage.over ? `${usage.active - usage.limit} over your plan's limit` : `${usage.limit - usage.active} client places left`}
        </p>
      </Link>

      <Link
        href="/coach/settings"
        aria-current={path.startsWith("/coach/settings") ? "page" : undefined}
        className={`mt-3 flex h-12 items-center gap-2.5 rounded-lg px-2 transition-colors duration-[120ms] ease-quiet hover:bg-navRaised ${path.startsWith("/coach/settings") ? "bg-navRaised" : ""}`}
      >
        <Avatar name={coach.name} size={30} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-base font-semibold leading-5">{coach.name}</span>
          <span className="block truncate text-xs leading-4 text-navMuted">Settings</span>
        </span>
        <Icon name="settings" size={17} className="text-navMuted" />
      </Link>
    </aside>
  );
}

"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { searchClients, shortDate } from "@/lib/domain";
import { Icon, type IconName } from "./icons";
import { Avatar, Button, Kbd } from "./ui";
import { Dialog } from "./controls";
import { planDraftCount, sessionKeys } from "@/lib/session";

const TITLES: { match: (p: string) => boolean; title: string }[] = [
  { match: (p) => p === "/coach", title: "Clients" },
  { match: (p) => p.startsWith("/coach/today"), title: "Today" },
  { match: (p) => p.startsWith("/coach/check-ins"), title: "Check-ins" },
  { match: (p) => p.startsWith("/coach/plans"), title: "Plans" },
  { match: (p) => p.startsWith("/coach/messages"), title: "Messages" },
  { match: (p) => p.startsWith("/coach/business"), title: "Business" },
  { match: (p) => p.startsWith("/coach/library"), title: "Plans" },
  { match: (p) => p.startsWith("/coach/settings"), title: "Settings" },
  { match: (p) => p.startsWith("/coach/clients"), title: "Clients" },
  { match: (p) => p.startsWith("/coach/get-started"), title: "Get started" },
  { match: (p) => p.startsWith("/coach/billing"), title: "Your Arcwell plan" },
];

/**
 * A translucent material over the scrolling content. It names where you are in small type,
 * so the page's own heading is the only large title on screen.
 */
type Findable = { id: string; name: string; goal: string; email: string };

export function Topbar({ coachName, clients }: { coachName: string; clients: Findable[] }) {
  const path = usePathname() ?? "/coach";
  const title = TITLES.find((t) => t.match(path))?.title ?? "Clients";
  // The date is set after mount so the server and browser never disagree around midnight.
  const [today, setToday] = useState<string | null>(null);
  useEffect(() => setToday(shortDate(new Date())), []);

  return (
    <header className="material print:hidden sticky top-0 z-10 flex h-14 shrink-0 items-center gap-4 border-b border-line bg-[color-mix(in_srgb,var(--bg)_82%,transparent)] px-6 backdrop-blur-md backdrop-saturate-150">
      <p className="flex min-w-0 items-center gap-2 text-base">
        <span className="truncate font-semibold">{title}</span>
      </p>

      <div className="ml-auto flex items-center gap-3">
        {today ? <span className="tnum hidden font-mono text-sm text-muted lg:inline">{today}</span> : null}
        <ClientSearch clients={clients} />
        <AccountMenu name={coachName} />
      </div>
    </header>
  );
}

/** The avatar opens the coach menu: profile, plan and billing, sign out. */
function AccountMenu({ name }: { name: string }) {
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState<{ drafts: number } | null>(null);
  const router = useRouter();

  const askSignOut = () => {
    setOpen(false);
    let drafts = 0;
    try {
      drafts = planDraftCount(Object.keys(window.sessionStorage));
    } catch {
      // Without storage there are no drafts to lose.
    }
    setConfirm({ drafts });
  };

  const signOut = () => {
    // Drafts and print hand-overs belong to this coach: a shared computer must not keep them.
    try {
      for (const k of sessionKeys(Object.keys(window.sessionStorage))) window.sessionStorage.removeItem(k);
    } catch {
      // Nothing stored, nothing to clear.
    }
    router.push("/sign-in?ended=signed-out");
  };
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    ref.current?.querySelector<HTMLElement>("a")?.focus();
    const onDown = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  const items: { href: string; label: string; icon: IconName }[] = [
    { href: "/coach/settings", label: "Profile and settings", icon: "settings" },
    { href: "/coach/billing", label: "Plan and billing", icon: "rupee" },
  ];
  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-haspopup="menu" aria-expanded={open} aria-label={`Account menu for ${name}`} className="rounded-full transition-transform duration-[120ms] ease-quiet active:scale-95">
        <Avatar name={name} size={32} />
      </button>
      {open ? (
        <div role="menu" className="absolute right-0 top-11 z-30 w-56 rounded-xl border border-line bg-card p-1.5 shadow-md">
          <p className="border-b border-line px-2.5 pb-2 pt-1 text-sm">
            <span className="block font-medium">{name}</span>
          </p>
          {items.map((i) => (
            <Link key={i.href} href={i.href} role="menuitem" onClick={() => setOpen(false)} className="mt-1 flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-base hover:bg-surface focus:bg-surface">
              <Icon name={i.icon} size={15} className="text-muted" />
              {i.label}
            </Link>
          ))}
          <button type="button" role="menuitem" onClick={askSignOut} className="mt-1 flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-base hover:bg-surface focus:bg-surface">
            <Icon name="logout" size={15} className="text-muted" />
            Sign out
          </button>
        </div>
      ) : null}
      {confirm ? (
        <Dialog title="Sign out of Arcwell?" onClose={() => setConfirm(null)}>
          <p className="text-base text-muted">
            {confirm.drafts
              ? `You have unsaved plan changes for ${confirm.drafts} ${confirm.drafts === 1 ? "client" : "clients"}. Signing out clears them from this computer. Save them first if you want to keep them.`
              : "Everything is saved. Signing out clears your drafts from this computer, so it's safe on a shared one."}
          </p>
          <div className="mt-6 flex justify-end gap-2">
            {confirm.drafts ? (
              <Button variant="secondary" onClick={() => { setConfirm(null); router.push("/coach/plans"); }}>
                Go to my plans
              </Button>
            ) : (
              <Button variant="secondary" onClick={() => setConfirm(null)}>
                Stay signed in
              </Button>
            )}
            <Button onClick={signOut}>Sign out</Button>
          </div>
        </Dialog>
      ) : null}
    </div>
  );
}

/**
 * Find a client from anywhere: type a name, goal or email, pick with the arrows and Enter.
 * Ctrl+K (⌘K on a Mac) jumps here from any screen.
 */
function ClientSearch({ clients }: { clients: Findable[] }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [sel, setSel] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const results = searchClients(clients, q);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        input.current?.focus();
        setOpen(true);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);
  useEffect(() => setSel(0), [q]);

  const go = (id: string) => {
    setQ("");
    setOpen(false);
    input.current?.blur();
    router.push(`/coach/clients/${id}`);
  };

  return (
    <div className="relative hidden md:block">
      <label className="flex h-10 items-center gap-2 rounded-lg border border-line bg-card px-3 text-muted shadow-sm transition-colors duration-[120ms] ease-quiet focus-within:border-brand hover:border-strong">
        <Icon name="search" size={16} />
        <input
          ref={input}
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 120)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setSel((i) => Math.min(results.length - 1, i + 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setSel((i) => Math.max(0, i - 1));
            } else if (e.key === "Enter" && results[sel]) {
              e.preventDefault();
              go(results[sel].id);
            } else if (e.key === "Escape") {
              setQ("");
              input.current?.blur();
            }
          }}
          role="combobox"
          aria-expanded={open && q.trim().length > 0}
          aria-controls={open && q.trim() ? "client-search-results" : undefined}
          aria-activedescendant={open && results[sel] ? `cs-${results[sel].id}` : undefined}
          aria-label="Find a client"
          placeholder="Find a client"
          className="w-44 bg-transparent text-base text-ink outline-none placeholder:text-faint focus:outline-none xl:w-56"
        />
        <Kbd>Ctrl K</Kbd>
      </label>
      {open && q.trim() ? (
        <ul id="client-search-results" role="listbox" aria-label="Clients found" className="absolute right-0 top-12 z-40 w-80 rounded-xl border border-line bg-card p-1.5 shadow-md">
          {results.length === 0 ? (
            <li className="px-3 py-3 text-base text-muted">No client matches “{q.trim()}”.</li>
          ) : (
            results.map((c, i) => (
              <li
                key={c.id}
                id={`cs-${c.id}`}
                role="option"
                aria-selected={i === sel}
                onMouseDown={(e) => {
                  e.preventDefault();
                  go(c.id);
                }}
                onMouseEnter={() => setSel(i)}
                className={`flex cursor-pointer items-center gap-3 rounded-lg px-2.5 py-2 ${i === sel ? "bg-surface" : ""}`}
              >
                <Avatar name={c.name} size={30} />
                <span className="min-w-0">
                  <span className="block truncate text-base font-semibold">{c.name}</span>
                  <span className="block truncate text-sm text-muted">{c.goal}</span>
                </span>
              </li>
            ))
          )}
        </ul>
      ) : null}
    </div>
  );
}

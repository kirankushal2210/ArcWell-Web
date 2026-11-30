"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { APPLICATIONS_KEY, localIsoDate, parseApplications, relativeDay, type Application } from "@/lib/domain";
import { buttonClass } from "./ui";
import { Icon } from "./icons";

/**
 * Today's card for the coach page: shows only when new applications have arrived. Applications are read from this browser until the backend stores them.
 */
export function NewApplications() {
  const [apps, setApps] = useState<Application[] | null>(null);
  useEffect(() => {
    const read = (raw: string | null) => setApps(parseApplications(raw));
    try {
      read(window.localStorage.getItem(APPLICATIONS_KEY));
    } catch {
      setApps([]);
    }
    const onStorage = (e: StorageEvent) => e.key === APPLICATIONS_KEY && read(e.newValue);
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  // Nothing until the browser has been read, so the card never flashes the wrong message.
  if (apps === null || apps.length === 0) return null;
  const latest = apps[apps.length - 1];

  return (
    <div className="mb-6 flex flex-wrap items-center gap-4 rounded-xl border border-line bg-card p-4 shadow-sm" role="status">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-tintBrand text-brandInk" aria-hidden>
        <Icon name="send" size={17} />
      </span>
      <div className="min-w-[200px] flex-1">
            <p className="text-md font-semibold">
              <span className="tnum font-mono">{apps.length}</span> {apps.length === 1 ? "application" : "applications"} from your coach page
            </p>
            <p className="text-base text-muted">
              Latest: {latest?.answers.name ?? "someone"} via {latest?.source}, {relativeDay(latest ? localIsoDate(latest.at) : null).toLowerCase()}. Each one is a new lead with every answer kept.
            </p>
          </div>
          <Link href="/coach/business?tab=leads" className={buttonClass("secondary")}>
            Open leads <Icon name="chevron" size={14} />
          </Link>
    </div>
  );
}

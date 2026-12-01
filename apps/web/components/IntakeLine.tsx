"use client";

import Link from "next/link";
import type { BuilderIntake } from "@/lib/intake";
import { FlagIcon } from "./IntakeProfile";

/**
 * One line from the client's intake for a builder header: diet, allergies, injuries,
 * equipment, days. A red flag shows as an icon and words, linking to the answers. Nothing
 * renders when there is no intake.
 */
export function IntakeLine({ clientId, info, warning }: { clientId: string; info: BuilderIntake | null; warning?: string | null }) {
  if (!info) return null;
  return (
    <div className="mt-1 space-y-1 text-sm">
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="text-muted">Intake:</span>
        <span className="text-ink">{info.line || "—"}</span>
        {info.flagWord ? (
          <Link href={`/coach/clients/${clientId}?tab=intake`} className="inline-flex items-center gap-1 rounded-full bg-tintBrand px-2 font-medium text-brandInk hover:underline">
            <FlagIcon size={13} />
            {info.flagWord}
            {info.cleared ? ", cleared by doctor" : ""}
          </Link>
        ) : null}
      </p>
      {warning ? (
        <p className="flex items-start gap-1.5 font-medium text-warning" role="note">
          <FlagIcon size={13} className="mt-1 shrink-0" />
          {warning}
        </p>
      ) : null}
    </div>
  );
}

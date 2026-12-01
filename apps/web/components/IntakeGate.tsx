"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import type { DoctorClearance } from "@/lib/data";
import { CLEARANCE_KEY, isClearedForAI, parseClearance, type RedFlag } from "@/lib/intake";
import { RedFlagList } from "./IntakeProfile";
import { Card, Skeleton, buttonClass } from "./ui";

/**
 * Holds back AI drafting while the client has a red flag without a doctor's clearance. A
 * clearance recorded on the profile in this browser session counts too, until the server keeps it.
 */
export function IntakeGate({
  clientId,
  firstName,
  flags,
  clearance,
  answersFrom,
  children,
}: {
  clientId: string;
  firstName: string;
  flags: RedFlag[];
  clearance: DoctorClearance | null;
  answersFrom: string | undefined;
  children: ReactNode;
}) {
  const clearedOnServer = isClearedForAI(flags, clearance, answersFrom);
  const [state, setState] = useState<"checking" | "cleared" | "blocked">(clearedOnServer ? "cleared" : "checking");

  useEffect(() => {
    if (clearedOnServer) return;
    let local: DoctorClearance | null = null;
    try {
      local = parseClearance(window.sessionStorage.getItem(CLEARANCE_KEY(clientId)));
    } catch {
      local = null;
    }
    setState(isClearedForAI(flags, local, answersFrom) ? "cleared" : "blocked");
  }, [clearedOnServer, clientId, flags, answersFrom]);

  if (state === "cleared") return <>{children}</>;
  if (state === "checking") return <Skeleton lines={4} />;
  return (
    <Card className="max-w-2xl space-y-4">
      <div>
        <p className="text-lg font-semibold">Drafting waits for a doctor&apos;s clearance</p>
        <p className="mt-1 text-base text-muted">
          {firstName}&apos;s intake has {flags.length === 1 ? "a red flag" : `${flags.length} red flags`}. Record that a doctor cleared them to train, then come back for a draft.
        </p>
      </div>
      <RedFlagList flags={flags} />
      <Link href={`/coach/clients/${clientId}?tab=intake`} className={buttonClass("primary")}>
        Record clearance on {firstName}&apos;s intake
      </Link>
    </Card>
  );
}

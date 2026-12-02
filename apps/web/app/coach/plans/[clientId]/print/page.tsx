import { hasWhiteLabel } from "@/lib/brand";
import { isoLocal } from "@/lib/domain";
import { blockOf, currentWeek } from "@/lib/blocks";
import { notFound } from "next/navigation";
import { TrainingPlanPrint } from "@/components/PlanPrint";
import { COACH, LIBRARY, PLANS, findClient } from "@/lib/data";

export const metadata = { title: "Training plan PDF — Arcwell" };

/** A client's training plan as an A4 document: print it or "Save as PDF" and send it. */
export default async function TrainingPlanPrintPage({ params }: { params: Promise<{ clientId: string }> }) {
  const { clientId } = await params;
  const client = findClient(clientId);
  if (!client) notFound();

  const plan = PLANS.find((p) => p.clientId === client.id);
  const today = isoLocal(new Date());

  return (
    <TrainingPlanPrint
      client={{ id: client.id, name: client.name, goal: client.goal }}
      coach={{ name: COACH.name, email: COACH.email, branded: hasWhiteLabel(COACH.plan) }}
      today={today}
      savedDays={plan ? currentWeek(plan) : []}
      week={plan?.week ?? 1}
      weeks={plan && plan.status !== "none" ? blockOf(plan).length : plan?.weeks ?? 8}
      library={LIBRARY.map(({ name, demo, cues }) => ({ name, demo, cues }))}
    />
  );
}

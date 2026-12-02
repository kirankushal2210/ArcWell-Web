import { hasWhiteLabel } from "@/lib/brand";
import { notFound } from "next/navigation";
import { DietPlanPrint } from "@/components/PlanPrint";
import { COACH, FOODS, MEAL_SLOTS, findClient, findIntake } from "@/lib/data";
import { intakeDietLine, latestVersion } from "@/lib/intake";
import { dietTargets, isoLocal } from "@/lib/domain";

export const metadata = { title: "Diet plan PDF — Arcwell" };

/** A client's day of eating as an A4 document, from the diet builder or the sample day. */
export default async function DietPlanPrintPage({ params }: { params: Promise<{ clientId: string }> }) {
  const { clientId } = await params;
  const client = findClient(clientId);
  if (!client) notFound();

  return (
    <DietPlanPrint
      client={{ id: client.id, name: client.name, goal: client.goal }}
      coach={{ name: COACH.name, email: COACH.email, branded: hasWhiteLabel(COACH.plan) }}
      today={isoLocal(new Date())}
      foods={FOODS}
      slots={MEAL_SLOTS}
      targets={dietTargets(client)}
      dietLine={intakeDietLine(latestVersion(findIntake(client.id))?.answers ?? null)}
      diet={latestVersion(findIntake(client.id))?.answers.diet ?? null}
    />
  );
}

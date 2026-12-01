import { SectionNav, PLANS_LINKS } from "@/components/controls";
import { PlansBoard } from "@/components/PlansBoard";
import { PageTitle } from "@/components/ui";
import { INTAKES, LIBRARY, PLANS, PLAN_TEMPLATES } from "@/lib/data";
import { builderIntake } from "@/lib/intake";

export const metadata = { title: "Workouts — Arcwell" };

/** `?client={id}` opens that client's plan, e.g. from "Edit plan" on a client profile. */
export default async function PlansPage({ searchParams }: { searchParams: Promise<{ client?: string }> }) {
  const { client } = await searchParams;
  const needs = PLANS.filter((p) => p.status === "none").length;
  return (
    <>
      <PageTitle title="Plans" sub={needs ? `${needs} ${needs === 1 ? "client needs" : "clients need"} a workout plan` : "Every client has a workout plan"} />
      <SectionNav label="Plans" links={PLANS_LINKS} />
      <PlansBoard plans={PLANS} templates={PLAN_TEMPLATES} library={LIBRARY} initialClientId={client} intakes={Object.fromEntries(INTAKES.map((r) => [r.clientId, builderIntake(r)]))} />
    </>
  );
}

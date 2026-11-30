import { SectionNav, PLANS_LINKS } from "@/components/controls";
import { DietBuilder } from "@/components/LibraryWorkspace";
import { PageTitle } from "@/components/ui";
import { CLIENTS, FOODS, INTAKES, MEAL_SLOTS } from "@/lib/data";
import { builderIntake } from "@/lib/intake";

export const metadata = { title: "Diet plans — Arcwell" };

/** Plans → Diet plans: a client's day, meal by meal, from Indian foods in household measures. */
export default function DietPlansPage() {
  return (
    <>
      <PageTitle title="Plans" sub="Build a client's day meal by meal; totals update as you go" />
      <SectionNav label="Plans" links={PLANS_LINKS} />
      <DietBuilder foods={FOODS} clients={CLIENTS} slots={MEAL_SLOTS} intakes={Object.fromEntries(INTAKES.map((r) => [r.clientId, builderIntake(r)]))} />
    </>
  );
}

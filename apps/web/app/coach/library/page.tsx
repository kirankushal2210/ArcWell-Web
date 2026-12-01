import { SectionNav, PLANS_LINKS } from "@/components/controls";
import { LibraryWorkspace } from "@/components/LibraryWorkspace";
import { PageTitle } from "@/components/ui";
import { FOODS, LIBRARY, RECIPES } from "@/lib/data";

export const metadata = { title: "Exercise and food library — Arcwell" };

/** Plans → library: the exercises, Indian foods and recipes that plans are built from. */
export default function LibraryPage() {
  return (
    <>
      <PageTitle title="Plans" sub="The exercises, foods and recipes you build plans from" />
      <SectionNav label="Plans" links={PLANS_LINKS} />
      <LibraryWorkspace exercises={LIBRARY} foods={FOODS} recipes={RECIPES} />
    </>
  );
}

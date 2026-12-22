import { Card, LinkButton, PageHeader } from "@/components/ui";
import { RecipeForm } from "@/components/master-forms";
import { createRecipe } from "@/server/recipes";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/session";
import { MANAGEMENT, allowed, editIn } from "@/lib/permissions";

export default async function NewRecipePage() {
  const user = await requireRole(MANAGEMENT, editIn("recipes"));
  const items = await prisma.item.findMany({ where: { isActive: true }, orderBy: { name: "asc" } });
  return (
    <div>
      <PageHeader title="New recipe" actions={<LinkButton href="/masters/recipes" variant="secondary">Cancel</LinkButton>} />
      <Card className="p-6">
        <RecipeForm
          action={createRecipe}
          items={items}
          canCreateItems={allowed(user, MANAGEMENT, editIn("masters"))}
        />
      </Card>
    </div>
  );
}

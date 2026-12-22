import type { ItemType } from "@prisma/client";
import { Card, LinkButton, PageHeader } from "@/components/ui";
import { ItemForm } from "@/components/master-forms";
import { createItem } from "@/server/items";
import { requireRole } from "@/lib/session";
import { MANAGEMENT, editIn } from "@/lib/permissions";
import { ITEM_TYPES } from "@/lib/divisions";
import { listNavBrands } from "@/server/brand-section";

export default async function NewItemPage({
  searchParams,
}: {
  searchParams: Promise<{ brand?: string; type?: string }>;
}) {
  await requireRole(MANAGEMENT, editIn("masters"));
  const sp = await searchParams;
  const brands = await listNavBrands();
  const brandId = brands.some((b) => b.id === sp.brand) ? sp.brand : undefined;
  const type = ITEM_TYPES.some((t) => t.value === sp.type) ? (sp.type as ItemType) : undefined;
  return (
    <div>
      <PageHeader
        title="New item"
        subtitle="Add a raw, packing, finished or traded SKU."
        actions={<LinkButton href="/masters/items" variant="secondary">Cancel</LinkButton>}
      />
      <Card className="p-6">
        <ItemForm action={createItem} brands={brands} seed={{ type, brandId }} />
      </Card>
    </div>
  );
}

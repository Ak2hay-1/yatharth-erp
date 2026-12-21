"use client";

import type { Brand, BusinessDivision } from "@prisma/client";
import { ActionForm } from "@/components/action-form";
import { SubmitButton } from "@/components/submit-button";
import { Field, Input, Select, Textarea } from "@/components/ui";

export function BrandForm({
  action,
  division,
  brand,
  principals = [],
}: {
  action: (formData: FormData) => Promise<unknown> | void;
  division: BusinessDivision;
  brand?: Pick<Brand, "name" | "code" | "notes" | "principalId">;
  principals?: { id: string; name: string }[];
}) {
  const distribution = division === "DISTRIBUTION";
  return (
    <ActionForm action={action} className="grid gap-4 md:grid-cols-2">
      <Field label="Brand name">
        <Input name="name" required defaultValue={brand?.name} placeholder={distribution ? "Brand you distribute" : "Your patty brand"} />
      </Field>
      <Field label="Short code (optional)">
        <Input name="code" defaultValue={brand?.code} placeholder="YTH" maxLength={12} />
      </Field>
      {distribution ? (
        <Field label="Principal (supplier you buy this brand from)" className="md:col-span-2">
          <Select name="principalId" defaultValue={brand?.principalId ?? ""}>
            <option value="">Not set</option>
            {principals.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
        </Field>
      ) : null}
      <Field label="Notes" className="md:col-span-2">
        <Textarea name="notes" defaultValue={brand?.notes} placeholder="Territory, margins agreed, contacts…" />
      </Field>
      <div className="md:col-span-2">
        <SubmitButton>{brand ? "Save brand" : "Add brand"}</SubmitButton>
      </div>
    </ActionForm>
  );
}

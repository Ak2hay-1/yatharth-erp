"use client";

import { useState } from "react";
import type { Role } from "@prisma/client";
import { Field, Select } from "@/components/ui";
import { AREAS, type Access } from "@/lib/permissions";

const ROLE_CHOICES: { value: Role; label: string }[] = [
  { value: "LIMITED", label: "Limited staff — only the sections you choose" },
  { value: "STAFF", label: "Staff — all day-to-day sections" },
  { value: "ADMIN", label: "Admin — day-to-day, money, reports and masters" },
  { value: "SUPER_ADMIN", label: "Super Admin — everything, including delete" },
];

/** Role picker for the user forms. For limited staff it also asks what each section allows. */
export function AccessFields({ role = "LIMITED", access = {} }: { role?: Role; access?: Access }) {
  const [current, setCurrent] = useState<Role>(role);
  return (
    <div className="space-y-3">
      <Field label="Role">
        <Select name="role" value={current} onChange={(e) => setCurrent(e.target.value as Role)}>
          {ROLE_CHOICES.map((r) => (
            <option key={r.value} value={r.value}>
              {r.label}
            </option>
          ))}
        </Select>
      </Field>
      {current === "LIMITED" ? (
        <fieldset className="rounded-2xl border border-line p-3">
          <legend className="px-1 text-xs font-semibold uppercase tracking-wide text-muted">What they can open</legend>
          <ul className="divide-y divide-line/70">
            {AREAS.map((area) => {
              const viewOnly = "viewOnly" in area;
              const options = [
                { value: "none", label: "No" },
                { value: "view", label: "View" },
                ...(viewOnly ? [] : [{ value: "edit", label: "Add & edit" }]),
              ];
              return (
                <li key={area.key} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-2.5">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-ink">{area.label}</div>
                    <div className="text-xs text-muted">{area.hint}</div>
                  </div>
                  <div className="flex gap-1" role="radiogroup" aria-label={area.label}>
                    {options.map((o) => (
                      <label key={o.value} className="cursor-pointer">
                        <input
                          type="radio"
                          name={`access.${area.key}`}
                          value={o.value}
                          defaultChecked={(access[area.key] ?? "none") === o.value}
                          className="peer sr-only"
                        />
                        <span className="inline-flex min-h-9 items-center rounded-full border border-line px-3 text-xs font-semibold text-muted peer-checked:border-ink peer-checked:bg-ink peer-checked:text-card peer-focus-visible:ring-2 peer-focus-visible:ring-saffron/40">
                          {o.label}
                        </span>
                      </label>
                    ))}
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="mt-2 text-xs text-muted">
            Limited staff can&apos;t cancel or reverse confirmed records, and only a Super Admin can delete.
          </p>
        </fieldset>
      ) : null}
    </div>
  );
}

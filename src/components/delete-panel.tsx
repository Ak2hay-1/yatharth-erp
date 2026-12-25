"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Badge, Button, Card } from "@/components/ui";
import { DELETE_KINDS, type DeletePlan, type DeleteRef } from "@/lib/delete-kinds";
import { confirmDelete, includeLinked } from "@/server/deletion-actions";

export function DeletePanel({ first, plan: initial, backHref }: { first: DeleteRef; plan: DeletePlan; backHref: string }) {
  const [refs, setRefs] = useState<DeleteRef[]>([first]);
  const [plan, setPlan] = useState(initial);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();

  const blocked = plan.blockers.length > 0;
  const linkedCount = new Set(plan.blockers.flatMap((b) => b.linked.map((l) => `${l.kind}:${l.id}`))).size;
  const stuck = plan.blockers.some((b) => b.linked.length === 0);
  const count = plan.records.length;

  function addLinked() {
    setError("");
    start(async () => {
      const result = await includeLinked(refs);
      if ("error" in result) {
        setError(result.error);
        return;
      }
      setRefs(result.refs);
      setPlan(result.plan);
    });
  }

  function remove() {
    setError("");
    start(async () => {
      const result = await confirmDelete(refs, plan.fingerprint);
      if ("error" in result) setError(result.error);
      // On success the page reloads itself and shows that the record is gone.
      else router.refresh();
    });
  }

  return (
    <div className="max-w-3xl space-y-4">
      {blocked ? (
        <Card className="border-saffron/40 p-5">
          <h2 className="font-display mb-2 text-lg font-bold">Other records depend on this</h2>
          <ul className="list-disc space-y-1 pl-5 text-sm">
            {plan.blockers.map((b) => (
              <li key={b.text}>{b.text}</li>
            ))}
          </ul>
          {linkedCount > 0 && !stuck ? (
            <div className="mt-4">
              <Button type="button" variant="secondary" disabled={pending} onClick={addLinked}>
                {pending ? "Checking…" : "Add everything linked to the list"}
              </Button>
              <p className="mt-2 text-xs text-muted">You&apos;ll see the full list before anything is deleted.</p>
            </div>
          ) : null}
        </Card>
      ) : null}

      <Card className="p-5">
        <h2 className="font-display mb-3 text-lg font-bold">{count === 1 ? "This goes" : `These ${count} records go`}</h2>
        <ul className="max-h-96 divide-y divide-line/70 overflow-y-auto text-sm">
          {plan.records.map((r) => (
            <li key={`${r.kind}:${r.id}`} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 py-2">
              <Badge>{DELETE_KINDS[r.kind].one}</Badge>
              <span className="font-semibold">{r.label}</span>
              <span className="text-muted">{r.detail}</span>
            </li>
          ))}
        </ul>
        {plan.effects.length > 0 ? (
          <>
            <h3 className="mb-2 mt-5 text-sm font-semibold">What changes with it</h3>
            <ul className="list-disc space-y-1 pl-5 text-sm">
              {plan.effects.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          </>
        ) : null}
        <p className="mt-5 text-sm text-muted">
          Deleted numbers are not used again. Uploaded files are removed for good. If you only want to stop a record
          counting, cancel or deactivate it instead.
        </p>
        {error ? (
          <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-bad" role="alert">
            {error}
          </p>
        ) : null}
        <div className="mt-5 flex flex-wrap gap-2">
          <Button type="button" variant="danger" disabled={pending || blocked} onClick={remove}>
            {pending ? "Working…" : count === 1 ? "Delete for good" : `Delete all ${count} for good`}
          </Button>
          <Button type="button" variant="secondary" disabled={pending} onClick={() => router.push(backHref)}>
            Keep it
          </Button>
        </div>
      </Card>
    </div>
  );
}

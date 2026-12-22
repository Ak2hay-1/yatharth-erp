"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button, Card, Field, Input } from "@/components/ui";
import { CLEAR_PHRASE } from "@/lib/clear-phrase";
import { clearEverything, undoClear } from "@/server/clear-data-actions";

const errorBox = "mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-bad";

export function ClearDataPanel({
  groups,
  total,
  fingerprint,
  kept,
  websiteProducts,
  websiteSyncOn,
}: {
  groups: { label: string; count: number }[];
  total: number;
  fingerprint: string;
  kept: string;
  websiteProducts: number;
  websiteSyncOn: boolean;
}) {
  const [backedUp, setBackedUp] = useState(false);
  const [phrase, setPhrase] = useState("");
  const [hideWebsite, setHideWebsite] = useState(false);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();
  const ready = backedUp && phrase.trim().toUpperCase() === CLEAR_PHRASE;

  function clear() {
    setError("");
    start(async () => {
      const result = await clearEverything({ fingerprint, phrase, hideWebsite });
      if ("error" in result) setError(result.error);
      // On success the page reloads itself and shows the result.
      else router.refresh();
    });
  }

  return (
    <div className="max-w-3xl space-y-4">
      <Card className="p-6">
        <h2 className="font-display mb-3 text-lg font-bold">{total} records go</h2>
        <ul className="grid gap-x-8 text-sm sm:grid-cols-2">
          {groups.map((g) => (
            <li key={g.label} className="flex justify-between border-b border-line/70 py-2">
              <span>{g.label}</span>
              <span className="font-semibold">{g.count}</span>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-sm">
          <strong>Kept:</strong> {kept}.
        </p>
        <p className="mt-2 text-sm text-muted">
          Order, invoice and other numbers start again at 0001. Uploaded photos and files stay in storage with the saved
          copy, but nothing in the ERP shows them.
        </p>
      </Card>

      <Card className="space-y-5 p-6">
        <div>
          <h2 className="font-display mb-1 text-lg font-bold">1. Download a backup</h2>
          <p className="mb-3 text-sm text-muted">
            It holds every record above, including customer details, so keep it somewhere private. The ERP also keeps its
            own copy.
          </p>
          <a
            href="/api/settings/backup"
            download
            onClick={() => setBackedUp(true)}
            className="inline-flex items-center justify-center rounded-full border border-line bg-card px-4 py-2 text-sm font-semibold text-ink hover:bg-soft"
          >
            Download backup
          </a>
        </div>

        <div>
          <h2 className="font-display mb-1 text-lg font-bold">2. Choose what happens on yatharthafoods.in</h2>
          <p className="text-sm text-muted">
            The website keeps its own copy of your products, so they stay up as they are unless you tick this. After the
            clear-out, the ERP can only change a product there once you add an item with the same SKU.
          </p>
          <label className="mt-3 flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              className="mt-0.5 accent-[var(--saffron,#fe7733)]"
              checked={hideWebsite}
              disabled={!websiteSyncOn}
              onChange={(e) => setHideWebsite(e.target.checked)}
            />
            <span>
              Also take my products off the website ({websiteProducts} active now). They come down at the next website
              sync, within a day.
              {websiteSyncOn ? null : " Website sync is off, so this isn't available."}
            </span>
          </label>
        </div>

        <div>
          <h2 className="font-display mb-1 text-lg font-bold">3. Confirm</h2>
          <Field label={`Type ${CLEAR_PHRASE}`} className="max-w-sm">
            <Input value={phrase} onChange={(e) => setPhrase(e.target.value)} autoComplete="off" />
          </Field>
          {error ? (
            <p className={errorBox} role="alert">
              {error}
            </p>
          ) : null}
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Button type="button" variant="danger" disabled={!ready || pending} onClick={clear}>
              {pending ? "Clearing…" : `Clear all ${total} records`}
            </Button>
            {!backedUp ? <span className="text-xs text-muted">Download the backup first.</span> : null}
          </div>
        </div>
      </Card>
    </div>
  );
}

export function UndoClearPanel() {
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <div className="mt-4">
      <p className="mb-3 text-sm text-muted">
        Changed your mind? You can put everything back until the first new entry is made.
      </p>
      <Button
        type="button"
        variant="secondary"
        disabled={pending}
        onClick={() => {
          setError("");
          start(async () => {
            const result = await undoClear();
            if ("error" in result) setError(result.error);
            else router.refresh();
          });
        }}
      >
        {pending ? "Putting it back…" : "Put everything back"}
      </Button>
      {error ? (
        <p className={errorBox} role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

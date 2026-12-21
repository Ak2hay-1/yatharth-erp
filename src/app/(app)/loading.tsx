/**
 * Shown the moment a menu link is clicked, while the server builds the next page.
 * Without it the old page stayed frozen until the new one was fully ready.
 */
export default function Loading() {
  return (
    <div aria-busy="true" aria-live="polite" className="animate-pulse">
      <span className="sr-only">Loading…</span>
      <div className="mb-6 h-9 w-64 max-w-full rounded-2xl bg-line" />
      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-24 rounded-3xl border border-line bg-card" />
        ))}
      </div>
      <div className="rounded-3xl border border-line bg-card p-5">
        <div className="mb-4 h-5 w-40 rounded-xl bg-line" />
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="mb-3 h-4 rounded-lg bg-line/70" />
        ))}
      </div>
    </div>
  );
}

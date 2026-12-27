/** Facts set out the way they are printed on the back of a pack. */
export function BackOfPack({ title, rows, className = "" }: { title: string; rows: Array<[string, React.ReactNode]>; className?: string }) {
  return (
    <div className={`rounded-pack border-[3px] border-ink bg-white p-5 text-ink sm:p-7 ${className}`}>
      <p className="border-b-[6px] border-ink pb-2 text-2xl font-extrabold leading-tight">{title}</p>
      <dl className="data">
        {rows.map(([term, value]) => (
          <div key={term} className="grid grid-cols-[8.5rem_minmax(0,1fr)] gap-4 border-b border-ink/25 py-2.5 last:border-0 last:pb-0 sm:grid-cols-[11rem_minmax(0,1fr)]">
            <dt className="font-medium text-muted">{term}</dt>
            <dd className="font-bold">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

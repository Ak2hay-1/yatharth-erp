/** Food marks as printed on Indian packs: green dot for veg, brown triangle for non-veg. */
export function VegMark({ veg, className = "" }: { veg: boolean; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 text-sm font-semibold ${veg ? "text-veg" : "text-nonveg"} ${className}`}>
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden className="shrink-0">
        <rect x="1" y="1" width="14" height="14" rx="1.5" fill="#fff" stroke="currentColor" strokeWidth="2" />
        {veg ? <circle cx="8" cy="8" r="3.4" fill="currentColor" /> : <path d="M8 4.2l4 7.2H4z" fill="currentColor" />}
      </svg>
      {veg ? "Veg" : "Non-veg"}
    </span>
  );
}

/** The wave printed across the packs, used as the edge between two colour fields. */
export function Wave({ className = "", flip = false }: { className?: string; flip?: boolean }) {
  return (
    <svg
      viewBox="0 0 1440 90"
      preserveAspectRatio="none"
      aria-hidden
      className={`block h-[clamp(28px,6vw,90px)] w-full ${flip ? "-scale-y-100" : ""} ${className}`}
      fill="currentColor"
    >
      <path d="M0 18C210 18 330 78 640 78S1130 6 1440 26V90H0z" />
    </svg>
  );
}

export function WhatsAppIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden className="shrink-0">
      <path d="M20.5 3.5A11 11 0 0 0 2.1 17.2L1 23l5.9-1.1A11 11 0 0 0 20.5 3.5zm-8.5 17a9 9 0 0 1-4.6-1.3l-.3-.2-3.5.7.7-3.4-.2-.3A9 9 0 1 1 12 20.5zm5-6.7c-.3-.1-1.6-.8-1.8-.9s-.4-.1-.6.1-.7.9-.8 1-.3.2-.6.1a7.4 7.4 0 0 1-2.2-1.4 8.2 8.2 0 0 1-1.5-1.9c-.2-.3 0-.4.1-.6l.4-.5.2-.3a.5.5 0 0 0 0-.5c0-.1-.6-1.4-.8-1.9s-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.8 12 12 0 0 0 4.5 4 15 15 0 0 0 1.5.6 3.6 3.6 0 0 0 1.7.1 2.7 2.7 0 0 0 1.8-1.3 2.2 2.2 0 0 0 .2-1.3c-.1-.1-.3-.2-.6-.3z" />
    </svg>
  );
}

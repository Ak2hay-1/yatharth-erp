import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from "react";
import { cn } from "@/lib/utils";

export function Card({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("rounded-3xl border border-line bg-card shadow-[0_1px_2px_rgba(35,38,44,0.04)]", className)}>
      {children}
    </div>
  );
}

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">{title}</h1>
        {subtitle ? <p className="mt-1 text-sm text-muted">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </div>
  );
}

export function Label({ children }: { children: ReactNode }) {
  return <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted">{children}</label>;
}

export function Field({
  label,
  children,
  className,
}: {
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <Label>{label}</Label>
      {children}
    </div>
  );
}

const control =
  "w-full rounded-xl border border-line bg-card px-3 py-2 text-sm text-ink outline-none transition focus:border-saffron focus:ring-2 focus:ring-saffron/20";

export function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={cn(control, props.className)} />;
}

export function Select(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={cn(control, props.className)} />;
}

export function Textarea(props: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={cn(control, "min-h-20", props.className)} />;
}

export function Button({
  children,
  variant = "primary",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
}) {
  const styles = {
    primary: "bg-ink text-card hover:opacity-90",
    secondary: "border border-line bg-card text-ink hover:bg-soft",
    ghost: "text-ink hover:bg-soft",
    danger: "bg-bad text-white hover:opacity-90",
  } as const;
  return (
    <button
      {...props}
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-full px-4 py-2 text-sm font-semibold disabled:opacity-50",
        styles[variant],
        props.className,
      )}
    >
      {children}
    </button>
  );
}

export function LinkButton({
  href,
  children,
  variant = "primary",
}: {
  href: string;
  children: ReactNode;
  variant?: "primary" | "secondary";
}) {
  const styles =
    variant === "primary"
      ? "bg-ink text-card hover:opacity-90"
      : "border border-line bg-card text-ink hover:bg-soft";
  return (
    <a
      href={href}
      className={cn("inline-flex items-center justify-center gap-2 rounded-full px-4 py-2 text-sm font-semibold", styles)}
    >
      {children}
    </a>
  );
}

export function Badge({
  children,
  tone = "neutral",
}: {
  children: ReactNode;
  tone?: "neutral" | "ok" | "warn" | "bad" | "draft";
}) {
  const map = {
    ok: "bg-sprout text-ink",
    warn: "bg-saffron/15 text-saffron",
    bad: "bg-red-50 text-bad",
    draft: "bg-soft text-muted",
    neutral: "bg-soft text-ink",
  } as const;
  return (
    <span className={cn("inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold", map[tone])}>
      {children}
    </span>
  );
}

export function StatusBadge({
  status,
  paid,
  total,
  label: labelOverride,
}: {
  status: string;
  paid?: number;
  total?: number;
  label?: string;
}) {
  const settled =
    status === "CONFIRMED" && paid != null && total != null && total > 0 && paid + 0.05 >= total;
  const text = labelOverride ?? (settled ? "PAID" : status);
  const tone =
    settled || status === "CONFIRMED" || status === "COMPLETED"
      ? "ok"
      : status === "DRAFT"
        ? "draft"
        : status === "CANCELLED"
          ? "bad"
          : "neutral";
  return <Badge tone={tone}>{text}</Badge>;
}

export function Table({ children }: { children: ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] text-left text-sm">{children}</table>
    </div>
  );
}

export function Th({ children, className }: { children?: ReactNode; className?: string }) {
  return (
    <th className={cn("border-b border-line px-3 py-2 text-xs font-semibold uppercase tracking-wide text-muted", className)}>
      {children}
    </th>
  );
}

export function Td({ children, className }: { children?: ReactNode; className?: string }) {
  return <td className={cn("border-b border-line/70 px-3 py-2.5 align-top", className)}>{children}</td>;
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="px-3 py-10 text-center text-sm text-muted">{children}</p>;
}

export type Tint = "peach" | "lavender" | "mint" | "lime" | "sky";

const TINTS: Record<Tint, { card: string; icon: string }> = {
  peach: { card: "bg-tint-peach", icon: "text-accent-peach" },
  lavender: { card: "bg-tint-lavender", icon: "text-accent-lavender" },
  mint: { card: "bg-tint-mint", icon: "text-accent-mint" },
  lime: { card: "bg-tint-lime", icon: "text-accent-lime" },
  sky: { card: "bg-tint-sky", icon: "text-accent-sky" },
};

/** Pastel figure card: icon, big value, label and an optional hint or change line. */
export function StatCard({
  icon,
  value,
  label,
  hint,
  tint = "peach",
  trend,
  className,
}: {
  icon?: ReactNode;
  value: string;
  label: string;
  hint?: ReactNode;
  tint?: Tint;
  /** Change vs a previous period, in percent. Shown green when up, red when down. */
  trend?: { pct: number | null; label: string };
  className?: string;
}) {
  const t = TINTS[tint];
  return (
    <div className={cn("rounded-3xl p-5", t.card, className)}>
      <div className="flex items-start gap-4">
        {icon ? (
          <div className={cn("grid size-11 shrink-0 place-items-center rounded-full bg-card/80", t.icon)}>{icon}</div>
        ) : null}
        <div className="min-w-0">
          <div className="font-display text-2xl font-bold leading-tight text-ink">{value}</div>
          <div className="mt-0.5 text-sm text-muted">{label}</div>
          {trend ? <TrendLine pct={trend.pct} label={trend.label} /> : null}
          {hint ? <div className="mt-1 text-xs text-muted">{hint}</div> : null}
        </div>
      </div>
    </div>
  );
}

export function TrendLine({ pct, label }: { pct: number | null; label: string }) {
  if (pct == null || !Number.isFinite(pct)) {
    return <div className="mt-1.5 text-xs font-medium text-muted">No figure for {label}</div>;
  }
  const up = pct >= 0;
  return (
    <div className={cn("mt-1.5 text-xs font-semibold", up ? "text-accent-lime" : "text-bad")}>
      {up ? "↗" : "↘"} {Math.abs(pct).toFixed(1)}% {up ? "up" : "down"} from {label}
    </div>
  );
}

/** Rounded panel with a title row, as used on the dashboard and brand pages. */
export function Panel({
  title,
  action,
  children,
  className,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Card className={cn("p-5", className)}>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="font-display text-lg font-bold text-ink">{title}</h2>
        {action ? <div className="text-sm text-muted">{action}</div> : null}
      </div>
      {children}
    </Card>
  );
}

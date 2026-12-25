import Link from "next/link";
import { Card, LinkButton } from "@/components/ui";
import { navFor, quickNewFor } from "@/components/nav-items";
import type { SessionUser } from "@/lib/session";

/** Start page for limited staff: the sections the Super Admin opened for them, and nothing else. */
export function LimitedHome({ user }: { user: SessionUser }) {
  const firstName = (user.name || "there").trim().split(/\s+/)[0];
  const groups = navFor(user, []).filter((g) => g.id !== "overview");
  const quick = quickNewFor(user);
  return (
    <div>
      <div className="mb-6">
        <h1 className="font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl">Welcome, {firstName} 👋</h1>
        <p className="mt-1 text-muted">These are the sections open to you. For anything else, ask your Super Admin.</p>
      </div>
      {quick.length > 0 ? (
        <div className="mb-6 flex flex-wrap gap-2">
          {quick.map((q) => (
            <LinkButton key={q.href} href={q.href}>
              New {q.label.toLowerCase()}
            </LinkButton>
          ))}
        </div>
      ) : null}
      {groups.length === 0 ? (
        <Card className="p-8 text-center text-sm text-muted">No sections are open to you yet.</Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {groups.map((group) => (
            <Card key={group.id} className="p-5">
              <h2 className="font-display mb-3 text-lg font-bold">{group.label}</h2>
              <ul className="space-y-1">
                {group.items.map((item) => (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className="flex min-h-11 items-center gap-3 rounded-xl px-3 py-2 text-sm hover:bg-soft"
                    >
                      <item.icon size={17} className="shrink-0 text-muted" /> {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

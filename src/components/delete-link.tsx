import Link from "next/link";
import type { Role } from "@prisma/client";
import { Trash2 } from "lucide-react";
import { isSuperAdmin } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import type { DeleteKind } from "@/lib/delete-kinds";

/**
 * Opens the delete check for one record. Only the Super Admin sees it, and the page and the
 * delete itself check the role again on the server.
 */
export function DeleteLink({
  user,
  kind,
  id,
  label = "Delete",
  compact = false,
}: {
  user: { role: Role };
  kind: DeleteKind;
  id: string;
  label?: string;
  compact?: boolean;
}) {
  if (!isSuperAdmin(user)) return null;
  return (
    <Link
      href={`/delete/${kind}/${id}`}
      prefetch={false}
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-full border border-bad/40 font-semibold text-bad hover:bg-bad hover:text-white",
        compact ? "px-3 py-1 text-xs" : "px-4 py-2 text-sm",
      )}
    >
      <Trash2 size={compact ? 13 : 16} /> {label}
    </Link>
  );
}

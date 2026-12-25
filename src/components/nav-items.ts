import {
  ArrowLeftRight,
  BookOpen,
  Boxes,
  CircleHelp,
  ClipboardList,
  Factory,
  FileText,
  FolderOpen,
  Globe,
  Handshake,
  Image as ImageIcon,
  IndianRupee,
  Layers,
  LayoutDashboard,
  MessageSquareWarning,
  Package,
  Receipt,
  Settings,
  ShoppingCart,
  Store,
  Tag,
  Truck,
  UserPlus,
  Users,
  Wallet,
  Wheat,
} from "lucide-react";
import type { Role } from "@prisma/client";
import { DIVISIONS, type NavBrand } from "@/lib/divisions";
import {
  ALL_ROLES,
  FINANCE,
  MANAGEMENT,
  OPS,
  SUPER_ADMIN_ONLY,
  allowed,
  editIn,
  viewIn,
  type Actor,
  type Need,
} from "@/lib/permissions";

export type NavItem = {
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
  roles: Role[];
  /** Section limited staff need to see this entry. Same rule as the page itself. */
  need?: Need;
  /** Open to every signed-in user. */
  everyone?: boolean;
  /** Only highlight on this exact path (section overviews whose brands sit under them). */
  exact?: boolean;
  /** A brand sub category, drawn smaller and indented. */
  sub?: boolean;
};
export type NavGroup = { id: string; label: string; items: NavItem[] };

function brandItems(brands: NavBrand[], division: NavBrand["division"]): NavItem[] {
  const base = DIVISIONS[division].basePath;
  return brands
    .filter((b) => b.division === division)
    .map((b) => ({ href: `${base}/${b.id}`, label: b.name, icon: Tag, roles: OPS, need: viewIn("reports"), sub: true }));
}

function buildGroups(brands: NavBrand[]): NavGroup[] {
  return [
    {
      id: "overview",
      label: "Overview",
      items: [
        { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, roles: ALL_ROLES, everyone: true },
        { href: "/help", label: "Help", icon: CircleHelp, roles: ALL_ROLES, everyone: true },
      ],
    },
    {
      id: "patty",
      label: DIVISIONS.MANUFACTURING.title,
      items: [
        { href: DIVISIONS.MANUFACTURING.basePath, label: "Brands overview", icon: Factory, roles: OPS, need: viewIn("reports"), exact: true },
        ...brandItems(brands, "MANUFACTURING"),
        { href: "/production/orders", label: "Work orders", icon: ClipboardList, roles: OPS, need: viewIn("production") },
        { href: "/production/batches", label: "Production batches", icon: Layers, roles: OPS, need: viewIn("production") },
        { href: "/masters/recipes", label: "Recipes", icon: BookOpen, roles: MANAGEMENT, need: viewIn("recipes") },
      ],
    },
    {
      id: "distribution",
      label: DIVISIONS.DISTRIBUTION.title,
      items: [
        { href: DIVISIONS.DISTRIBUTION.basePath, label: "Brands overview", icon: Handshake, roles: OPS, need: viewIn("reports"), exact: true },
        ...brandItems(brands, "DISTRIBUTION"),
      ],
    },
    {
      id: "sales",
      label: "Sales",
      items: [
        { href: "/sales/orders", label: "Sales orders", icon: ShoppingCart, roles: OPS, need: viewIn("sales") },
        { href: "/sales/samples", label: "Samples & trials", icon: Package, roles: OPS, need: viewIn("sales") },
        { href: "/sales/counter", label: "Counter sale", icon: Store, roles: OPS, need: editIn("sales") },
        { href: "/sales/invoices", label: "Invoices", icon: Receipt, roles: OPS, need: viewIn("sales") },
      ],
    },
    {
      id: "purchase",
      label: "Purchase",
      items: [
        { href: "/purchase/orders", label: "Purchase orders", icon: Truck, roles: OPS, need: viewIn("purchase") },
        { href: "/purchase/grn", label: "Goods receipt", icon: Truck, roles: OPS, need: viewIn("purchase") },
        { href: "/purchase/bills", label: "Supplier bills", icon: Wallet, roles: FINANCE, need: viewIn("money") },
      ],
    },
    {
      id: "inventory",
      label: "Inventory",
      items: [
        { href: "/inventory/stock", label: "Stock", icon: Boxes, roles: OPS, need: viewIn("inventory") },
        { href: "/inventory/batches", label: "Batches", icon: Boxes, roles: OPS, need: viewIn("inventory") },
        { href: "/inventory/moves", label: "Movements", icon: ArrowLeftRight, roles: OPS, need: viewIn("inventory") },
      ],
    },
    {
      id: "money",
      label: "Money",
      items: [
        { href: "/payments", label: "Payments", icon: Wallet, roles: FINANCE, need: viewIn("money") },
        { href: "/reports", label: "Reports", icon: ClipboardList, roles: FINANCE, need: viewIn("reports") },
      ],
    },
    {
      id: "quality",
      label: "Quality",
      items: [
        { href: "/quality/complaints", label: "Complaints", icon: MessageSquareWarning, roles: OPS, need: viewIn("quality") },
        { href: "/quality/sops", label: "SOPs", icon: FileText, roles: OPS, need: viewIn("quality") },
        { href: "/quality/documents", label: "Documents", icon: FolderOpen, roles: OPS, need: viewIn("quality") },
      ],
    },
    {
      id: "masters",
      label: "Masters",
      items: [
        { href: "/masters/items", label: "Items", icon: Wheat, roles: ALL_ROLES, need: viewIn("masters") },
        { href: "/masters/parties", label: "Parties", icon: Users, roles: ALL_ROLES, need: viewIn("masters") },
        { href: "/masters/costing", label: "Product costing", icon: IndianRupee, roles: FINANCE, need: viewIn("catalog") },
        { href: "/masters/labelling", label: "Labelling", icon: Tag, roles: MANAGEMENT, need: viewIn("catalog") },
        { href: "/masters/media", label: "Product images", icon: ImageIcon, roles: OPS, need: viewIn("masters", "catalog") },
        { href: "/masters/website-catalog", label: "Website catalog", icon: Globe, roles: MANAGEMENT, need: viewIn("catalog") },
      ],
    },
    {
      id: "setup",
      label: "Setup",
      items: [
        { href: "/settings/users", label: "Staff & users", icon: UserPlus, roles: SUPER_ADMIN_ONLY },
        { href: "/settings", label: "Settings", icon: Settings, roles: SUPER_ADMIN_ONLY, exact: true },
      ],
    },
  ];
}

const QUICK_NEW: { href: string; label: string; roles: Role[]; need?: Need }[] = [
  { href: "/sales/orders/new", label: "Sales order", roles: OPS, need: editIn("sales") },
  { href: "/sales/counter", label: "Counter sale", roles: OPS, need: editIn("sales") },
  { href: "/purchase/orders/new", label: "Purchase order", roles: OPS, need: editIn("purchase") },
  { href: "/production/orders/new", label: "Work order", roles: OPS, need: editIn("production") },
  { href: "/payments/new", label: "Payment", roles: FINANCE, need: editIn("money") },
  { href: "/quality/complaints/new", label: "Complaint", roles: OPS, need: editIn("quality") },
  { href: "/masters/items/new", label: "Item", roles: MANAGEMENT, need: editIn("masters") },
  { href: "/masters/parties/new", label: "Party", roles: MANAGEMENT, need: editIn("masters") },
];

/** Menu entries this user can open. */
export function navFor(user: Actor, brands: NavBrand[]): NavGroup[] {
  return buildGroups(brands)
    .map((g) => ({ ...g, items: g.items.filter((n) => n.everyone || allowed(user, n.roles, n.need)) }))
    .filter((g) => g.items.length > 0);
}

/** "New …" shortcuts this user can use. */
export function quickNewFor(user: Actor) {
  return QUICK_NEW.filter((q) => allowed(user, q.roles, q.need));
}

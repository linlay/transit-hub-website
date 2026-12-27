import { WEB_TOOLS_ENABLED } from "./env";
import { Globe, Activity, BadgeDollarSign, Boxes, Cable, Gauge, KeyRound, Monitor, ServerCog, ShieldAlert, ShieldCheck, Users, type LucideIcon } from "lucide-react";

export type AdminRole = "super_admin" | "platform_admin" | "user";
type NavigationItem = { to: string; label: string; shortLabel?: string; icon: LucideIcon; roles?: AdminRole[] };
export type NavigationGroup = { label: string; items: NavigationItem[] };
const administrators: AdminRole[] = ["super_admin", "platform_admin"];

const groups: NavigationGroup[] = [
  { label: "Overview", items: [
    { to: "/", label: "Dashboard", icon: Gauge, roles: administrators },
    { to: "/budget-alerts", label: "Budget alerts", icon: ShieldCheck },
  ] },
  { label: "Org & access", items: [
    { to: "/organizations", label: "Virtual organizations", shortLabel: "Virtual orgs", icon: Users },
    { to: "/directory", label: "Organization directory", shortLabel: "Org directory", icon: Users, roles: administrators },
    { to: "/employee-keys", label: "Authenticated users", shortLabel: "JWT auth", icon: ShieldCheck, roles: administrators },
    { to: "/grant-keys", label: "Authorization keys", shortLabel: "Grant keys", icon: KeyRound, roles: administrators },
    { to: "/managed-people", label: "Managed people", icon: Users, roles: ["user"] },
    { to: "/users", label: "Administrators", shortLabel: "Admins", icon: Users, roles: ["super_admin"] },
  ] },
  { label: "Models & channels", items: [
    { to: "/models", label: "Models", icon: Boxes, roles: administrators },
    { to: "/providers", label: "Channels", icon: ServerCog, roles: administrators },
    ...(WEB_TOOLS_ENABLED ? [{ to: "/web-tools", label: "Web tools", icon: Globe, roles: administrators }] : []),
    { to: "/playground", label: "Playground", icon: Activity, roles: administrators },
  ] },
  { label: "Usage & billing", items: [
    { to: "/traffic", label: "Traffic", icon: Activity, roles: administrators },
    { to: "/sessions", label: "Sessions", icon: Cable, roles: administrators },
    { to: "/devices", label: "Client reports", icon: Monitor, roles: administrators },
    { to: "/ledger", label: "Usage ledger", icon: BadgeDollarSign },
    { to: "/pricing", label: "Pricing", icon: BadgeDollarSign, roles: administrators },
    { to: "/upstream-pricing", label: "Upstream prices", icon: BadgeDollarSign, roles: administrators },
    { to: "/usage-audit", label: "Usage audit", icon: ShieldCheck, roles: administrators },
  ] },
  { label: "Audit & integrations", items: [
    { to: "/request-trace", label: "Request traces", icon: Activity, roles: administrators },
    { to: "/audit-logs", label: "Audit logs", icon: ShieldCheck },
    { to: "/unauthorized-requests", label: "Unauthorized requests", shortLabel: "Auth denials", icon: ShieldAlert, roles: administrators },
    { to: "/mcp-access", label: "MCP access", icon: Cable },
  ] },
];

export function navigationGroups(role: AdminRole): NavigationGroup[] {
  const visible = groups.map(group => ({ ...group, items: group.items
    .filter(item => !item.roles || item.roles.includes(role))
    .map(item => role === "user" && item.to === "/organizations" ? { ...item, label: "My organizations", shortLabel: "My orgs" } : item),
  })).filter(group => group.items.length > 0);
  if (role === "user") {
    const index = visible.findIndex(group => group.label === "Org & access");
    if (index > 0) visible.unshift(...visible.splice(index, 1));
  }
  return visible;
}

export function navigationLabel(pathname: string, role: AdminRole): string {
  const items = navigationGroups(role).flatMap(group => group.items);
  return (items.find(item => item.to === pathname) ?? items.find(item => item.to !== "/" && pathname.startsWith(item.to + "/")))?.label ?? "";
}

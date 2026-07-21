import type { Role } from "./types";

export type Permission =
  | "dashboard:view"
  | "sales:view" | "sales:create" | "sales:cancel" | "sales:edit" | "sales:delete"
  | "expenses:view" | "expenses:create" | "expenses:cancel" | "expenses:edit" | "expenses:delete"
  | "stock:view" | "stock:move" | "stock:set"
  | "products:manage" | "users:manage"
  | "reports:view" | "settings:manage" | "audit:view";

const matrix: Record<Role, ReadonlySet<Permission>> = {
  admin: new Set<Permission>([
    "dashboard:view","sales:view","sales:create","sales:cancel","sales:edit","sales:delete",
    "expenses:view","expenses:create","expenses:cancel","expenses:edit","expenses:delete",
    "stock:view","stock:move","stock:set","products:manage","users:manage",
    "reports:view","settings:manage","audit:view",
  ]),
  operator: new Set<Permission>([
    "dashboard:view","sales:view","sales:create",
    "expenses:view","expenses:create","stock:view","stock:move",
  ]),
};

export function can(role: Role, permission: Permission): boolean {
  return matrix[role].has(permission);
}

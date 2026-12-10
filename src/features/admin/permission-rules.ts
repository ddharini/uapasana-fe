import type { Permission } from "@/lib/access"

import type { PermissionInfo, TeamRole } from "./api"

/**
 * Turns one permission on or off in a set, keeping prerequisites honest the
 * way the server does (upasana-be `normalise`): turning one on turns on what
 * it needs; turning one off turns off what needs it. The server would drop
 * the stranded ones anyway — doing it here means the screen shows what will
 * actually be saved.
 */
export function togglePermission(
  current: ReadonlySet<Permission>,
  key: Permission,
  on: boolean,
  catalogue: PermissionInfo[]
): Set<Permission> {
  const next = new Set(current)
  const byKey = new Map(catalogue.map((p) => [p.key, p]))
  if (on) {
    const add = (k: Permission) => {
      if (next.has(k)) return
      next.add(k)
      for (const need of byKey.get(k)?.requires ?? []) add(need)
    }
    add(key)
  } else {
    const remove = (k: Permission) => {
      if (!next.delete(k)) return
      for (const p of catalogue) if (p.requires.includes(k)) remove(p.key)
    }
    remove(key)
  }
  return next
}

/** May this role hold the permission at all? */
export const allowedFor = (role: TeamRole, p: PermissionInfo) =>
  role === "admin" || p.sanchalak

import { useQuery } from "@tanstack/react-query"
import * as React from "react"

import { api } from "@/lib/api"
import { useSession } from "@/lib/auth-client"

/**
 * What the signed-in person may do (2026-12-10), from `GET /users/me/access`.
 *
 * This only decides what is drawn. The server checks every action again
 * (upasana-be src/lib/permissions.ts), so a stale answer here can hide a
 * button too long, never let anyone do something they may not.
 *
 * Mirror of the backend's `PERMISSIONS` keys — add one in both.
 */
export type Permission =
  | "registrations.view"
  | "registrations.create"
  | "registrations.edit"
  | "registrations.status"
  | "registrations.vouch"
  | "vip.manage"
  | "guests.manage"
  | "attendance.scan"
  | "attendance.view"
  | "vastra.view"
  | "vastra.delete"
  | "accommodation.view"
  | "accommodation.occupancy"
  | "accommodation.rooms"
  | "accommodation.places"
  | "ids.view"
  | "reports.view"
  | "assistant.use"
  | "schedule.edit"
  | "logs.view"
  | "whatsapp.view"
  | "messages.send"
  | "dummy.manage"
  | "team.view"
  | "team.sanchalaks"

export type Access = {
  role: string
  mandal: string | null
  label: string
  permissions: Permission[]
}

export const accessKey = (userId: string | undefined) =>
  ["access", userId ?? "signed-out"] as const

/**
 * The caller's access. Polled every minute, so a change the Super Admin makes
 * reaches an open screen without a reload.
 */
export function useAccess() {
  const { data: session } = useSession()
  const userId = session?.user.id
  return useQuery({
    queryKey: accessKey(userId),
    queryFn: () => api.get<Access>("/users/me/access"),
    enabled: !!userId,
    staleTime: 30_000,
    refetchInterval: 60_000,
  })
}

/**
 * `can("registrations.status")`. False until access has loaded, so a button
 * appears a moment late rather than appearing and then vanishing.
 */
export function useCan() {
  const { data } = useAccess()
  return React.useCallback(
    (permission: Permission) => data?.permissions.includes(permission) ?? false,
    [data]
  )
}

export function useIsSuperAdmin() {
  const { data: session } = useSession()
  return session?.user.role === "super_admin"
}

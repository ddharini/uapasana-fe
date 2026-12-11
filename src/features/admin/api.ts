import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import type { Permission } from "@/lib/access"
import { ApiError, api } from "@/lib/api"

/**
 * The team, invites, and permissions, from upasana-be.
 *
 *   GET    /admin/team                  team.view; everyone on the team, pending invites
 *   POST   /admin/invites               admins: Super Admin; sanchalaks: team.sanchalaks
 *   DELETE /admin/invites/:id           the same rule, by the invite's role
 *   GET/PUT /admin/invites/:id/permissions Super Admin; a pending invite's exceptions
 *   PATCH  /admin/team/:id              change role or mandal (same rule)
 *   DELETE /admin/team/:id              remove access (same rule)
 *   GET/PUT /admin/team/:id/permissions Super Admin; one person's exceptions
 *   GET    /admin/permissions           Super Admin; the grid
 *   PUT/DELETE /admin/permissions/:role Super Admin; save / reset a role
 *   GET    /admin/access-changes        Super Admin; the log
 *   GET    /invites/:token         public; what an invite link is for
 *   POST   /invites/:token/accept  signed in; take the invite
 */

/** A team member: the Super Admin, an admin, or a sanchalak with their mandal. */
export type Admin = {
  id: string
  name: string
  email: string
  image: string | null
  role: TeamRole | "super_admin"
  mandal: string | null
  createdAt: string
  /** Has their own permission exceptions on top of their role. */
  hasExceptions?: boolean
}

/** The roles an invite, or the Team screen, can give. Never "super_admin". */
export type TeamRole = "admin" | "sanchalak"

export type InviteStatus = "pending" | "accepted" | "revoked" | "expired"

export type Invite = {
  id: string
  channel: "email" | "mobile"
  email: string | null
  /** E.164, e.g. "+919876543210". */
  mobile: string | null
  name: string | null
  role: TeamRole
  /** For a sanchalak invite, the mandal they will coordinate. */
  mandal: string | null
  /** Has permission exceptions, applied when it is accepted. */
  hasExceptions?: boolean
  status: InviteStatus
  invitedByName: string
  expiresAt: string
  createdAt: string
}

type InviteRole = { name?: string; role: TeamRole; mandal?: string }

export type NewInvite =
  | ({ channel: "email"; email: string } & InviteRole)
  | ({ channel: "mobile"; mobile: string } & InviteRole)

export type CreatedInvite = {
  invite: Invite
  /** The link to share. Only ever returned here, at creation. */
  url: string
  /** Whether the server delivered it — by email, or on WhatsApp for a mobile invite. */
  sent: boolean
  /** Why it was not sent: the channel is not set up on the server, or the send failed. */
  notSentReason?: "not_configured" | "failed"
}

/** Which channels the server can deliver invites on right now. */
export type Delivery = { email: boolean; whatsapp: boolean }

/** What the invitee's landing page sees. */
export type InviteSummary = Pick<
  Invite,
  "status" | "channel" | "email" | "name" | "role" | "mandal" | "invitedByName" | "expiresAt"
>

const keys = {
  team: ["admin", "team"] as const,
  invite: (token: string) => ["invite", token] as const,
  permissions: ["admin", "permissions"] as const,
  member: (id: string) => ["admin", "team", id, "permissions"] as const,
  invitePermissions: (id: string) => ["admin", "invites", id, "permissions"] as const,
  changes: (page: number) => ["admin", "access-changes", page] as const,
}

export function useAdminTeam() {
  return useQuery({
    queryKey: keys.team,
    queryFn: () =>
      api.get<{ admins: Admin[]; invites: Invite[]; delivery: Delivery }>("/admin/team"),
  })
}

export function useCreateInvite() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: NewInvite) => api.post<CreatedInvite>("/admin/invites", input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.team }),
  })
}

export function useRevokeInvite() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api.delete<{ id: string }>(`/admin/invites/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.team }),
  })
}

/** Resolves to `null` for a token the server does not know. */
export function useInvite(token: string) {
  return useQuery({
    queryKey: keys.invite(token),
    queryFn: async () => {
      try {
        return await api.get<InviteSummary>(`/invites/${encodeURIComponent(token)}`)
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) return null
        throw error
      }
    },
  })
}

export function useAcceptInvite(token: string) {
  return useMutation({
    mutationFn: () =>
      api.post<{ role: string }>(`/invites/${encodeURIComponent(token)}/accept`),
  })
}

// ---------------------------------------------------------------------------
// Changing someone's access
// ---------------------------------------------------------------------------

export function useUpdateMember() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...input }: { id: string; role?: TeamRole; mandal?: string }) =>
      api.patch<{ id: string; role: TeamRole; mandal: string | null }>(
        `/admin/team/${id}`,
        input
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.team }),
  })
}

export function useRemoveMember() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api.delete<{ id: string }>(`/admin/team/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.team }),
  })
}

// ---------------------------------------------------------------------------
// Permissions (Super Admin)
// ---------------------------------------------------------------------------

export type PermissionInfo = {
  key: Permission
  area: string
  label: string
  hint?: string
  /** Personal data, or spends money. */
  sensitive: boolean
  /** May a sanchalak be given it — only where the server scopes it to their mandal. */
  sanchalak: boolean
  /** Turned off automatically when any of these is off. */
  requires: Permission[]
}

export type RolePermissions = {
  role: TeamRole
  permissions: Permission[]
  defaults: Permission[]
  isDefault: boolean
  updatedByName: string | null
  updatedAt: string | null
}

export function usePermissionGrid() {
  return useQuery({
    queryKey: keys.permissions,
    queryFn: () =>
      api.get<{ catalogue: PermissionInfo[]; roles: RolePermissions[] }>(
        "/admin/permissions"
      ),
  })
}

/** Everyone's own access may have changed, the Super Admin's view of others included. */
function invalidateAccess(queryClient: ReturnType<typeof useQueryClient>) {
  void queryClient.invalidateQueries({ queryKey: ["admin"] })
  void queryClient.invalidateQueries({ queryKey: ["access"] })
}

export function useSaveRolePermissions() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ role, permissions }: { role: TeamRole; permissions: Permission[] }) =>
      api.put<{ role: TeamRole; permissions: Permission[] }>(
        `/admin/permissions/${role}`,
        { permissions }
      ),
    onSuccess: () => invalidateAccess(queryClient),
  })
}

export function useResetRolePermissions() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (role: TeamRole) =>
      api.delete<{ role: TeamRole; permissions: Permission[] }>(
        `/admin/permissions/${role}`
      ),
    onSuccess: () => invalidateAccess(queryClient),
  })
}

export type MemberPermissions = {
  role: TeamRole
  fromRole: Permission[]
  grants: Permission[]
  revokes: Permission[]
  permissions: Permission[]
  updatedByName: string | null
  updatedAt: string | null
}

export function useMemberPermissions(id: string, enabled: boolean) {
  return useQuery({
    queryKey: keys.member(id),
    queryFn: () => api.get<MemberPermissions>(`/admin/team/${id}/permissions`),
    enabled,
  })
}

export function useSaveMemberPermissions(id: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: { grants: Permission[]; revokes: Permission[] }) =>
      api.put<{ grants: Permission[]; revokes: Permission[]; permissions: Permission[] }>(
        `/admin/team/${id}/permissions`,
        input
      ),
    onSuccess: () => invalidateAccess(queryClient),
  })
}

/** A pending invite's permissions: the same shape, before there is an account. */
export function useInvitePermissions(id: string, enabled: boolean) {
  return useQuery({
    queryKey: keys.invitePermissions(id),
    queryFn: () => api.get<MemberPermissions>(`/admin/invites/${id}/permissions`),
    enabled,
  })
}

export function useSaveInvitePermissions(id: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: { grants: Permission[]; revokes: Permission[] }) =>
      api.put<{ grants: Permission[]; revokes: Permission[]; permissions: Permission[] }>(
        `/admin/invites/${id}/permissions`,
        input
      ),
    onSuccess: () => invalidateAccess(queryClient),
  })
}

export type AccessChange = {
  id: string
  kind:
    | "role"
    | "mandal"
    | "removed"
    | "role_permissions"
    | "user_permissions"
    | "invite"
    | "invite_revoked"
  byName: string
  targetName: string | null
  role: string | null
  before: Record<string, unknown> | null
  after: Record<string, unknown> | null
  createdAt: string
}

export function useAccessChanges(page: number) {
  return useQuery({
    queryKey: keys.changes(page),
    queryFn: () =>
      api.get<{ items: AccessChange[]; total: number; page: number; pageSize: number }>(
        `/admin/access-changes?page=${page}`
      ),
  })
}

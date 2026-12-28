import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import { ApiError, api } from "@/lib/api"

import { GUEST_KINDS, type GuestKind } from "./kinds"

/**
 * The hand-added guest lists, from upasana-be — the same endpoints under each
 * list's base (`/vip`, `/guests`):
 *
 *   GET/POST <base>, PATCH/DELETE <base>/:id   the list's permission
 *   GET  <base>/:id/pass                       the token the QR carries
 *   POST <base>/:id/arrived                    registrations.status — at the gate
 *   GET  <base>/pass/:token                    public — what a scanned pass opens
 */

export type Guest = {
  id: string
  kind: GuestKind
  /** "VIP-001", "GUEST-001". */
  code: string
  name: string
  /** E.164. */
  mobile: string
  escortName: string | null
  escortMobile: string | null
  seating: string | null
  notes: string | null
  arrivedAt: string | null
  arrivedByName: string | null
  createdByName: string | null
  createdAt: string
}

export type GuestInput = {
  name: string
  mobile: string
  escortName?: string | null
  escortMobile?: string | null
  seating?: string | null
  notes?: string | null
}

const base = (kind: GuestKind) => GUEST_KINDS[kind].api
const listKey = (kind: GuestKind) => ["guests", kind] as const

export function useGuests(kind: GuestKind) {
  return useQuery({
    queryKey: listKey(kind),
    queryFn: () => api.get<Guest[]>(base(kind)),
  })
}

export function useSaveGuest(kind: GuestKind, id?: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: GuestInput) =>
      id
        ? api.patch<Guest>(`${base(kind)}/${id}`, input)
        : api.post<Guest>(base(kind), input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: listKey(kind) }),
  })
}

export function useRemoveGuest(kind: GuestKind) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) =>
      api.delete<{ id: string }>(`${base(kind)}/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: listKey(kind) }),
  })
}

export function useGuestPassToken(kind: GuestKind, id: string) {
  return useQuery({
    queryKey: ["guests", kind, id, "pass"],
    queryFn: () => api.get<{ token: string }>(`${base(kind)}/${id}/pass`),
  })
}

export function useMarkArrived(kind: GuestKind) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, arrived }: { id: string; arrived: boolean }) =>
      api.post<Guest>(`${base(kind)}/${id}/arrived`, { arrived }),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: listKey(kind) }),
        queryClient.invalidateQueries({ queryKey: ["guest-pass", kind] }),
      ]),
  })
}

/** The address a pass's QR code opens: the list's scan page on this site. */
export const guestPassUrl = (kind: GuestKind, token: string) =>
  `${window.location.origin}${GUEST_KINDS[kind].passPath}/${token}`

export type GuestPass = {
  id: string
  code: string
  name: string
  escortName: string | null
  escortMobile: string | null
  seating: string | null
  notes: string | null
  arrivedAt: string | null
}

/**
 * Public: what a scanned pass says. Resolves to `null` for a pass this server
 * did not make, made for the other list, or whose guest was removed, so the
 * page can say "Not a valid pass".
 */
export function useGuestPass(kind: GuestKind, token: string) {
  return useQuery({
    queryKey: ["guest-pass", kind, token],
    queryFn: async () => {
      try {
        return await api.get<GuestPass>(`${base(kind)}/pass/${token}`)
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) return null
        throw error
      }
    },
    retry: false,
  })
}

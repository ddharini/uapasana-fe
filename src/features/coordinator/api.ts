import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import type { StayPoint } from "@/features/registrations/types"
import { api, fetchImage, request } from "@/lib/api"

/**
 * A mandal coordinator's link, `/coordinator/:key` (upasana-be
 * src/controllers/coordinatorController.ts).
 *
 * No account. The key names the coordinator; a WhatsApp code to their number
 * starts a session, whose token this device keeps in localStorage under the
 * link's key — so the coordinator stays signed in on their phone for the rest
 * of the event, and two links opened on one device never mix up.
 */

/** Mirrors ID_DOC_TYPES in upasana-be src/lib/stay-ids.ts. */
export const ID_DOC_TYPES = {
  aadhaar: "Aadhaar card",
  pan: "PAN card",
  driving_licence: "Driving licence",
  voter_id: "Voter ID",
  passport: "Passport",
  other: "Other government ID",
} as const
export type IdDocType = keyof typeof ID_DOC_TYPES

export type IdDocument = {
  docType: IdDocType
  /** How many photos: 1 (front) or 2 (front and back). */
  photos: number
  uploadedAt: string
  uploadedByName: string
}

export type CoordinatorPerson = {
  memberId: string
  code?: string
  fullName: string
  age: number
  gender: "male" | "female"
  mobile?: string
  isPrimary: boolean
  arrival: StayPoint
  departure: StayPoint
  /** An adult who asked for a bed. Children are listed, but need no ID. */
  needsId: boolean
  id: IdDocument | null
}

export type CoordinatorFamily = {
  registrationId: string
  code: string
  type: "individual" | "family"
  familyName?: string
  mandal: string
  contactName?: string
  contactMobile?: string
  /** Only the people who asked for a bed. */
  people: CoordinatorPerson[]
}

export type CoordinatorStay = {
  id: string
  mandal: string
  place?: {
    name: string
    kind: string
    address: string
    area?: string
    mapUrl?: string
    contactName?: string
    contactMobile?: string
  }
  rooms: { label: string; beds: number; kind: string; floor: number }[]
}

export type CoordinatorData = {
  name: string
  mandals: string[]
  stays: CoordinatorStay[]
  families: CoordinatorFamily[]
  /** When every ID is deleted. */
  deleteAfter: string
}

const storageKey = (key: string) => `coordinator-session:${key}`

export function loadSession(key: string) {
  try {
    const saved = JSON.parse(
      localStorage.getItem(storageKey(key)) ?? "null"
    ) as {
      token: string
      expiresAt: string
    } | null
    if (!saved || new Date(saved.expiresAt) <= new Date()) return undefined
    return saved.token
  } catch {
    return undefined
  }
}

function saveSession(key: string, token: string, expiresAt: string) {
  try {
    localStorage.setItem(storageKey(key), JSON.stringify({ token, expiresAt }))
  } catch {
    // Private browsing: they stay signed in until the tab closes, which is all it can do.
  }
}

export function forgetSession(key: string) {
  try {
    localStorage.removeItem(storageKey(key))
  } catch {
    // Nothing kept, nothing to forget.
  }
}

const bearer = (token: string) => ({ Authorization: `Bearer ${token}` })

export function useLinkInfo(key: string) {
  return useQuery({
    queryKey: ["coordinator-link", key],
    queryFn: () =>
      api.get<{ firstName: string; mobile: string }>(`/coordinator/${key}`),
    retry: false,
  })
}

export type CodeSent = {
  expiresInSeconds: number
  resendAfterSeconds: number
  /** Development only, when WhatsApp is not set up on the server. */
  devCode?: string
}

export function useSendCode(key: string) {
  return useMutation({
    mutationFn: () => api.post<CodeSent>(`/coordinator/${key}/code`, {}),
  })
}

export function useSignIn(key: string, onSignedIn: (token: string) => void) {
  return useMutation({
    mutationFn: (code: string) =>
      api.post<{ token: string; expiresAt: string }>(
        `/coordinator/${key}/session`,
        { code }
      ),
    onSuccess: ({ token, expiresAt }) => {
      saveSession(key, token, expiresAt)
      onSignedIn(token)
    },
  })
}

const dataKey = (token: string) => ["coordinator", token] as const

export function useCoordinatorData(token: string) {
  return useQuery({
    queryKey: dataKey(token),
    queryFn: () =>
      request<CoordinatorData>("/coordinator/me", { headers: bearer(token) }),
    // Registrations change while they work: a devotee adds a person, or asks
    // for a bed. A minute is soon enough, and cheap.
    refetchInterval: 60_000,
    retry: (count, error) =>
      count < 2 &&
      (error as { code?: string }).code !== "COORDINATOR_SIGNED_OUT",
  })
}

const personPath = (registrationId: string, memberId: string) =>
  `/coordinator/me/people/${registrationId}/${encodeURIComponent(memberId)}/id`

/** Puts the person the server sent back into the cached list. */
function useReplacePerson(token: string) {
  const queryClient = useQueryClient()
  return (registrationId: string, person: CoordinatorPerson) =>
    queryClient.setQueryData<CoordinatorData>(dataKey(token), (data) =>
      data
        ? {
            ...data,
            families: data.families.map((f) =>
              f.registrationId !== registrationId
                ? f
                : {
                    ...f,
                    people: f.people.map((p) =>
                      p.memberId === person.memberId ? person : p
                    ),
                  }
            ),
          }
        : data
    )
}

export function useSaveId(token: string) {
  const replace = useReplacePerson(token)
  return useMutation({
    mutationFn: (input: {
      registrationId: string
      memberId: string
      docType: IdDocType
      /** data: URLs — front, then back. */
      photos: string[]
    }) =>
      request<CoordinatorPerson>(
        personPath(input.registrationId, input.memberId),
        {
          method: "PUT",
          headers: bearer(token),
          body: JSON.stringify({
            docType: input.docType,
            photos: input.photos,
          }),
        }
      ),
    onSuccess: (person, input) => replace(input.registrationId, person),
  })
}

export function useRemoveId(token: string) {
  const replace = useReplacePerson(token)
  return useMutation({
    mutationFn: (input: { registrationId: string; memberId: string }) =>
      request<CoordinatorPerson>(
        personPath(input.registrationId, input.memberId),
        { method: "DELETE", headers: bearer(token) }
      ),
    onSuccess: (person, input) => replace(input.registrationId, person),
  })
}

/** One photo, as an object URL (revoke it when done). Each look is logged on the server. */
export const coordinatorPhoto = (
  token: string,
  registrationId: string,
  memberId: string,
  index: number
) =>
  fetchImage(
    `${personPath(registrationId, memberId)}/photos/${index}`,
    bearer(token)
  )

export const signOut = (token: string) =>
  request<object>("/coordinator/me/sign-out", {
    method: "POST",
    headers: bearer(token),
  }).catch(() => undefined)

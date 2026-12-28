import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import { ApiError, api } from "@/lib/api"

/**
 * The gate count and entry passes, from upasana-be (`/attendance`):
 *
 *   GET    /attendance/pass/:token                     public — what a scanned pass shows
 *   GET    /attendance/registrations/:id/people/:mid/pass   registrations.view — the QR's token
 *   POST   /attendance/check-in                        attendance.scan — count someone in
 *   DELETE /attendance/:id                             attendance.scan — undo a count
 *   GET    /attendance/summary                         attendance.view
 *   GET    /attendance?day=…                           attendance.view
 */

export type AttendanceRow = {
  id: string
  day: string
  code: string | null
  name: string
  mandal: string
  gender: string | null
  scannedAt: string
  scannedByName: string | null
}

export type DayCount = {
  day: string
  counted: number
  male: number
  female: number
  byMandal: { mandal: string; counted: number }[]
  lastScanAt: string | null
}

export type AttendanceSummary = { days: DayCount[]; registeredPeople: number }

export type EntryPerson = {
  registrationId: string
  memberId: string
  code: string | null
  name: string
  mandal: string
}

export type CheckInResult = {
  status: "counted" | "already"
  /** When this person was first counted on this day (the same as now, when counted). */
  firstCountedAt: string
  attendance: AttendanceRow
  person: EntryPerson
}

const KEY = ["attendance"] as const

export function useAttendanceSummary() {
  return useQuery({
    queryKey: [...KEY, "summary"],
    queryFn: () => api.get<AttendanceSummary>("/attendance/summary"),
    refetchInterval: 20_000,
  })
}

export function useAttendanceDay(day: string) {
  return useQuery({
    queryKey: [...KEY, "day", day],
    queryFn: () => api.get<AttendanceRow[]>(`/attendance?day=${encodeURIComponent(day)}`),
    refetchInterval: 20_000,
  })
}

/**
 * Counts someone in, today. Pass the scanned token, or the number typed off the
 * pass. The day is the server's, not the phone's: on a day that is not an event
 * day the server answers COUNTING_CLOSED.
 */
export function useCheckIn() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: { token?: string; code?: string }) =>
      api.post<CheckInResult>("/attendance/check-in", input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: KEY }),
  })
}

export function useUndoCount() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api.delete<{ id: string }>(`/attendance/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: KEY }),
  })
}

/** The token a person's QR is drawn from. Read fresh each time the dialog opens. */
export function useEntryPassToken(registrationId: string, memberId: string, enabled: boolean) {
  return useQuery({
    queryKey: [...KEY, "pass", registrationId, memberId],
    queryFn: () =>
      api.get<{ token: string }>(
        `/attendance/registrations/${registrationId}/people/${memberId}/pass`
      ),
    enabled,
    staleTime: 0,
    gcTime: 0,
  })
}

/** Public: what a pass shows. Null when the pass is not valid. */
export function useEntryPass(token: string) {
  return useQuery({
    queryKey: [...KEY, "entry", token],
    queryFn: async () => {
      try {
        return await api.get<EntryPerson>(`/attendance/pass/${encodeURIComponent(token)}`)
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) return null
        throw error
      }
    },
    retry: false,
    staleTime: 0,
    gcTime: 0,
  })
}

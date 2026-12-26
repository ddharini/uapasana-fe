import { keepPreviousData, useQuery } from "@tanstack/react-query"

import { api, apiUrl } from "@/lib/api"

import type { ReportSheet } from "./sheet"

/**
 * The live report: `/live-report/:key` (upasana-be
 * src/controllers/liveReportController.ts). No account — the key in the link
 * is what opens it.
 *
 *   GET /live-report/:key/:report        the sheets (registrations | youth | accommodation | kitchen)
 *   GET /live-report/:key/:report/xlsx   the same as an Excel file, built now
 *   GET /admin/report-link               the link, for admins to copy
 */

export const REPORTS = {
  registrations: "All registrations",
  youth: "Youth Convention",
  accommodation: "Accommodation",
  kitchen: "Kitchen",
} as const
export type ReportId = keyof typeof REPORTS

export const isReportId = (value: unknown): value is ReportId =>
  typeof value === "string" && value in REPORTS

export type LiveReport = {
  report: ReportId
  title: string
  asOf: string
  /** "16 Dec 2026, 4:00 pm" */
  asOfText: string
  stats: { label: string; value: string }[]
  sheets: ReportSheet[]
}

/** The server reads the database at most once a minute; the page asks every five. */
const REFRESH_MS = 5 * 60 * 1000

export function useLiveReport(key: string, report: ReportId) {
  return useQuery({
    queryKey: ["live-report", key, report],
    queryFn: () => api.get<LiveReport>(`/live-report/${encodeURIComponent(key)}/${report}`),
    refetchInterval: REFRESH_MS,
    refetchOnWindowFocus: true,
    // Switching reports keeps the old sheets up until the new ones arrive.
    placeholderData: keepPreviousData,
    retry: (count, error) =>
      count < 2 && !(error instanceof Error && "status" in error && error.status === 404),
  })
}

export const downloadUrl = (key: string, report: ReportId) =>
  apiUrl(`/live-report/${encodeURIComponent(key)}/${report}/xlsx`)

export type ReportLinkInfo = {
  url: string
  version: string
  /** REPORT_LINK_MESSAGE on the server. */
  message: "off" | "both" | "only"
}

export const useReportLink = () =>
  useQuery({
    queryKey: ["report-link"],
    queryFn: () => api.get<ReportLinkInfo>("/admin/report-link"),
    staleTime: 5 * 60 * 1000,
  })

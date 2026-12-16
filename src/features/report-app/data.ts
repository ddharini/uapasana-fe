import {
  STAY_DATES,
  TIME_SLOTS,
  formatStayDate,
  type TimeSlot,
} from "@/config/event"
import { isSevak, travelOf, wantsBed } from "@/features/registrations/stay"
import type { Registration, TravelMode } from "@/features/registrations/types"
import { formatMobile } from "@/lib/phone"

/**
 * The Report App: a phone-first dashboard over every devotee, laid out like
 * the team's "Dashabdi mobile dashboard" (an HTML file built from the Excel
 * export on 11 Dec 2026, revised 15 Dec with travel by rail / flight / road,
 * new age bands and fixed arrival / leaving ranges), but on the live data and the signed-in person's
 * access (a sanchalak still sees only their mandal — the server scopes
 * `GET /registrations`). Everything taps to filter; one banner says what is
 * filtered and clears it.
 *
 * Counts are people (members), never registrations, unless a label says so.
 * Cancelled registrations and the dummy data are left out.
 */

export type Row = {
  key: string
  registration: Registration
  code: string
  registrationCode: string
  name: string
  gender: "male" | "female"
  age: number
  /** Their own mobile, else the registration's contact's. */
  mobile: string
  mandal: string
  type: "family" | "individual"
  family: string
  relation: string
  arrival: Window
  departure: Window
  accommodation: boolean
  seva: boolean
  /** Null: not asked, or not answered. */
  youth: boolean | null
  /** Rail, flight, or everything else (car, bus, local, not filled). */
  travel: TravelGroup
  pickup: boolean
  drop: boolean
  assistance: boolean
  /** Lower-cased text the search box looks in. */
  haystack: string
  /** The registration's contact, for the CSV. */
  contact: string
  /** ISO day the registration was made. */
  registeredOn: string
}

/** An arrival or leaving "window": a day and a time of day. */
export type Window = {
  key: string
  label: string
  sort: string
  /** ISO day; empty for the folded "other days" window. */
  date: string
}

const SLOTS = Object.keys(TIME_SLOTS) as TimeSlot[]
const STAY: readonly string[] = STAY_DATES

/** Days outside 28 Jan – 2 Feb (Swayam Sevaks) are one window, or the list runs to fifty. */
export const OTHER_DAYS = "other"

function windowOf(point: { date: string; slot: TimeSlot }): Window {
  if (!STAY.includes(point.date))
    return {
      key: OTHER_DAYS,
      label: "Other days (Swayam Sevaks)",
      sort: "9",
      date: "",
    }
  const slot = TIME_SLOTS[point.slot].split(" (")[0]
  return {
    key: `${point.date}|${point.slot}`,
    label: `${formatStayDate(point.date).split(" · ")[0]} · ${slot}`,
    sort: `${point.date}${SLOTS.indexOf(point.slot)}`,
    date: point.date,
  }
}

export function toRows(registrations: Registration[]): Row[] {
  return registrations
    .filter((r) => r.status !== "cancelled" && !r.isSample)
    .flatMap((registration) => {
      const contact =
        registration.members.find((m) => m.isPrimary) ?? registration.members[0]
      return registration.members.map((member): Row => {
        const trip = travelOf(registration, member)
        const mobile = member.mobile ?? contact?.mobile
        const row = {
          key: `${registration.id}:${member.id}`,
          registration,
          code: member.code ?? registration.code,
          registrationCode: registration.code,
          name: member.fullName,
          gender: member.gender,
          age: member.age,
          mobile: mobile ? formatMobile(mobile) : "",
          mandal: registration.mandal,
          type: registration.type,
          family:
            registration.type === "family"
              ? (registration.groupName ?? "")
              : "",
          relation: member.isPrimary
            ? "Primary contact"
            : (member.relation ?? ""),
          arrival: windowOf(member.arrival),
          departure: windowOf(member.departure),
          accommodation: wantsBed(registration, member),
          seva: isSevak(registration, member),
          youth: member.attendsYouthConvention ?? null,
          travel: travelGroupOf(trip.mode),
          pickup: !!trip.needsPickup,
          drop: !!trip.needsDrop,
          assistance: member.needsAssistance,
          haystack: "",
          contact: contact?.fullName ?? "",
          registeredOn: registration.createdAt.slice(0, 10),
        }
        row.haystack = [
          row.code,
          row.registrationCode,
          row.name,
          row.family,
          row.mandal,
          mobile ?? "",
        ]
          .join(" ")
          .toLowerCase()
        return row
      })
    })
}

/* ------------------------------------------------------------------ */
/* Travel                                                              */
/* ------------------------------------------------------------------ */

/**
 * The reference's three ways to come: rail, flight, and the rest by road
 * (car, mandal bus, ST, other, the local mandals, and anyone not yet asked).
 * The reference guessed it from the mandal, having no travel column; here it
 * is the mode each person gave, through `travelOf`.
 */
export const TRAVEL_GROUPS = {
  rail: { label: "Rail", long: "By rail" },
  flight: { label: "Flight", long: "By flight" },
  road: { label: "Road / local", long: "By road or local" },
} as const
export type TravelGroup = keyof typeof TRAVEL_GROUPS

export const travelGroupOf = (mode: TravelMode): TravelGroup =>
  mode === "train" ? "rail" : mode === "flight" ? "flight" : "road"

/* ------------------------------------------------------------------ */
/* Age groups                                                          */
/* ------------------------------------------------------------------ */

/** The reference's bands as of 15 Dec 2026 (they were 31–50 / 51–65 / 65+ on 11 Dec). */
export const AGE_GROUPS = [
  { key: "kids", label: "Kids", range: "0–12", max: 12 },
  { key: "teens", label: "Teens", range: "13–18", max: 18 },
  { key: "youth", label: "Youth", range: "19–30", max: 30 },
  { key: "youthsr", label: "Youth Sr.", range: "31–40", max: 40 },
  { key: "seniors", label: "Seniors", range: "41–55", max: 55 },
  { key: "elders", label: "Elders", range: "56+", max: Infinity },
] as const
export type AgeGroup = (typeof AGE_GROUPS)[number]["key"]

export const ageGroupOf = (age: number): AgeGroup =>
  AGE_GROUPS.find((g) => age <= g.max)!.key

/* ------------------------------------------------------------------ */
/* Filters                                                             */
/* ------------------------------------------------------------------ */

/** The one-tap groups under the search box. */
export const SEGMENTS = {
  all: { label: "All devotees", test: () => true },
  yc: { label: "Youth Convention", test: (r: Row) => r.youth === true },
  accom: { label: "Needs accommodation", test: (r: Row) => r.accommodation },
  seva: { label: "Early seva", test: (r: Row) => r.seva },
  pickup: { label: "Needs pickup", test: (r: Row) => r.pickup },
  assist: { label: "Needs assistance", test: (r: Row) => r.assistance },
} as const
export type Segment = keyof typeof SEGMENTS

export const VIEWS = [
  "overview",
  "yc",
  "logistics",
  "mandals",
  "directory",
] as const
export type View = (typeof VIEWS)[number]

export type AppState = {
  view: View
  segment: Segment
  mandal: string
  age: string
  gender: string
  type: string
  /** "yes" / "no". */
  accommodation: string
  /** A `TravelGroup`, or empty. */
  travel: string
  arrival: string
  departure: string
  search: string
}

const isOneOf = <T extends string>(
  list: readonly T[],
  value: string | null
): value is T => value != null && (list as readonly string[]).includes(value)

/** The state lives in the URL, so a filtered view is a link and Back undoes a step. */
export function readState(params: URLSearchParams): AppState {
  const view = params.get("view")
  const segment = params.get("seg")
  const travel = params.get("travel")
  return {
    view: isOneOf(VIEWS, view) ? view : "overview",
    segment: isOneOf(Object.keys(SEGMENTS) as Segment[], segment)
      ? segment
      : "all",
    mandal: params.get("mandal") ?? "",
    age: params.get("age") ?? "",
    gender: params.get("gender") ?? "",
    type: params.get("type") ?? "",
    accommodation: params.get("accom") ?? "",
    travel: travel && travel in TRAVEL_GROUPS ? travel : "",
    arrival: params.get("arr") ?? "",
    departure: params.get("dep") ?? "",
    search: params.get("q") ?? "",
  }
}

export function writeState(state: AppState) {
  const params = new URLSearchParams()
  const put = (key: string, value: string, empty = "") => {
    if (value && value !== empty) params.set(key, value)
  }
  put("view", state.view, "overview")
  put("seg", state.segment, "all")
  put("mandal", state.mandal)
  put("age", state.age)
  put("gender", state.gender)
  put("type", state.type)
  put("accom", state.accommodation)
  put("travel", state.travel)
  put("arr", state.arrival)
  put("dep", state.departure)
  put("q", state.search)
  return params
}

export const EMPTY_FILTERS: Omit<AppState, "view"> = {
  segment: "all",
  mandal: "",
  age: "",
  gender: "",
  type: "",
  accommodation: "",
  travel: "",
  arrival: "",
  departure: "",
  search: "",
}

export function applyState(rows: Row[], state: AppState) {
  const search = state.search.trim().toLowerCase()
  const segment = SEGMENTS[state.segment].test
  return rows.filter(
    (r) =>
      segment(r) &&
      (!state.mandal || r.mandal === state.mandal) &&
      (!state.age || ageGroupOf(r.age) === state.age) &&
      (!state.gender || r.gender === state.gender) &&
      (!state.type || r.type === state.type) &&
      (!state.accommodation ||
        r.accommodation === (state.accommodation === "yes")) &&
      (!state.travel || r.travel === state.travel) &&
      (!state.arrival || r.arrival.key === state.arrival) &&
      (!state.departure || r.departure.key === state.departure) &&
      (!search || r.haystack.includes(search))
  )
}

/** What is filtered, in words, for the banner. */
export function describeState(state: AppState, rows: Row[]) {
  const windowLabel = (key: string, pick: (r: Row) => Window) =>
    rows.map(pick).find((w) => w.key === key)?.label ?? key
  const parts: string[] = []
  if (state.mandal) parts.push(`Mandal: ${state.mandal}`)
  if (state.segment !== "all") parts.push(SEGMENTS[state.segment].label)
  if (state.age) {
    const group = AGE_GROUPS.find((g) => g.key === state.age)
    if (group) parts.push(`Age: ${group.label} (${group.range})`)
  }
  if (state.gender) parts.push(state.gender === "male" ? "Male" : "Female")
  if (state.type) parts.push(state.type === "family" ? "Family" : "Individual")
  if (state.accommodation)
    parts.push(
      state.accommodation === "yes"
        ? "Accommodation: required"
        : "Self-arranged"
    )
  if (state.travel && state.travel in TRAVEL_GROUPS)
    parts.push(TRAVEL_GROUPS[state.travel as TravelGroup].long)
  if (state.arrival)
    parts.push(`Arriving: ${windowLabel(state.arrival, (r) => r.arrival)}`)
  if (state.departure)
    parts.push(`Leaving: ${windowLabel(state.departure, (r) => r.departure)}`)
  if (state.search.trim()) parts.push(`Search: "${state.search.trim()}"`)
  return parts
}

/* ------------------------------------------------------------------ */
/* Summaries                                                           */
/* ------------------------------------------------------------------ */

export type MandalSummary = {
  mandal: string
  people: number
  registrations: number
  youth: number
  accommodation: number
  seva: number
}

export function byMandal(rows: Row[]): MandalSummary[] {
  const map = new Map<string, MandalSummary & { ids: Set<string> }>()
  for (const r of rows) {
    const entry = map.get(r.mandal) ?? {
      mandal: r.mandal,
      people: 0,
      registrations: 0,
      youth: 0,
      accommodation: 0,
      seva: 0,
      ids: new Set<string>(),
    }
    entry.people++
    entry.ids.add(r.registration.id)
    if (r.youth) entry.youth++
    if (r.accommodation) entry.accommodation++
    if (r.seva) entry.seva++
    map.set(r.mandal, entry)
  }
  return [...map.values()]
    .map(({ ids, ...rest }) => ({ ...rest, registrations: ids.size }))
    .sort((a, b) => b.people - a.people || a.mandal.localeCompare(b.mandal))
}

/**
 * The days each list of windows covers, as the reference has them since
 * 15 Dec 2026: arrivals 28 – 31 Jan, leaving 31 Jan – 2 Feb. Anyone outside
 * still counts everywhere else; they just have no bar here.
 */
export const ARRIVAL_RANGE = { from: "2027-01-28", to: "2027-01-31" }
export const DEPARTURE_RANGE = { from: "2027-01-31", to: "2027-02-02" }

/** Arrival or leaving windows within `range`, in the order of the clock, with how many people. */
export function byWindow(
  rows: Row[],
  pick: (r: Row) => Window,
  range: { from: string; to: string }
) {
  const map = new Map<string, { window: Window; count: number }>()
  for (const r of rows) {
    const w = pick(r)
    if (!w.date || w.date < range.from || w.date > range.to) continue
    const entry = map.get(w.key) ?? { window: w, count: 0 }
    entry.count++
    map.set(w.key, entry)
  }
  return [...map.values()].sort((a, b) =>
    a.window.sort.localeCompare(b.window.sort)
  )
}

/* ------------------------------------------------------------------ */
/* CSV                                                                 */
/* ------------------------------------------------------------------ */

/** The filtered devotees as a CSV Excel opens as UTF-8 (the byte-order mark says so). */
export function toCsv(rows: Row[]) {
  const header = [
    "Person no.",
    "Registration no.",
    "Full name",
    "Gender",
    "Age",
    "Mobile",
    "Mandal",
    "Type",
    "Family name",
    "Relation",
    "Primary contact",
    "Arriving",
    "Leaving",
    "Travel",
    "Accommodation",
    "Early seva",
    "Youth Convention",
    "Pickup",
    "Drop",
    "Assistance",
    "Registered on",
  ]
  const yes = (v: boolean | null) => (v == null ? "" : v ? "Yes" : "No")
  const lines = rows.map((r) => [
    r.code,
    r.registrationCode,
    r.name,
    r.gender === "male" ? "Male" : "Female",
    r.age,
    r.mobile,
    r.mandal,
    r.type === "family" ? "Family" : "Individual",
    r.family,
    r.relation,
    r.contact,
    r.arrival.label,
    r.departure.label,
    TRAVEL_GROUPS[r.travel].label,
    yes(r.accommodation),
    yes(r.seva),
    yes(r.youth),
    yes(r.pickup),
    yes(r.drop),
    yes(r.assistance),
    r.registeredOn,
  ])
  const cell = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`
  return "﻿" + [header, ...lines].map((l) => l.map(cell).join(",")).join("\r\n")
}

import { STAY_DATES, formatStayDate } from "@/config/event"
import { flightsOf } from "@/features/registrations/stay"
import type { Registration } from "@/features/registrations/types"

import type { ReportExport } from "./export"
import {
  MEALS,
  PLATE_GROUPS,
  STATUS_SETS,
  countedPeople,
  daysFrom,
  listRows,
  passes,
  type Column,
  type Dimension,
  type Meal,
  type Person,
  type Preset,
  type Report,
} from "./model"

/**
 * Team desks: one screen per team at the Mahotsav — kitchen, transport,
 * accommodation, parking, care, Youth Convention — each a grid of the whole
 * stay, a row per day, answering the questions that team asks every day:
 * "how many take breakfast on the 28th", "how many pickups on the 29th
 * morning". Every number is a set of Reports filters, counted with the same
 * `passes` the Reports screen uses, and tapping it opens that report — so the
 * number on the desk and the list behind it can never disagree.
 */

/** A count in one cell: people, or the vehicles of their registrations. */
type Measure = "people" | "vehicles"

type DeskColumn = {
  key: string
  label: string
  /** The filter the row's day goes into: arriving that day, a bed that night… */
  dayKey: string
  /** What else a person must be, on top of the table's `base`. */
  filters?: Record<string, string>
  measure?: Measure
  /**
   * For a count that is not people (vehicles): also shows how many people
   * it carries, under the number. Always people, never registrations — the
   * owner found "parties" (registrations) misleading on the transport desk.
   */
  withPeople?: boolean
  /**
   * The Total row: "sum" adds the days up (plates, pickups — each is one
   * thing); "whole" counts everyone once over the whole stay (people on site
   * are the same people every day, so adding days up would count them again);
   * "none" leaves it blank.
   */
  total: "sum" | "whole" | "none"
  /** In the drilled report's title, when not the label; empty to leave it out. */
  name?: string
}

export type DeskTable = {
  key: string
  /** The tab, when a desk has more than one. */
  label: string
  /** One line under the grid: how it counts. */
  hint: string
  /** In front of every drilled report's title: "Pickups · Morning · Thu 28 Jan". */
  noun?: string
  /** Everyone in the table. */
  base: Record<string, string>
  /**
   * Rows: the stay days (28 Jan – 2 Feb) always, then any other day with
   * someone in it, folded away (Swayam Sevaks here early for seva); or only
   * the days in the data (NRI landing days, which can be weeks before).
   */
  days: "stay" | "landing"
  columns: DeskColumn[]
  /** Optional rows under each day, e.g. the kitchen's age groups. */
  split?: { label: string; rows: { label: string; filters: Record<string, string> }[] }
  /**
   * The People sheet of the Excel file: everyone in the table, a row each
   * (or a registration each, when the drill counts registrations).
   * Defaults to the drilled report's columns plus arrival, departure and the
   * family contact — the details a team phones round with.
   */
  listColumns?: Column[]
  /** How a tapped number opens: its breakdown, list, columns and order. */
  drill: Pick<Report, "by" | "view" | "mode" | "columns"> & {
    across?: Dimension
    sort?: Column[]
  }
}

export type Desk = {
  id: string
  label: string
  /** Under the label on the teams list. */
  description: string
  tables: DeskTable[]
  /** Whole-event lists the team asks for, under the grid. */
  lists: Preset[]
}

const MEAL_KEYS = Object.keys(MEALS) as Meal[]

const SLOT_COLUMNS = (dayKey: string, slotKey: string): DeskColumn[] => [
  ...(["morning", "afternoon", "evening"] as const).map(
    (slot): DeskColumn => ({
      key: slot,
      label: slot[0].toUpperCase() + slot.slice(1),
      dayKey,
      filters: { [slotKey]: slot },
      total: "sum",
    })
  ),
  { key: "all", label: "Total", name: "", dayKey, total: "sum" },
]

const PERSON_COLUMNS: Column[] = [
  "code",
  "name",
  "gender",
  "age",
  "mandal",
  "arrival",
  "departure",
]

export const DESKS: Desk[] = [
  {
    id: "kitchen",
    label: "Kitchen",
    description: "Plates for breakfast, lunch and dinner, every day",
    tables: [
      {
        key: "meals",
        label: "Meals",
        hint: "Everyone eats every meal between arriving and leaving; the meal as they arrive and as they leave counts only if they said they would take it.",
        base: {},
        days: "stay",
        columns: MEAL_KEYS.map((meal) => ({
          key: meal,
          label: MEALS[meal],
          dayKey: "mealDay",
          filters: { meal },
          total: "sum",
        })),
        split: {
          label: "By age",
          rows: PLATE_GROUPS.map((group) => ({
            label: group.label,
            filters: { age: group.key },
          })),
        },
        drill: {
          by: "mandal",
          across: "plate",
          view: "summary",
          mode: "people",
          columns: PERSON_COLUMNS,
        },
      },
    ],
    lists: [],
  },
  {
    id: "transport",
    label: "Transport",
    description: "Pickups and drops by day and time, airport pickups",
    tables: [
      {
        key: "pickups",
        label: "Pickups",
        noun: "Pickups",
        hint: "People to collect from the station, bus stand or airport on the day they arrive, by the time of day they arrive. Every number is people.",
        base: { pickup: "yes" },
        days: "stay",
        columns: SLOT_COLUMNS("arrive", "arriveSlot"),
        drill: {
          by: "pickupAt",
          across: "arriveSlot",
          view: "list",
          mode: "registrations",
          columns: [
            "pickupAt",
            "arrivalTime",
            "reference",
            "code",
            "family",
            "contactMobile",
            "mandal",
          ],
          sort: ["pickupAt", "arrivalTime"],
        },
      },
      {
        key: "drops",
        label: "Drops",
        noun: "Drops",
        hint: "People to take to the station, bus stand or airport on the day they leave, by the time of day they leave. Every number is people.",
        base: { drop: "yes" },
        days: "stay",
        columns: SLOT_COLUMNS("leave", "leaveSlot"),
        drill: {
          by: "dropAt",
          across: "leaveSlot",
          view: "list",
          mode: "registrations",
          columns: [
            "dropAt",
            "leavesAt",
            "journeyHome",
            "code",
            "family",
            "contactMobile",
            "mandal",
          ],
          sort: ["dropAt", "leavesAt"],
        },
      },
      {
        key: "airport",
        label: "Airport (NRI)",
        noun: "Airport pickups",
        hint: "Devotees from abroad to collect at Ahmedabad airport, by the day their flight lands.",
        base: { airport: "yes" },
        days: "landing",
        columns: [
          {
            key: "all",
            label: "People",
            name: "",
            dayKey: "flightDay",
            total: "sum",
          },
        ],
        drill: {
          by: "mandal",
          view: "list",
          mode: "people",
          columns: [
            "flightIn",
            "code",
            "name",
            "contact",
            "contactMobile",
            "mandal",
            "arrival",
          ],
          sort: ["flightIn"],
        },
      },
    ],
    lists: [
      {
        label: "Every station and bus pickup",
        question: "The whole stay, by day and place, in order of time",
        report: {
          filters: { pickup: "yes" },
          by: "arrive",
          across: "pickupAt",
          view: "list",
          mode: "registrations",
          columns: [
            "arrival",
            "pickupAt",
            "arrivalTime",
            "reference",
            "code",
            "family",
            "contactMobile",
          ],
          sort: ["arrival", "pickupAt", "arrivalTime"],
        },
      },
      {
        label: "Every drop",
        question: "The whole stay, by day and place, in order of time",
        report: {
          filters: { drop: "yes" },
          by: "leave",
          across: "dropAt",
          view: "list",
          mode: "registrations",
          columns: [
            "departure",
            "dropAt",
            "leavesAt",
            "journeyHome",
            "code",
            "family",
            "contactMobile",
          ],
          sort: ["departure", "dropAt", "leavesAt"],
        },
      },
      {
        label: "Arriving by train",
        question: "Everyone coming by train, pickup or not, by station",
        report: {
          filters: { travel: "train" },
          by: "station",
          across: "arrive",
          mode: "registrations",
          columns: [
            "arrival",
            "station",
            "arrivalTime",
            "reference",
            "pickup",
            "code",
            "family",
            "contactMobile",
          ],
          sort: ["arrival", "station", "arrivalTime"],
        },
      },
    ],
  },
  {
    id: "accommodation",
    label: "Accommodation",
    description: "Beds per night, check-ins and check-outs",
    tables: [
      {
        key: "beds",
        label: "Beds",
        hint: "A bed the night of the day: here that day and still here the next morning. Children under 5 share a parent's bed and are not counted.",
        base: { bed: "yes", age: "5+" },
        days: "stay",
        columns: [
          {
            key: "arriving",
            label: "Arriving",
            name: "Arriving, need a bed",
            dayKey: "arrive",
            total: "sum",
          },
          {
            key: "leaving",
            label: "Leaving",
            name: "Leaving, had a bed",
            dayKey: "leave",
            total: "sum",
          },
          {
            key: "gents",
            label: "Gents",
            name: "Beds, gents",
            dayKey: "night",
            filters: { gender: "male" },
            total: "none",
          },
          {
            key: "ladies",
            label: "Ladies",
            name: "Beds, ladies",
            dayKey: "night",
            filters: { gender: "female" },
            total: "none",
          },
          {
            key: "beds",
            label: "Beds that night",
            name: "Beds",
            dayKey: "night",
            total: "none",
          },
        ],
        drill: {
          by: "mandal",
          across: "gender",
          view: "summary",
          mode: "people",
          columns: [...PERSON_COLUMNS, "assist"],
        },
      },
    ],
    lists: [
      {
        label: "Everyone who needs a bed",
        question: "By mandal, gents and ladies",
        report: {
          filters: { bed: "yes" },
          by: "mandal",
          across: "gender",
          columns: [...PERSON_COLUMNS, "assist"],
          sort: ["mandal", "code"],
        },
      },
      {
        label: "Needs a bed and assistance",
        question: "For ground-floor rooms",
        report: {
          filters: { bed: "yes", assist: "yes" },
          by: "mandal",
          view: "list",
          columns: [...PERSON_COLUMNS, "assist", "contactMobile"],
        },
      },
    ],
  },
  {
    id: "parking",
    label: "Parking",
    description: "Vehicles arriving, parked and leaving each day",
    tables: [
      {
        key: "vehicles",
        label: "Vehicles",
        noun: "Vehicles",
        hint: "Vehicles as the families gave them, counted on the day their people arrive, are here, and leave. Under each count: the people who came in them.",
        base: { travel: "personal_vehicle" },
        days: "stay",
        columns: [
          {
            key: "arriving",
            label: "Arriving",
            dayKey: "arrive",
            measure: "vehicles",
            withPeople: true,
            total: "sum",
          },
          {
            key: "here",
            label: "Here",
            dayKey: "on",
            measure: "vehicles",
            withPeople: true,
            total: "whole",
          },
          {
            key: "leaving",
            label: "Leaving",
            dayKey: "leave",
            measure: "vehicles",
            withPeople: true,
            total: "sum",
          },
        ],
        drill: {
          by: "mandal",
          view: "list",
          mode: "registrations",
          columns: [
            "code",
            "family",
            "contactMobile",
            "mandal",
            "vehicles",
            "arrival",
            "departure",
          ],
          sort: ["arrival"],
        },
      },
    ],
    lists: [],
  },
  {
    id: "care",
    label: "Care",
    description: "Who needs assistance, seniors and small children",
    tables: [
      {
        key: "care",
        label: "Care",
        hint: "People here on the day. Total: each person once over the whole stay.",
        base: {},
        days: "stay",
        columns: [
          {
            key: "assist",
            label: "Need assistance",
            dayKey: "on",
            filters: { assist: "yes" },
            total: "whole",
          },
          {
            key: "seniors",
            label: "60 and over",
            dayKey: "on",
            filters: { age: "60+" },
            total: "whole",
          },
          {
            key: "under5",
            label: "Under 5",
            dayKey: "on",
            filters: { age: "-4" },
            total: "whole",
          },
        ],
        drill: {
          by: "mandal",
          view: "list",
          mode: "people",
          columns: [
            "code",
            "name",
            "age",
            "gender",
            "mandal",
            "assist",
            "contact",
            "contactMobile",
            "arrival",
            "departure",
          ],
          sort: ["mandal", "code"],
        },
      },
    ],
    lists: [
      {
        label: "Children under 12",
        question: "With their contact, by age",
        report: {
          filters: { age: "child" },
          by: "age",
          across: "gender",
          columns: [
            "code",
            "name",
            "age",
            "gender",
            "mandal",
            "contact",
            "contactMobile",
          ],
        },
      },
    ],
  },
  {
    id: "youth",
    label: "Youth Convention",
    description: "Who is attending, and who has not answered",
    tables: [
      {
        key: "youth",
        label: "Youth Convention",
        hint: "Attendees here on the day. Total: each attendee once.",
        base: { youth: "yes" },
        days: "stay",
        columns: [
          {
            key: "gents",
            label: "Gents",
            dayKey: "on",
            filters: { gender: "male" },
            total: "whole",
          },
          {
            key: "ladies",
            label: "Ladies",
            dayKey: "on",
            filters: { gender: "female" },
            total: "whole",
          },
          {
            key: "all",
            label: "Attending",
            name: "",
            dayKey: "on",
            total: "whole",
          },
        ],
        drill: {
          by: "mandal",
          across: "gender",
          view: "summary",
          mode: "people",
          columns: ["code", "name", "gender", "age", "mandal", "mobile"],
        },
        listColumns: [
          "code",
          "name",
          "gender",
          "age",
          "mandal",
          "mobile",
          "arrival",
          "departure",
          "contact",
          "contactMobile",
        ],
      },
    ],
    lists: [
      {
        label: "Not answered yet",
        question: "Aged 13 – 40 and never asked about the Youth Convention",
        report: {
          filters: { youth: "unanswered" },
          by: "mandal",
          view: "list",
          columns: [
            "code",
            "name",
            "age",
            "mandal",
            "mobile",
            "contact",
            "contactMobile",
          ],
          sort: ["mandal", "code"],
        },
      },
    ],
  },
]

export const deskOf = (id: string | undefined) =>
  DESKS.find((desk) => desk.id === id)

/* ------------------------------------------------------------------ */
/* Counting                                                            */
/* ------------------------------------------------------------------ */

export type DeskCell = {
  value: number
  /** People, for a column whose count is not people (`withPeople`). */
  people?: number
  /** The report the number opens; none for a total that adds days up. */
  filters?: Record<string, string>
}

export type DeskRow = {
  day: string
  label: string
  cells: DeskCell[]
  /** The split's rows under the day (`DeskTable.split`). */
  split: { label: string; cells: DeskCell[] }[]
  /** A day outside 28 Jan – 2 Feb: folded away until asked for. */
  extra: boolean
}

export type DeskGrid = {
  rows: DeskRow[]
  total: DeskCell[]
  totalSplit: { label: string; cells: DeskCell[] }[]
}

/** "Thu 28 Jan · Day before" */
export const deskDay = (day: string) => formatStayDate(day)

function measure(
  people: Person[],
  column: DeskColumn,
  filters: Record<string, string>
): DeskCell {
  const matched = people.filter((p) => passes(p, filters))
  const registrations = new Map<string, Registration>()
  for (const p of matched) registrations.set(p.registration.id, p.registration)
  const value =
    column.measure === "vehicles"
      ? [...registrations.values()].reduce(
          (sum, r) => sum + (r.travel.vehicleCount ?? 0),
          0
        )
      : matched.length
  return {
    value,
    ...(column.withPeople ? { people: matched.length } : {}),
    filters,
  }
}

/** The days a table has rows for. */
function tableDays(table: DeskTable, people: Person[]) {
  if (table.days === "landing")
    return {
      main: [
        ...new Set(
          people.flatMap((p) => {
            const date = flightsOf(p.registration, p.member)?.arrival?.date
            return date ? [date] : []
          })
        ),
      ].sort(),
      extra: [],
    }
  // A Swayam Sevak can be here any day of January or February.
  const first = people.reduce<string>(
    (min, p) => (p.member.arrival.date < min ? p.member.arrival.date : min),
    STAY_DATES[0]
  )
  const last = people.reduce<string>(
    (max, p) => (p.member.departure.date > max ? p.member.departure.date : max),
    STAY_DATES[STAY_DATES.length - 1]
  )
  const main: readonly string[] = STAY_DATES
  return {
    main: [...main],
    extra: daysFrom(first, last).filter((day) => !main.includes(day)),
  }
}

/** A table counted: a row per day, its split, and the totals. */
export function deskGrid(
  registrations: Registration[],
  counting: Pick<Report, "status" | "dummy">,
  table: DeskTable,
  withSplit: boolean
): DeskGrid {
  const people = countedPeople(registrations, counting).filter((p) =>
    passes(p, table.base)
  )
  const cellFilters = (
    column: DeskColumn,
    day: string | null,
    extra: Record<string, string> = {}
  ) => ({
    ...table.base,
    ...column.filters,
    ...extra,
    ...(day ? { [column.dayKey]: day } : {}),
  })
  const split = withSplit ? (table.split?.rows ?? []) : []

  const { main, extra } = tableDays(table, people)
  const rowFor = (day: string, isExtra: boolean): DeskRow => ({
    day,
    label: deskDay(day),
    extra: isExtra,
    cells: table.columns.map((c) => measure(people, c, cellFilters(c, day))),
    split: split.map((s) => ({
      label: s.label,
      cells: table.columns.map((c) =>
        measure(people, c, cellFilters(c, day, s.filters))
      ),
    })),
  })
  const rows = [
    ...main.map((day) => rowFor(day, false)),
    // Days outside the stay only when someone is counted on them.
    ...extra
      .map((day) => rowFor(day, true))
      .filter((row) => row.cells.some((cell) => cell.value > 0)),
  ].sort((a, b) => a.day.localeCompare(b.day))

  const totalOf = (
    pick: (row: DeskRow) => DeskCell[],
    extraFilters?: Record<string, string>
  ) =>
    table.columns.map((column, index): DeskCell => {
      if (column.total === "whole")
        return measure(people, column, cellFilters(column, null, extraFilters))
      if (column.total === "none") return { value: Number.NaN }
      const cells = rows.map((row) => pick(row)[index])
      return {
        value: cells.reduce((sum, cell) => sum + cell.value, 0),
        ...(column.withPeople
          ? { people: cells.reduce((sum, c) => sum + (c.people ?? 0), 0) }
          : {}),
      }
    })

  return {
    rows,
    total: totalOf((row) => row.cells),
    totalSplit: split.map((s, i) => ({
      label: s.label,
      cells: totalOf((row) => row.split[i].cells, s.filters),
    })),
  }
}

/** The report a desk's number opens. */
export function drillReport(
  desk: Desk,
  table: DeskTable,
  columnIndex: number,
  cell: DeskCell,
  counting: Pick<Report, "status" | "dummy">,
  day: string | null,
  splitLabel?: string
): Report {
  const column = table.columns[columnIndex]
  const name = [
    table.noun,
    column.name ?? column.label,
    splitLabel,
    day ? deskDay(day).split(" · ")[0] : "Whole stay",
  ]
    .filter(Boolean)
    .join(" · ")
  return {
    name,
    desk: desk.id,
    status: counting.status,
    dummy: counting.dummy,
    filters: cell.filters ?? {},
    ...table.drill,
  }
}

/* ------------------------------------------------------------------ */
/* Export                                                              */
/* ------------------------------------------------------------------ */

const cellText = (cell: DeskCell, withPeople: boolean) =>
  Number.isNaN(cell.value)
    ? ""
    : withPeople && cell.people != null
      ? `${cell.value} (${cell.people} people)`
      : cell.value

const LIST_EXTRAS: Column[] = ["arrival", "departure", "contactMobile"]

/** The People sheet's columns: the table's own, or its drill's plus the extras. */
const listColumnsOf = (table: DeskTable): Column[] =>
  table.listColumns ?? [
    ...table.drill.columns,
    ...LIST_EXTRAS.filter((c) => !table.drill.columns.includes(c)),
  ]

/**
 * A desk's table as a file: the grid, every day and the age split included,
 * and everyone it counts on a People sheet (2026-12-16: the owner wanted the
 * names behind the numbers in the Excel, not only the summary). The PDF stays
 * the grid alone — the kitchen's wall sheet, and the whole event as a list
 * would run to dozens of pages.
 */
export function deskExport(
  desk: Desk,
  table: DeskTable,
  grid: DeskGrid,
  counting: Pick<Report, "status" | "dummy">,
  registrations: Registration[]
): ReportExport {
  const withPeople = table.columns.some((c) => c.withPeople)
  const title =
    desk.tables.length > 1 ? `${desk.label} · ${table.label}` : desk.label
  const body: (string | number)[][] = grid.rows.flatMap((row) => [
    [row.label, ...row.cells.map((c) => cellText(c, withPeople))],
    ...row.split.map((s) => [
      `   ${s.label}`,
      ...s.cells.map((c) => cellText(c, withPeople)),
    ]),
  ])
  // The same people `deskGrid` counts: the counting set, then the table's base.
  const people = countedPeople(registrations, counting).filter((p) =>
    passes(p, table.base)
  )
  // Per registration where the desk counts that way (vehicles, pickups): a
  // family's vehicles on every member's row would add up to too many.
  const list = listRows(
    people,
    listColumnsOf(table),
    table.drill.mode,
    table.drill.sort ?? ["mandal", "code"]
  )
  return {
    title,
    description: [
      `Registrations: ${STATUS_SETS[counting.status].label.toLowerCase()}${counting.dummy ? ", with dummy data" : ""}`,
      table.hint,
    ],
    extra: [],
    table: {
      header: ["Day", ...table.columns.map((c) => c.label)],
      body: [
        ...body,
        ...grid.totalSplit.map((s) => [
          `Total · ${s.label}`,
          ...s.cells.map((c) => cellText(c, withPeople)),
        ]),
      ],
      total: ["Total", ...grid.total.map((c) => cellText(c, withPeople))],
    },
    list: { header: list.header, rows: list.rows.map((row) => row.cells) },
    listSheet: "People",
    listInPdf: false,
  }
}

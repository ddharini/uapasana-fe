/**
 * The live report's sheets, and what a reader can do to them without changing
 * them: filter, sort, find, freeze. Pure, so the grid only draws.
 *
 * The sheets arrive exactly as the daily Excel files are built (upasana-be
 * src/lib/daily-report.ts, `ReportSheet`): every row has a kind, and the kind
 * alone decides how it looks — in the file and here. Mirror any change there.
 */

/** Mirrors `SheetRowKind` in upasana-be src/lib/daily-report.ts. */
export type SheetRowKind =
  | "title"
  | "note"
  | "blank"
  | "band"
  | "header"
  | "data"
  | "total"

export type CellValue = string | number | null

export type SheetRow = {
  kind: SheetRowKind
  cells: CellValue[]
  /** The first cell spans the whole table (titles and mandal bands). */
  span?: true
  /**
   * A band that folds: its data rows, down to the next band or blank row, can
   * be hidden with the band tapped. Folding is the reader's, not the file's.
   */
  collapsible?: true
  /** Cells merged across rows or columns (the server draws them in Excel). The live page shows the first cell's value only. */
  merges?: Record<number, { rows?: number; cols?: number; edge?: true }>
}

export type ReportSheet = {
  name: string
  /** Excel's widths, in characters. */
  widths: number[]
  rows: SheetRow[]
  /** Rows the file keeps on screen while scrolling. */
  frozenRows: number
}

/** A cell's text exactly as Excel would show it: numbers plain, empty as nothing. */
export const cellText = (value: CellValue | undefined) =>
  value === null || value === undefined ? "" : String(value)

/** 0 → "A", 25 → "Z", 26 → "AA": Excel's column letters. */
export function columnLetter(index: number): string {
  let n = index + 1
  let letters = ""
  while (n > 0) {
    const rem = (n - 1) % 26
    letters = String.fromCharCode(65 + rem) + letters
    n = Math.floor((n - 1) / 26)
  }
  return letters
}

/** "D12": a cell's reference, row counted from 1 as Excel does. */
export const cellRef = (row: number, col: number) => `${columnLetter(col)}${row + 1}`

// ---------------------------------------------------------------------------
// Sorting — like Excel, but dates sort as dates
// ---------------------------------------------------------------------------

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
const SLOTS = ["morning", "afternoon", "evening", "night"]

/**
 * "29 Jan 2027 Morning" → a number that orders by day, then slot. The report
 * writes dates as text (that is how the team's export had them), and Excel
 * would sort "1 Feb" before "29 Jan"; a reader sorting Arrival means time.
 */
function dateKey(text: string): number | null {
  const match = /^(\d{1,2}) ([A-Z][a-z]{2}) (\d{4})(?: (\w+))?$/.exec(text)
  if (!match) return null
  const month = MONTHS.indexOf(match[2]!)
  if (month < 0) return null
  const slot = match[4] ? SLOTS.indexOf(match[4].toLowerCase()) : -1
  return (Number(match[3]) * 100 + month) * 100 * 10 + Number(match[1]) * 10 + (slot + 1)
}

const collator = new Intl.Collator("en", { numeric: true, sensitivity: "base" })

/** Ascending order of two cells; empty cells are never compared here (they always go last). */
function compareFilled(a: string | number, b: string | number): number {
  if (typeof a === "number" && typeof b === "number") return a - b
  if (typeof a === "number") return -1 // numbers before text, as in Excel
  if (typeof b === "number") return 1
  const da = dateKey(a)
  const db = dateKey(b)
  if (da !== null && db !== null) return da - db
  return collator.compare(a, b)
}

export type Sort = { col: number; dir: "asc" | "desc" }

/** Sorts rows by one column. Empty cells stay at the bottom either way, as in Excel. */
function sortRows(rows: readonly SheetRow[], indices: number[], sort: Sort): number[] {
  return [...indices].sort((i, j) => {
    const a = rows[i]!.cells[sort.col] ?? null
    const b = rows[j]!.cells[sort.col] ?? null
    if (a === null || a === "") return b === null || b === "" ? i - j : 1
    if (b === null || b === "") return -1
    const order = compareFilled(a, b)
    return (sort.dir === "asc" ? order : -order) || i - j
  })
}

// ---------------------------------------------------------------------------
// Filtering
// ---------------------------------------------------------------------------

/** Per column, the cell texts still shown; a column not here is not filtered. */
export type Filters = Record<number, ReadonlySet<string>>

const passes = (row: SheetRow, filters: Filters) =>
  Object.entries(filters).every(([col, allowed]) =>
    allowed.has(cellText(row.cells[Number(col)]))
  )

/**
 * The columns where a group starts and ends: a header merged across columns
 * with `edge` marks its span, drawn with a dark line at either side on the page.
 */
export function groupEdges(sheet: ReportSheet): { start: Set<number>; end: Set<number> } {
  const start = new Set<number>()
  const end = new Set<number>()
  for (const row of sheet.rows) {
    for (const [key, merge] of Object.entries(row.merges ?? {})) {
      if (!merge.edge || !merge.cols || merge.cols < 2) continue
      const col = Number(key)
      start.add(col)
      end.add(col + merge.cols - 1)
    }
  }
  return { start, end }
}

/**
 * Cells merged down rows (`merges[col].rows`). The row where a merge starts
 * draws it as one tall cell; the rows it covers draw nothing in that column,
 * so the column's lines and fill come from the one tall cell.
 */
export function rowSpans(sheet: ReportSheet): { anchors: Map<number, Map<number, number>>; covered: Map<number, Set<number>> } {
  const anchors = new Map<number, Map<number, number>>()
  const covered = new Map<number, Set<number>>()
  sheet.rows.forEach((row, index) => {
    for (const [key, merge] of Object.entries(row.merges ?? {})) {
      const rows = merge.rows ?? 1
      if (rows < 2) continue
      const col = Number(key)
      if (!anchors.has(index)) anchors.set(index, new Map())
      anchors.get(index)!.set(col, rows)
      for (let below = index + 1; below < Math.min(sheet.rows.length, index + rows); below++) {
        if (!covered.has(below)) covered.set(below, new Set())
        covered.get(below)!.add(col)
      }
    }
  })
  return { anchors, covered }
}

/** Rows that stay whatever the filter: they say what the sheet is, or what it adds up to. */
const ALWAYS_SHOWN = new Set<SheetRowKind>(["title", "note", "total"])

/**
 * The rows to draw, in order, as indices into `sheet.rows`, from `from` on
 * (the frozen rows above are drawn apart and never filtered).
 *
 * A sheet is runs of data rows, each led by the rows that introduce it — on
 * "Devotees by mandal", a gap, the mandal's band and the column headings. A
 * filter hides data rows; a run left with none loses its band and headings
 * too, so the sheet shows only the mandals that still have someone in them.
 * A sort orders each run on its own: people stay under their own mandal.
 */
export function visibleRows(
  sheet: ReportSheet,
  from: number,
  filters: Filters,
  sort: Sort | null,
  /** Indices of folded bands: their data rows are left out. */
  folded: ReadonlySet<number> = new Set()
): number[] {
  const filtering = Object.keys(filters).length > 0
  const out: number[] = []
  let lead: number[] = []
  let run: number[] = []
  let hidden = false

  const flush = () => {
    if (run.length === 0) {
      out.push(...lead)
    } else {
      let kept = filtering ? run.filter((i) => passes(sheet.rows[i]!, filters)) : run
      if (sort) kept = sortRows(sheet.rows, kept, sort)
      if (kept.length > 0) out.push(...lead, ...kept)
      else out.push(...lead.filter((i) => ALWAYS_SHOWN.has(sheet.rows[i]!.kind)))
    }
    lead = []
    run = []
  }

  for (let i = from; i < sheet.rows.length; i++) {
    const row = sheet.rows[i]!
    if (row.kind === "data") {
      if (!hidden) run.push(i)
    } else {
      if (run.length > 0) flush()
      // A folded band hides the data rows under it; the next band or blank row ends the fold.
      hidden = row.collapsible === true && folded.has(i)
      lead.push(i)
    }
  }
  flush()
  return out
}

/** How many data rows a sheet has, from `from` on. */
export const dataRowCount = (sheet: ReportSheet, rows: readonly number[]) =>
  rows.reduce((n, i) => n + (sheet.rows[i]!.kind === "data" ? 1 : 0), 0)

/** How many data rows a whole sheet has: its size in the sheet list. */
export const sheetDataRows = (sheet: ReportSheet) =>
  sheet.rows.reduce((n, row) => n + (row.kind === "data" ? 1 : 0), 0)

/**
 * The values a column holds, for its filter list: each text with how many
 * data rows have it, in the column's own sort order, empty last.
 */
export function columnValues(
  sheet: ReportSheet,
  col: number,
  from: number
): { text: string; count: number }[] {
  const counts = new Map<string, { value: string | number | null; count: number }>()
  for (let i = from; i < sheet.rows.length; i++) {
    const row = sheet.rows[i]!
    if (row.kind !== "data") continue
    const value = row.cells[col] ?? null
    const text = cellText(value)
    const entry = counts.get(text)
    if (entry) entry.count++
    else counts.set(text, { value, count: 1 })
  }
  return [...counts.entries()]
    .sort(([, a], [, b]) => {
      if (a.value === null || a.value === "") return 1
      if (b.value === null || b.value === "") return -1
      return compareFilled(a.value, b.value)
    })
    .map(([text, { count }]) => ({ text, count }))
}

// ---------------------------------------------------------------------------
// Find
// ---------------------------------------------------------------------------

export type CellPos = { row: number; col: number }

/**
 * Every cell on screen whose text contains `query`, ignoring case, in reading
 * order: the frozen rows, then the drawn rows as drawn. Digits also match a
 * mobile written with spaces or a country code ("98765 43210" finds
 * "+919876543210").
 */
export function findCells(
  sheet: ReportSheet,
  frozen: number,
  rows: readonly number[],
  query: string
): CellPos[] {
  const q = query.trim().toLowerCase()
  if (!q) return []
  const digits = /^[\d\s+()-]+$/.test(q) ? q.replace(/\D/g, "") : ""
  const hits: CellPos[] = []
  const order = [...Array.from({ length: frozen }, (_, i) => i), ...rows]
  for (const row of order) {
    const cells = sheet.rows[row]?.cells ?? []
    cells.forEach((value, col) => {
      const text = cellText(value).toLowerCase()
      if (!text) return
      if (text.includes(q) || (digits.length >= 3 && text.replace(/\D/g, "").includes(digits)))
        hits.push({ row, col })
    })
  }
  return hits
}

// ---------------------------------------------------------------------------
// Size
// ---------------------------------------------------------------------------

/** The zoom steps, as Excel's status bar offers them. */
export const ZOOMS = [0.75, 0.9, 1, 1.15, 1.3] as const

/** One character of the grid's font (Geist Mono, 0.6 em) at 12 px, the size at 100 %. */
const CHAR_PX = 7.2
/** A cell's padding, its gridline and a pixel to spare: the part zoom does not scale. */
const CELL_PAD = 14

/** Narrowest and widest a reader can make a column, in px at 100 %. */
export const MIN_COLUMN = 36
export const MAX_COLUMN = 600
export const clampColumn = (px: number) =>
  Math.round(Math.min(MAX_COLUMN, Math.max(MIN_COLUMN, px)))

const textPx = (chars: number) => Math.ceil(chars * CHAR_PX) + CELL_PAD

/** The column headings: the first heading row's cells, as text. */
export const headings = (sheet: ReportSheet) =>
  (sheet.rows.find((row) => row.kind === "header")?.cells ?? []).map(cellText)

/**
 * A sheet's starting widths, px at 100 %: the file's own, counted in this
 * font's characters, and never narrower than the column's heading.
 */
export function defaultColumns(sheet: ReportSheet): number[] {
  const names = headings(sheet)
  return sheet.widths.map((width, col) => textPx(Math.max(width, names[col]?.length ?? 0)))
}

/**
 * Wide enough for the longest text in the column (Excel's double-click on the
 * edge), px at 100 %. Titles and bands run across columns, so they don't count.
 */
export function fitColumn(sheet: ReportSheet, col: number): number {
  let longest = 0
  for (const row of sheet.rows) {
    if (row.span || row.kind === "title" || row.kind === "note") continue
    longest = Math.max(longest, cellText(row.cells[col]).length)
  }
  return clampColumn(textPx(longest))
}

/** A width at 100 % as drawn at `zoom`, and back: only the text part scales. */
export const columnPx = (px: number, zoom: number) =>
  Math.ceil((px - CELL_PAD) * zoom) + CELL_PAD
export const columnAt100 = (drawn: number, zoom: number) => (drawn - CELL_PAD) / zoom + CELL_PAD

/**
 * How far frozen columns may scroll away before they stick, so they never
 * fill the screen and leave the rest out of reach. The pane keeps as many whole
 * columns as fit in two thirds of the view, counting back from the last one:
 * on a phone, "Keep names in view" lets Sr and the two numbers go and holds
 * Full name. A single column wider than the view still leaves 80 px beside it.
 */
export function frozenShift(
  widths: readonly number[],
  cols: number,
  gutter: number,
  viewWidth: number
): number {
  if (cols === 0) return 0
  const total = widths.slice(0, cols).reduce((a, b) => a + b, gutter)
  let pane = total
  let shift = 0
  for (let col = 0; col < cols - 1 && pane > (viewWidth * 2) / 3; col++) {
    pane -= widths[col]!
    shift += widths[col]!
  }
  return Math.max(shift, total - Math.max(gutter, viewWidth - 80))
}

/** Row height in px: Excel's 20, a little taller for a finger. */
export const rowPx = (zoom: number) => Math.round(26 * zoom)

/** The row-number gutter, wide enough for four digits. */
export const gutterPx = (zoom: number) => Math.round(40 * zoom)

/** A mobile number, for call and WhatsApp buttons beside it. */
export const isMobile = (text: string) => /^\+\d{10,15}$/.test(text)

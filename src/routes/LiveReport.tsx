import {
  RiArrowDownSLine,
  RiArrowUpSLine,
  RiBarChart2Line,
  RiCheckLine,
  RiCloseLine,
  RiDownload2Line,
  RiFileCopyLine,
  RiFileExcel2Line,
  RiFilterOffLine,
  RiFullscreenExitLine,
  RiFullscreenLine,
  RiLayoutLeftLine,
  RiListUnordered,
  RiPhoneLine,
  RiRefreshLine,
  RiSearchLine,
  RiSubtractLine,
  RiAddLine,
  RiWhatsappLine,
} from "@remixicon/react"
import { cn } from "cn"
import * as React from "react"
import { useParams, useSearchParams } from "react-router"

import { buttonVariants, Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { EmptyState, Skeleton } from "@/components/ui/primitives"
import {
  REPORTS,
  downloadUrl,
  isReportId,
  useLiveReport,
  type ReportId,
} from "@/features/live-report/api"
import {
  ColumnMenu,
  FreezeMenu,
  SheetList,
  type Freeze,
} from "@/features/live-report/menus"
import { SheetGrid, type RevealRequest } from "@/features/live-report/SheetGrid"
import {
  ZOOMS,
  cellRef,
  cellText,
  clampColumn,
  columnValues,
  dataRowCount,
  defaultColumns,
  findCells,
  fitColumn,
  headings,
  isMobile,
  sheetDataRows,
  visibleRows,
  type CellPos,
  type Filters,
  type ReportSheet,
  type Sort,
} from "@/features/live-report/sheet"
import { ApiError } from "@/lib/api"

/**
 * The live report, `/live-report/:key` — the daily Excel reports as a page that
 * cannot be edited, at one link that never changes (owner, 2026-12-16). The
 * 4 pm WhatsApp message carries the day's numbers and this link.
 *
 * Drawn like a spreadsheet on purpose: the team already reads these reports in
 * Excel, so the sheets, rows, colours and wording are the file's own (the
 * server builds both from one model), and the controls are Excel's — sheet
 * tabs, a formula bar, sort and filter per column, Find, Freeze Panes, zoom.
 * Nothing on the page changes the data: sorting and filtering are this
 * screen's view of it, gone on reload. "Excel" downloads a copy built now.
 *
 * No sign-in: anyone with the link can read it (the owner's choice). The page
 * asks search engines not to index it and never sends its address on.
 */

type SheetView = { filters: Filters; sort: Sort | null; freeze?: Freeze }
const EMPTY_VIEW: SheetView = { filters: {}, sort: null }

/** Frozen rows past this leave too little to scroll on a phone. */
const MAX_FROZEN_ROWS = 6
const ZOOM_KEY = "live-report-zoom"
const WIDTHS_KEY = "live-report-widths"
/** One tap on Wider or Narrower, px at 100 %: about four characters. */
const WIDTH_STEP = 30

/** The reader's own column widths, kept on this device: they open the link every day. */
function savedWidths(): Record<string, number> {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(WIDTHS_KEY) ?? "{}")
    if (!saved || typeof saved !== "object") return {}
    return Object.fromEntries(
      Object.entries(saved).filter((entry): entry is [string, number] => Number.isFinite(entry[1]))
    )
  } catch {
    return {}
  }
}

const number = (n: number) => n.toLocaleString("en-IN")

/** The "Full name" column, or -1. */
const nameColumn = (sheet: ReportSheet) => headings(sheet).indexOf("Full name")

function initialZoom(): number {
  const saved = Number(localStorage.getItem(ZOOM_KEY))
  if ((ZOOMS as readonly number[]).includes(saved)) return saved
  return window.matchMedia("(min-width: 640px)").matches ? 1 : 0.9
}

export function LiveReport() {
  const { key = "" } = useParams()
  const [params, setParams] = useSearchParams()
  const report: ReportId = isReportId(params.get("r")) ? (params.get("r") as ReportId) : "registrations"
  const query = useLiveReport(key, report)
  const data = query.data

  // Not for search engines, and the key in the address must not travel to
  // another site (a WhatsApp or call link) as a Referer.
  React.useEffect(() => {
    const metas = [
      ["robots", "noindex, nofollow"],
      ["referrer", "no-referrer"],
    ].map(([name, content]) => {
      const meta = document.createElement("meta")
      meta.name = name!
      meta.content = content!
      document.head.appendChild(meta)
      return meta
    })
    const title = document.title
    document.title = "Live report · Dashabdi Mahotsav"
    return () => {
      metas.forEach((meta) => meta.remove())
      document.title = title
    }
  }, [])

  if (query.error instanceof ApiError && query.error.status === 404) {
    return (
      <Centered>
        <EmptyState
          title="This report link is not active"
          description="The link may have been changed. Ask the registration team for the current one."
        />
      </Centered>
    )
  }
  if (query.error && !data) {
    return (
      <Centered>
        <EmptyState
          title="The report could not be loaded"
          description="Check your connection and try again."
          action={
            <Button variant="outline" size="lg" onClick={() => query.refetch()}>
              <RiRefreshLine /> Try again
            </Button>
          }
        />
      </Centered>
    )
  }
  if (!data) {
    return (
      <div className="flex h-dvh flex-col gap-3 p-4">
        <Skeleton className="h-10 w-2/3" />
        <Skeleton className="h-8 w-full" />
        <Skeleton className="flex-1" />
      </div>
    )
  }

  return (
    <Workbook
      key={data.report}
      linkKey={key}
      data={data}
      report={report}
      fetching={query.isFetching}
      onRefresh={() => query.refetch()}
      sheetName={params.get("s") ?? ""}
      setParam={(changes) =>
        setParams(
          (current) => {
            const next = new URLSearchParams(current)
            for (const [name, value] of Object.entries(changes)) {
              if (value) next.set(name, value)
              else next.delete(name)
            }
            return next
          },
          { replace: true }
        )
      }
    />
  )
}

function Centered({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh items-center justify-center p-4">
      <div className="w-full max-w-md">{children}</div>
    </div>
  )
}

function Workbook({
  linkKey,
  data,
  report,
  fetching,
  onRefresh,
  sheetName,
  setParam,
}: {
  linkKey: string
  data: NonNullable<ReturnType<typeof useLiveReport>["data"]>
  /** The report asked for; `data` may still be the other one while it loads. */
  report: ReportId
  fetching: boolean
  onRefresh: () => void
  sheetName: string
  setParam: (changes: Record<string, string>) => void
}) {
  const sheetIndex = Math.max(
    0,
    data.sheets.findIndex((sheet) => sheet.name === sheetName)
  )
  const sheet = data.sheets[sheetIndex]!
  const viewKey = `${data.report}/${sheet.name}`

  const [views, setViews] = React.useState<Record<string, SheetView>>({})
  const view = views[viewKey] ?? EMPTY_VIEW
  const setView = (change: Partial<SheetView>) =>
    setViews((current) => ({ ...current, [viewKey]: { ...(current[viewKey] ?? EMPTY_VIEW), ...change } }))

  const [wide] = React.useState(() => window.matchMedia("(min-width: 768px)").matches)
  const nameCol = nameColumn(sheet)
  const freeze: Freeze = view.freeze ?? {
    rows: sheet.frozenRows,
    // On a wide screen the names stay in view; on a phone they would fill it.
    cols: wide && nameCol >= 0 ? nameCol + 1 : 0,
  }

  const [zoom, setZoomState] = React.useState(initialZoom)
  const setZoom = (next: number) => {
    setZoomState(next)
    localStorage.setItem(ZOOM_KEY, String(next))
  }

  // Widths by heading, not by sheet: widen Full name once and every mandal's
  // sheet has it. The totals sheet's "Mandal" is a different column.
  const [customWidths, setCustomWidths] = React.useState(savedWidths)
  const names = React.useMemo(() => headings(sheet), [sheet])
  const widthKey = (col: number) =>
    `${nameCol >= 0 ? "people" : "totals"}/${names[col] || col}`
  const columns = defaultColumns(sheet).map((px, col) => {
    const own = customWidths[widthKey(col)]
    return own === undefined ? px : clampColumn(own)
  })
  /** undefined puts the column back to the report's own width. */
  const setWidth = (col: number, px: number | undefined) => {
    const next = { ...customWidths }
    if (px === undefined) delete next[widthKey(col)]
    else next[widthKey(col)] = clampColumn(px)
    setCustomWidths(next)
    try {
      localStorage.setItem(WIDTHS_KEY, JSON.stringify(next))
    } catch {
      // Storage refused (private browsing): the width lasts until the page closes.
    }
  }
  const fit = (col: number) => setWidth(col, fitColumn(sheet, col))

  const [selected, setSelected] = React.useState<CellPos | null>(null)
  const [reveal, setReveal] = React.useState<RevealRequest | null>(null)
  const show = (pos: CellPos) => {
    setSelected(pos)
    setReveal((current) => ({ pos, n: (current?.n ?? 0) + 1 }))
  }

  const [menuCol, setMenuCol] = React.useState<number | null>(null)
  const [sheetsOpen, setSheetsOpen] = React.useState(false)
  const [freezeOpen, setFreezeOpen] = React.useState(false)

  const rows = React.useMemo(
    () => visibleRows(sheet, freeze.rows, view.filters, view.sort),
    [sheet, freeze.rows, view.filters, view.sort]
  )
  const filteredCols = React.useMemo(
    () => new Set(Object.keys(view.filters).map(Number)),
    [view.filters]
  )
  const filtering = filteredCols.size > 0
  const allRows = React.useMemo(() => dataRowCount(sheet, visibleRows(sheet, freeze.rows, {}, null)), [sheet, freeze.rows])
  const shownRows = dataRowCount(sheet, rows)

  // Find, as Excel's: every match tinted, the current one selected.
  const [find, setFind] = React.useState("")
  const [hit, setHit] = React.useState(0)
  const findBox = React.useRef<HTMLInputElement>(null)
  const hits = React.useMemo(
    () => findCells(sheet, freeze.rows, rows, find),
    [sheet, freeze.rows, rows, find]
  )
  const hitSet = React.useMemo(() => new Set(hits.map((h) => `${h.row}:${h.col}`)), [hits])
  const onFind = (text: string) => {
    setFind(text)
    setHit(0)
    const first = findCells(sheet, freeze.rows, rows, text)[0]
    if (first) show(first)
  }
  const step = (by: number) => {
    if (hits.length === 0) return
    const next = (hit + by + hits.length) % hits.length
    setHit(next)
    show(hits[next]!)
  }

  const pickSheet = (index: number) => {
    setSelected(null)
    setFind("")
    setParam({ s: index === 0 ? "" : data.sheets[index]!.name })
  }

  // The current tab scrolled into view, so a pick from the list is visible below.
  const tabs = React.useRef<HTMLDivElement>(null)
  React.useEffect(() => {
    tabs.current
      ?.querySelector<HTMLElement>(`[data-sheet="${sheetIndex}"]`)
      ?.scrollIntoView({ block: "nearest", inline: "nearest" })
  }, [sheetIndex])

  const selectedText = selected ? cellText(sheet.rows[selected.row]?.cells[selected.col]) : ""
  const [copied, setCopied] = React.useState(false)
  const copy = async () => {
    if (!selectedText) return
    try {
      await navigator.clipboard.writeText(selectedText)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      // Clipboard refused (no permission): the formula bar's text can still be selected by hand.
    }
  }

  // Ctrl/⌘ F opens Find; Ctrl/⌘ C copies the selected cell, as in Excel.
  React.useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey)) return
      if (event.key === "f") {
        event.preventDefault()
        findBox.current?.focus()
        findBox.current?.select()
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])
  const onGridKey = (event: React.KeyboardEvent) => {
    const typing = window.getSelection()?.toString()
    if ((event.metaKey || event.ctrlKey) && event.key === "c" && !typing) {
      event.preventDefault()
      void copy()
    }
  }

  const zoomAt = (ZOOMS as readonly number[]).indexOf(zoom)
  const switching = data.report !== report

  // Sideways on a phone the numbers wait behind a button; full screen leaves
  // only the sheet and its tabs (and asks the browser for the whole screen,
  // where it allows that — Android does, an iPhone does not).
  const [statsOpen, setStatsOpen] = React.useState(false)
  const [full, setFull] = React.useState(false)
  const toggleFull = () => {
    const next = !full
    setFull(next)
    const root = document.documentElement
    if (next && document.fullscreenEnabled && !document.fullscreenElement) {
      root.requestFullscreen?.().catch(() => {})
    } else if (!next && document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {})
    }
  }
  // Leaving the browser's full screen (Esc, the back gesture) brings the controls back too.
  React.useEffect(() => {
    const onChange = () => {
      if (!document.fullscreenElement) setFull(false)
    }
    document.addEventListener("fullscreenchange", onChange)
    return () => document.removeEventListener("fullscreenchange", onChange)
  }, [])

  const reportSwitch = (className: string) => (
    <div
      role="tablist"
      aria-label="Report"
      className={cn("grid-cols-2 gap-1 rounded-lg bg-muted p-1", className)}
    >
      {(Object.keys(REPORTS) as ReportId[]).map((id) => (
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={report === id}
          onClick={() => setParam({ r: id === "registrations" ? "" : id, s: "" })}
          className={cn(
            "rounded-md px-3 py-1.5 text-xs/relaxed font-medium whitespace-nowrap text-muted-foreground transition-colors short:py-0.5",
            report === id && "bg-background text-foreground shadow-sm"
          )}
        >
          {REPORTS[id]}
        </button>
      ))}
    </div>
  )

  /** Row count, Clear, and zoom: the status bar, or the tab bar's end when there is no room for one. */
  const status = (
    <>
      <span className="whitespace-nowrap tabular-nums">
        {filtering ? (
          <>
            <span className="font-medium text-primary">{number(shownRows)}</span> of{" "}
            {number(allRows)} rows
          </>
        ) : (
          `${number(allRows)} rows`
        )}
      </span>
      {(filtering || view.sort) && (
        <Button variant="ghost" size="sm" onClick={() => setView({ filters: {}, sort: null })}>
          <RiFilterOffLine /> Clear
        </Button>
      )}
      <div className="ml-auto flex items-center gap-0.5">
        <Button
          variant="ghost"
          size="icon-sm"
          disabled={zoomAt <= 0}
          onClick={() => setZoom(ZOOMS[zoomAt - 1]!)}
          aria-label="Zoom out"
        >
          <RiSubtractLine />
        </Button>
        <span className="w-9 text-center tabular-nums">{Math.round(zoom * 100)}%</span>
        <Button
          variant="ghost"
          size="icon-sm"
          disabled={zoomAt >= ZOOMS.length - 1}
          onClick={() => setZoom(ZOOMS[zoomAt + 1]!)}
          aria-label="Zoom in"
        >
          <RiAddLine />
        </Button>
      </div>
    </>
  )

  return (
    <div className="flex h-dvh flex-col bg-background text-foreground">
      {!full && (
        <>
          {/* Title, when it was read, the report, and the two actions. On a
              phone held sideways, all on one line and the numbers behind a button. */}
          <header className="flex flex-col gap-2 border-b border-border px-3 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 short:gap-1 short:pt-1 short:pb-1">
            <div className="flex items-center gap-2.5 short:gap-2">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground short:hidden">
                <RiFileExcel2Line className="size-4.5" />
              </span>
              <div className="flex min-w-0 flex-1 flex-col short:flex-row short:items-baseline short:gap-2">
                <h1 className="truncate font-heading text-sm font-medium short:shrink-0">
                  Registration report
                </h1>
                <p className="truncate text-2xs text-muted-foreground">
                  <span className="font-medium text-primary">Live</span> · as of {data.asOfText}
                </p>
              </div>
              {reportSwitch("hidden short:inline-grid")}
              <Button
                variant={statsOpen ? "secondary" : "ghost"}
                size="icon"
                className="hidden short:inline-flex"
                onClick={() => setStatsOpen((open) => !open)}
                aria-pressed={statsOpen}
                aria-label="The day's numbers"
              >
                <RiBarChart2Line />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                onClick={onRefresh}
                disabled={fetching}
                aria-label="Refresh"
              >
                <RiRefreshLine className={cn(fetching && "animate-spin")} />
              </Button>
              <a
                href={downloadUrl(linkKey, data.report)}
                rel="noreferrer"
                className={buttonVariants({ variant: "outline", size: "default" })}
              >
                <RiDownload2Line /> Excel
              </a>
            </div>

            {reportSwitch("grid short:hidden sm:inline-grid sm:w-fit")}

            {/* The day's numbers — what the WhatsApp message said, still true now */}
            <div
              className={cn(
                "-mx-3 flex gap-2 overflow-x-auto px-3 pb-0.5",
                !statsOpen && "short:hidden"
              )}
            >
              {data.stats.map((stat) => (
                <div
                  key={stat.label}
                  className="flex shrink-0 items-baseline gap-1.5 rounded-md border border-border px-2 py-1 short:py-0.5"
                >
                  <span className="text-3xs whitespace-nowrap text-muted-foreground">
                    {stat.label}
                  </span>
                  <span className="text-2xs font-medium whitespace-nowrap tabular-nums">
                    {stat.value}
                  </span>
                </div>
              ))}
            </div>
          </header>

          {/* The formula bar, then Find and Freeze; side by side when sideways. */}
          <div className="flex flex-col border-b border-border short:flex-row">
            <div className="flex min-h-10 min-w-0 items-stretch border-b border-border text-xs/relaxed sm:min-h-8 short:min-h-9 short:flex-1 short:border-b-0">
              <div className="flex w-16 shrink-0 items-center justify-center border-r border-border font-medium tabular-nums short:w-12">
                {selected ? cellRef(selected.row, selected.col) : ""}
              </div>
              <div className="flex shrink-0 items-center border-r border-border px-2 text-muted-foreground italic">
                fx
              </div>
              <div className="flex min-w-0 flex-1 items-center px-2 select-text">
                <span className="line-clamp-2 break-words short:line-clamp-1">
                  {selected ? (
                    selectedText
                  ) : (
                    <span className="text-muted-foreground">Tap a cell to see all of it</span>
                  )}
                </span>
              </div>
              {selectedText && (
                <div className="flex shrink-0 items-center gap-0.5 pr-1">
                  {isMobile(selectedText) && (
                    <>
                      <a
                        href={`tel:${selectedText}`}
                        aria-label={`Call ${selectedText}`}
                        className={buttonVariants({ variant: "ghost", size: "icon" })}
                      >
                        <RiPhoneLine />
                      </a>
                      <a
                        href={`https://wa.me/${selectedText.replace(/\D/g, "")}`}
                        target="_blank"
                        rel="noreferrer noopener"
                        aria-label={`WhatsApp ${selectedText}`}
                        className={buttonVariants({ variant: "ghost", size: "icon" })}
                      >
                        <RiWhatsappLine />
                      </a>
                    </>
                  )}
                  <Button variant="ghost" size="icon" onClick={copy} aria-label="Copy the cell">
                    {copied ? <RiCheckLine className="text-primary" /> : <RiFileCopyLine />}
                  </Button>
                </div>
              )}
            </div>

            <div className="flex items-center gap-1.5 px-2 py-1.5 short:w-2/5 short:shrink-0 short:border-l short:border-border short:py-1">
              <div className="relative min-w-0 flex-1 sm:max-w-xs short:max-w-none">
                <RiSearchLine className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground sm:left-2.5 sm:size-3.5" />
                <Input
                  ref={findBox}
                  type="search"
                  value={find}
                  onChange={(event) => onFind(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") step(event.shiftKey ? -1 : 1)
                  }}
                  placeholder="Find a name, number, mandal…"
                  aria-label="Find in this sheet"
                  className="pr-16 pl-9 sm:pl-8 short:h-8"
                />
                {find && (
                  <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-3xs text-muted-foreground tabular-nums">
                    {hits.length ? `${hit + 1} of ${hits.length}` : "None"}
                  </span>
                )}
              </div>
              {find && (
                <>
                  <Button
                    variant="outline"
                    size="icon"
                    onClick={() => step(-1)}
                    disabled={!hits.length}
                    aria-label="Previous match"
                  >
                    <RiArrowUpSLine />
                  </Button>
                  <Button
                    variant="outline"
                    size="icon"
                    onClick={() => step(1)}
                    disabled={!hits.length}
                    aria-label="Next match"
                  >
                    <RiArrowDownSLine />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => onFind("")}
                    aria-label="Close Find"
                  >
                    <RiCloseLine />
                  </Button>
                </>
              )}
              {!find && (
                <Button
                  variant="outline"
                  onClick={() => setFreezeOpen(true)}
                  className="ml-auto"
                  aria-label="Freeze panes"
                >
                  <RiLayoutLeftLine />
                  <span className="short:hidden">Freeze</span>
                </Button>
              )}
            </div>
          </div>
        </>
      )}

      <div
        className={cn("flex min-h-0 flex-1 flex-col", switching && "opacity-60")}
        onKeyDown={onGridKey}
      >
        <SheetGrid
          sheet={sheet}
          rows={rows}
          frozenRows={freeze.rows}
          frozenCols={freeze.cols}
          zoom={zoom}
          selected={selected}
          onSelect={setSelected}
          matches={hitSet}
          filteredCols={filteredCols}
          sort={view.sort}
          filtering={filtering}
          onColumnMenu={setMenuCol}
          columns={columns}
          onResize={setWidth}
          onFit={fit}
          reveal={reveal}
        />
      </div>

      {/* Status bar: rows, filters, zoom. Folded into the tab bar when short or full screen. */}
      {!full && (
        <div className="flex items-center gap-2 border-t border-border bg-muted/50 px-2 py-1 text-2xs text-muted-foreground short:hidden">
          {status}
        </div>
      )}

      {/* Sheet tabs, along the bottom as in Excel */}
      <nav
        aria-label="Sheets"
        className="flex items-stretch border-t border-border bg-muted pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]"
      >
        <button
          type="button"
          onClick={toggleFull}
          aria-pressed={full}
          aria-label={full ? "Show the controls" : "Sheet only, full screen"}
          className={cn(
            "flex shrink-0 items-center border-r border-border px-3 hover:text-foreground",
            full ? "bg-primary/10 text-primary" : "text-muted-foreground"
          )}
        >
          {full ? <RiFullscreenExitLine className="size-4" /> : <RiFullscreenLine className="size-4" />}
        </button>
        <button
          type="button"
          onClick={() => setSheetsOpen(true)}
          aria-label="All sheets"
          className="flex shrink-0 items-center gap-1 border-r border-border px-3 text-2xs text-muted-foreground hover:text-foreground"
        >
          <RiListUnordered className="size-4" />
          <span className="tabular-nums">{data.sheets.length}</span>
        </button>
        <div ref={tabs} className="flex min-w-0 flex-1 overflow-x-auto">
          {data.sheets.map((s, index) => (
            <button
              key={s.name}
              type="button"
              data-sheet={index}
              aria-current={index === sheetIndex ? "page" : undefined}
              onClick={() => pickSheet(index)}
              className={cn(
                "shrink-0 border-r border-b-2 border-r-border border-b-transparent px-3 py-2 text-2xs whitespace-nowrap text-muted-foreground hover:text-foreground sm:py-1.5",
                index === sheetIndex && "border-b-primary bg-background font-semibold text-primary"
              )}
            >
              {s.name}
            </button>
          ))}
        </div>
        <div
          className={cn(
            "shrink-0 items-center gap-2 border-l border-border px-2 text-2xs text-muted-foreground",
            full ? "flex" : "hidden short:flex"
          )}
        >
          {status}
        </div>
      </nav>

      {menuCol !== null && (
        <ColumnMenu
          key={`${viewKey}:${menuCol}`}
          col={menuCol}
          heading={names[menuCol] || undefined}
          values={columnValues(sheet, menuCol, freeze.rows)}
          allowed={view.filters[menuCol]}
          sort={view.sort}
          onSort={(sort) => setView({ sort })}
          onFilter={(allowed) => {
            const filters = { ...view.filters }
            if (allowed) filters[menuCol] = allowed
            else delete filters[menuCol]
            setSelected(null)
            setView({ filters })
          }}
          onStep={(by) => setWidth(menuCol, columns[menuCol]! + by * WIDTH_STEP)}
          onFit={() => fit(menuCol)}
          onResetWidth={
            customWidths[widthKey(menuCol)] === undefined
              ? undefined
              : () => setWidth(menuCol, undefined)
          }
          onClose={() => setMenuCol(null)}
        />
      )}
      {sheetsOpen && (
        <SheetList
          sheets={data.sheets.map((s) => ({ name: s.name, rows: sheetDataRows(s) }))}
          current={sheetIndex}
          onPick={pickSheet}
          onClose={() => setSheetsOpen(false)}
        />
      )}
      {freezeOpen && (
        <FreezeMenu
          selected={selected}
          selectedRef={selected ? cellRef(selected.row, selected.col) : undefined}
          nameCol={nameCol}
          current={freeze}
          maxRows={MAX_FROZEN_ROWS}
          onFreeze={(next) => setView({ freeze: next })}
          onClose={() => setFreezeOpen(false)}
        />
      )}
    </div>
  )
}

import { RiArrowDownLine, RiArrowDownSLine, RiArrowUpLine, RiFilter3Line } from "@remixicon/react"
import { cn } from "cn"
import * as React from "react"

import {
  cellText,
  clampColumn,
  columnAt100,
  columnLetter,
  columnPx,
  frozenShift,
  groupEdges,
  rowSpans,
  gutterPx,
  rowPx,
  type CellPos,
  type ReportSheet,
  type SheetRow,
  type Sort,
} from "./sheet"

/**
 * One sheet, drawn the way Excel draws it: column letters along the top, row
 * numbers down the side, gridlines, the file's own fills, and panes that stay
 * put while the rest scrolls. Read-only — a tap selects a cell, nothing edits.
 *
 * "Devotees by mandal" is about 1,500 rows by 19 columns, so only the rows in
 * view (and a few either side) are in the page at any moment; the rest are an
 * empty box of the right height, so the scrollbar still tells the truth.
 *
 * The panes are CSS `position: sticky` inside one scrolling box: the letters
 * and frozen rows stick to the top, the row numbers and frozen columns to the
 * left. Every cell is opaque, so a pane never shows what scrolls under it.
 * The row numbers sit above frozen columns, which may slide under them
 * (`frozenShift`), and the top panes above both.
 */

/** Rows drawn beyond the ones in view, so a fast flick does not show a blank. */
const OVERSCAN = 8

export type RevealRequest = { pos: CellPos; n: number }

export function SheetGrid({
  sheet,
  rows,
  frozenRows,
  frozenCols,
  zoom,
  selected,
  onSelect,
  matches,
  filteredCols,
  sort,
  filtering,
  onColumnMenu,
  columns,
  onResize,
  onFit,
  reveal,
  folded,
  onToggleFold,
}: {
  sheet: ReportSheet
  /** The rows below the frozen ones, as indices into `sheet.rows`, in the order shown. */
  rows: readonly number[]
  frozenRows: number
  frozenCols: number
  zoom: number
  selected: CellPos | null
  onSelect: (pos: CellPos) => void
  /** Cells Find matched, as "row:col". */
  matches: ReadonlySet<string>
  filteredCols: ReadonlySet<number>
  sort: Sort | null
  /** Some rows are hidden: row numbers turn the accent colour, as in Excel. */
  filtering: boolean
  onColumnMenu: (col: number) => void
  /** Each column's width, px at 100 %. */
  columns: readonly number[]
  /** Band rows (indices into `sheet.rows`) whose data rows are folded away. */
  folded: ReadonlySet<number>
  onToggleFold: (row: number) => void
  /** A column's edge was dragged to this width (px at 100 %). */
  onResize: (col: number, px: number) => void
  /** A column's edge was double-clicked: fit it to its text. */
  onFit: (col: number) => void
  /** Scroll so this cell is in view; `n` changes to ask again for the same cell. */
  reveal: RevealRequest | null
}) {
  const scroller = React.useRef<HTMLDivElement>(null)
  const [view, setView] = React.useState({ top: 0, height: 800, width: 800 })

  const rowH = rowPx(zoom)
  const gutter = gutterPx(zoom)
  const fontSize = Math.round(12 * zoom * 10) / 10
  /** The column whose edge is being dragged; its width is saved on release. */
  const [drag, setDrag] = React.useState<{
    col: number
    startX: number
    from: number
    px: number
  } | null>(null)
  // Where a date or other group starts and ends: a dark line at each side.
  const edges = React.useMemo(() => groupEdges(sheet), [sheet])
  // Cells merged down rows: the tall cell in its first row, blank cells below it.
  const spans = React.useMemo(() => rowSpans(sheet), [sheet])
  const widths = React.useMemo(
    () => columns.map((px, col) => columnPx(drag?.col === col ? drag.px : px, zoom)),
    [columns, drag, zoom]
  )
  /** Each column's left edge, from the scroller's left. */
  const lefts = React.useMemo(() => {
    const out: number[] = []
    let x = gutter
    for (const w of widths) {
      out.push(x)
      x += w
    }
    return out
  }, [widths, gutter])
  const totalW = gutter + widths.reduce((a, b) => a + b, 0)
  const cols = Math.min(frozenCols, widths.length)
  const shift = frozenShift(widths, cols, gutter, view.width)
  /** The frozen pane's right edge once the sheet is scrolled sideways. */
  const frozenW = (cols > 0 ? lefts[cols - 1]! + widths[cols - 1]! : gutter) - shift
  const stick = (col: number) => (col < cols ? lefts[col]! - shift : undefined)
  const topH = rowH * (1 + frozenRows)

  // What is in view, read on scroll and on resize. One read per frame at most.
  React.useEffect(() => {
    const box = scroller.current
    if (!box) return
    let frame = 0
    const read = () => {
      frame = 0
      setView({ top: box.scrollTop, height: box.clientHeight, width: box.clientWidth })
    }
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(read)
    }
    read()
    box.addEventListener("scroll", onScroll, { passive: true })
    const observer = new ResizeObserver(read)
    observer.observe(box)
    return () => {
      box.removeEventListener("scroll", onScroll)
      observer.disconnect()
      if (frame) cancelAnimationFrame(frame)
    }
  }, [])

  // A new sheet starts at its top-left corner, as Excel opens one. By name: the
  // five-minute refresh brings the same sheet anew, and must not lose the place.
  React.useEffect(() => {
    scroller.current?.scrollTo({ top: 0, left: 0 })
  }, [sheet.name])

  const revealCell = React.useCallback(
    (pos: CellPos) => {
      const box = scroller.current
      if (!box) return
      if (pos.row >= frozenRows) {
        const k = rows.indexOf(pos.row)
        if (k >= 0) {
          const y = topH + k * rowH
          if (y < box.scrollTop + topH) box.scrollTop = y - topH
          else if (y + rowH > box.scrollTop + box.clientHeight)
            box.scrollTop = y + rowH - box.clientHeight
        }
      }
      if (pos.col >= cols) {
        const x = lefts[pos.col] ?? 0
        const w = widths[pos.col] ?? 0
        if (x < box.scrollLeft + frozenW) box.scrollLeft = x - frozenW
        else if (x + w > box.scrollLeft + box.clientWidth)
          box.scrollLeft = x + w - box.clientWidth
      } else {
        // A frozen column that slid under the row numbers: scroll back to it.
        const x = (lefts[pos.col] ?? 0) - gutter
        if (x < shift) box.scrollLeft = Math.min(box.scrollLeft, x)
      }
    },
    [rows, frozenRows, topH, rowH, cols, lefts, widths, frozenW, shift, gutter]
  )

  React.useEffect(() => {
    if (reveal) revealCell(reveal.pos)
    // Only a new request scrolls; a re-render for another reason must not.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reveal])

  // Arrow keys move the selection, as in Excel; the page handles copy.
  const onKeyDown = (event: React.KeyboardEvent) => {
    const moves: Record<string, [number, number]> = {
      ArrowUp: [-1, 0],
      ArrowDown: [1, 0],
      ArrowLeft: [0, -1],
      ArrowRight: [0, 1],
    }
    const move = moves[event.key]
    if (!move) return
    event.preventDefault()
    const order = [...Array.from({ length: frozenRows }, (_, i) => i), ...rows]
    const from = selected ?? { row: order[0] ?? 0, col: 0 }
    const at = Math.max(0, order.indexOf(from.row))
    const row = order[Math.min(order.length - 1, Math.max(0, at + move[0]))] ?? from.row
    const col = Math.min(widths.length - 1, Math.max(0, from.col + move[1]))
    const pos = selected ? { row, col } : from
    onSelect(pos)
    revealCell(pos)
  }

  const first = Math.max(0, Math.floor(view.top / rowH) - OVERSCAN)
  const last = Math.min(rows.length, Math.ceil((view.top + view.height) / rowH) + OVERSCAN)

  const drawRow = (index: number, top?: number) => {
    const row = sheet.rows[index]
    if (!row) return null
    const isSelectedRow = selected?.row === index
    return (
      <div
        key={index}
        role="row"
        className={cn("flex", top !== undefined && "absolute left-0")}
        style={{ top, height: rowH, width: totalW }}
      >
        <div
          role="rowheader"
          className={cn(
            "sticky left-0 z-20 flex shrink-0 items-center justify-end border-r border-b border-border pr-1.5 tabular-nums",
            isSelectedRow
              ? "bg-sheet-pick font-medium text-primary"
              : cn("bg-muted", filtering ? "text-primary" : "text-muted-foreground")
          )}
          style={{ width: gutter, fontSize: fontSize * 0.9 }}
        >
          {index + 1}
        </div>
        {row.span ? (
          <SpanCell
            row={row}
            width={totalW - gutter}
            gutter={gutter}
            selected={isSelectedRow && selected?.col === 0}
            matched={matches.has(`${index}:0`)}
            onSelect={() => onSelect({ row: index, col: 0 })}
            fold={row.collapsible ? (folded.has(index) ? "closed" : "open") : undefined}
            onToggleFold={row.collapsible ? () => onToggleFold(index) : undefined}
          />
        ) : (
          segmentsOf(row, widths).map(({ col, span, width }) =>
            spans.covered.get(index)?.has(col) ? (
              <div key={col} className="shrink-0" style={{ width }} />
            ) : (
            <Cell
              key={col}
              row={row}
              col={col}
              width={width}
              rowSpan={spans.anchors.get(index)?.get(col) ?? 1}
              rowH={rowH}
              left={stick(col)}
              edge={col + span - 1 === cols - 1}
              center={span > 1}
              groupStart={edges.start.has(col)}
              groupEnd={edges.end.has(col + span - 1)}
              selected={isSelectedRow && selected?.col === col}
              matched={matches.has(`${index}:${col}`)}
              onSelect={() => onSelect({ row: index, col })}
            />
            )
          )
        )}
      </div>
    )
  }

  return (
    <div
      ref={scroller}
      tabIndex={0}
      role="grid"
      aria-label={sheet.name}
      aria-readonly="true"
      aria-rowcount={sheet.rows.length}
      onKeyDown={onKeyDown}
      className="relative isolate min-h-0 flex-1 touch-manipulation overflow-auto overscroll-contain bg-background outline-none select-none"
      style={{ fontSize }}
    >
      <div style={{ width: totalW }}>
        {/* The panes along the top: column letters, then the frozen rows. */}
        <div
          className={cn(
            "sticky top-0 z-30",
            // The line under frozen rows, as Excel draws it.
            frozenRows > 0 && "border-b-2 border-muted-foreground/30"
          )}
          style={{ width: totalW }}
        >
          <div className="flex" style={{ height: rowH, width: totalW }}>
            <div
              aria-hidden
              className="sticky left-0 z-20 shrink-0 border-r border-b border-border bg-muted"
              style={{ width: gutter }}
            />
            {widths.map((width, col) => (
              <div
                key={col}
                role="columnheader"
                className={cn(
                  "relative shrink-0 border-r border-b border-border",
                  col < cols && "sticky z-10",
                  selected?.col === col
                    ? "bg-sheet-pick font-medium text-primary"
                    : cn(
                        "bg-muted hover:bg-accent",
                        filteredCols.has(col) ? "text-primary" : "text-muted-foreground"
                      )
                )}
                style={{ width, left: stick(col), fontSize: fontSize * 0.9 }}
              >
                <button
                  type="button"
                  onClick={() => onColumnMenu(col)}
                  aria-label={`Column ${columnLetter(col)}: sort, filter and width`}
                  className="flex size-full items-center justify-center gap-0.5 overflow-hidden"
                >
                  {columnLetter(col)}
                  {sort?.col === col ? (
                    sort.dir === "asc" ? (
                      <RiArrowUpLine className="size-3 text-primary" />
                    ) : (
                      <RiArrowDownLine className="size-3 text-primary" />
                    )
                  ) : null}
                  {filteredCols.has(col) ? (
                    <RiFilter3Line className="size-3" />
                  ) : (
                    <RiArrowDownSLine className="size-3 opacity-50" />
                  )}
                </button>
                {/* The edge to drag, wider for a finger. Pointer only: the
                    column menu has the same for keyboards and screen readers. */}
                <div
                  aria-hidden
                  title="Drag to resize, double-click to fit"
                  onPointerDown={(event) => {
                    if (event.button !== 0) return
                    event.currentTarget.setPointerCapture(event.pointerId)
                    const px = columns[col]!
                    setDrag({ col, startX: event.clientX, from: width, px })
                  }}
                  onPointerMove={(event) => {
                    if (drag?.col !== col) return
                    const drawn = drag.from + event.clientX - drag.startX
                    setDrag({ ...drag, px: clampColumn(columnAt100(drawn, zoom)) })
                  }}
                  onPointerUp={() => {
                    if (drag?.col === col && drag.px !== columns[col]) onResize(col, drag.px)
                    setDrag(null)
                  }}
                  onPointerCancel={() => setDrag(null)}
                  onDoubleClick={() => onFit(col)}
                  className={cn(
                    "absolute inset-y-0 right-0 w-2 cursor-col-resize touch-none border-r-2 border-transparent hover:border-primary pointer-coarse:w-4",
                    drag?.col === col && "border-primary"
                  )}
                />
              </div>
            ))}
          </div>
          {Array.from({ length: frozenRows }, (_, i) => drawRow(i))}
        </div>
        {/* Everything else, only the rows in view drawn. */}
        <div className="relative" style={{ height: rows.length * rowH }}>
          {rows.slice(first, last).map((index, k) => drawRow(index, (first + k) * rowH))}
        </div>
      </div>
    </div>
  )
}

/** A row's fill and weight by its kind — the file's ROW_STYLE (upasana-be lib/daily-report.ts). */
const KIND_BG: Record<SheetRow["kind"], string> = {
  title: "bg-background",
  note: "bg-background",
  blank: "bg-background",
  band: "bg-sheet-band",
  header: "bg-sheet-header",
  data: "bg-background",
  total: "bg-background",
}
const BOLD = new Set<SheetRow["kind"]>(["title", "band", "header", "total"])

/** A cell's fill and weight. A Find match tints the cell instead of its own fill. */
const cellLook = (kind: SheetRow["kind"], matched: boolean) =>
  cn(matched ? "bg-sheet-pick" : KIND_BG[kind], BOLD.has(kind) && "font-semibold")

/**
 * A row's cells as drawn: a cell merged across columns (`merges`) is one
 * wide cell, its text centred, and the columns it covers are not drawn again.
 */
function segmentsOf(row: SheetRow, widths: readonly number[]) {
  const out: { col: number; span: number; width: number }[] = []
  for (let col = 0; col < widths.length; ) {
    const span = Math.max(1, Math.min(widths.length - col, row.merges?.[col]?.cols ?? 1))
    out.push({ col, span, width: widths.slice(col, col + span).reduce((a, b) => a + b, 0) })
    col += span
  }
  return out
}

function Cell({
  row,
  col,
  width,
  left,
  edge,
  center,
  groupStart,
  groupEnd,
  rowSpan,
  rowH,
  selected,
  matched,
  onSelect,
}: {
  row: SheetRow
  col: number
  width: number
  /** Set for a frozen column: where it sticks. */
  left?: number
  /** Rows this cell is merged down (1 for a single cell), and the height of one row. */
  rowSpan: number
  rowH: number
  /** The last frozen column: the line Excel draws beside the pane. */
  edge: boolean
  /** A merged cell: its text sits in the middle of the span. */
  center: boolean
  /** The first and last column of a group (a date, say): drawn with a dark line. */
  groupStart: boolean
  groupEnd: boolean
  selected: boolean
  matched: boolean
  onSelect: () => void
}) {
  const value = row.cells[col] ?? null
  return (
    <div
      role="gridcell"
      aria-selected={selected}
      onClick={onSelect}
      title={typeof value === "string" && value.length > 12 ? value : undefined}
      className={cn(
        "flex shrink-0 items-center overflow-hidden border-r border-b border-border/70 px-1.5 whitespace-nowrap",
        center && "justify-center text-center",
        groupStart && "border-l-2 border-l-foreground/70",
        groupEnd && "border-r-2 border-r-foreground/70",
        cellLook(row.kind, matched),
        typeof value === "number" && "justify-end tabular-nums",
        edge && "border-r-2 border-r-muted-foreground/30",
        selected && "outline-2 -outline-offset-2 outline-primary",
        // Frozen cells stick above the ones scrolling under them; a selected
        // one only needs to sit above its neighbours for its outline to show.
        left !== undefined ? "sticky z-10" : (selected || rowSpan > 1) && "relative z-1"
      )}
      style={{ width, left, height: rowSpan > 1 ? rowSpan * rowH : undefined }}
    >
      <span className="truncate">{cellText(value)}</span>
    </div>
  )
}

/** A title or mandal band across the whole table. Its text stays in view when scrolled sideways. */
function SpanCell({
  row,
  width,
  gutter,
  selected,
  matched,
  onSelect,
  fold,
  onToggleFold,
}: {
  row: SheetRow
  width: number
  gutter: number
  selected: boolean
  matched: boolean
  onSelect: () => void
  /** Set on a band that folds: whether its rows are shown. */
  fold?: "open" | "closed"
  onToggleFold?: () => void
}) {
  return (
    <div
      role="gridcell"
      aria-selected={selected}
      aria-expanded={fold === undefined ? undefined : fold === "open"}
      onClick={() => {
        onSelect()
        onToggleFold?.()
      }}
      className={cn(
        "flex shrink-0 items-center border-b border-border/70 whitespace-nowrap",
        cellLook(row.kind, matched),
        row.kind === "title" && "text-[1.15em]",
        selected && "relative z-1 outline-2 -outline-offset-2 outline-primary"
      )}
      style={{ width }}
    >
      <span className="sticky px-1.5" style={{ left: gutter }}>
        {fold !== undefined && <span className="mr-1.5 inline-block w-3">{fold === "open" ? "▾" : "▸"}</span>}
        {cellText(row.cells[0])}
      </span>
    </div>
  )
}

import {
  RiAddLine,
  RiCheckLine,
  RiSearchLine,
  RiSortAsc,
  RiSortDesc,
  RiSubtractLine,
} from "@remixicon/react"
import { cn } from "cn"
import * as React from "react"

import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/choice"
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"

import { columnLetter, type CellPos, type Sort } from "./sheet"

/** The filter list stops here; the search box narrows past it. */
const VALUES_SHOWN = 200

/**
 * Excel's AutoFilter dropdown, for one column: sort the sheet by it, or tick
 * which of its values to show. Ticks apply on "Apply", as in Excel. The width
 * changes at once: the same as dragging the column's edge, for a finger that
 * cannot catch it, a keyboard or a screen reader.
 */
export function ColumnMenu({
  col,
  heading,
  values,
  allowed,
  sort,
  onSort,
  onFilter,
  onStep,
  onFit,
  onResetWidth,
  onClose,
}: {
  col: number
  /** The column's heading in the sheet, e.g. "Full name", when it has one. */
  heading?: string
  /** Every value in the column, with how many rows hold it. */
  values: { text: string; count: number }[]
  /** The values shown now; undefined when the column is not filtered. */
  allowed?: ReadonlySet<string>
  sort: Sort | null
  onSort: (sort: Sort | null) => void
  /** undefined clears the column's filter. */
  onFilter: (allowed: Set<string> | undefined) => void
  /** Wider (1) or narrower (-1) by one step. */
  onStep: (by: 1 | -1) => void
  onFit: () => void
  /** Set when the reader has changed this column's width. */
  onResetWidth?: () => void
  onClose: () => void
}) {
  const [query, setQuery] = React.useState("")
  const [ticked, setTicked] = React.useState<Set<string>>(
    () => new Set(allowed ?? values.map((v) => v.text))
  )

  const q = query.trim().toLowerCase()
  const matching = q ? values.filter((v) => v.text.toLowerCase().includes(q)) : values
  const shown = matching.slice(0, VALUES_SHOWN)
  const allTicked = matching.every((v) => ticked.has(v.text))

  const toggleAll = () =>
    setTicked((current) => {
      const next = new Set(current)
      for (const v of matching) {
        if (allTicked) next.delete(v.text)
        else next.add(v.text)
      }
      return next
    })

  const toggle = (text: string) =>
    setTicked((current) => {
      const next = new Set(current)
      if (next.has(text)) next.delete(text)
      else next.add(text)
      return next
    })

  const apply = () => {
    // With a search typed, Excel keeps only what the search found and was ticked.
    const kept = q ? new Set(matching.filter((v) => ticked.has(v.text)).map((v) => v.text)) : ticked
    onFilter(kept.size === values.length ? undefined : kept)
    onClose()
  }

  const sortBy = (dir: Sort["dir"]) => {
    onSort(sort?.col === col && sort.dir === dir ? null : { col, dir })
    onClose()
  }

  const name = `Column ${columnLetter(col)}${heading ? ` · ${heading}` : ""}`

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader title={name} description="Sort by this column, change its width, or choose which rows to show." />
        <DialogBody className="gap-3">
          <div className="grid grid-cols-2 gap-2">
            <Button
              variant={sort?.col === col && sort.dir === "asc" ? "secondary" : "outline"}
              size="lg"
              onClick={() => sortBy("asc")}
            >
              <RiSortAsc /> Sort A → Z
              {sort?.col === col && sort.dir === "asc" && <RiCheckLine className="text-primary" />}
            </Button>
            <Button
              variant={sort?.col === col && sort.dir === "desc" ? "secondary" : "outline"}
              size="lg"
              onClick={() => sortBy("desc")}
            >
              <RiSortDesc /> Sort Z → A
              {sort?.col === col && sort.dir === "desc" && <RiCheckLine className="text-primary" />}
            </Button>
          </div>
          {sort?.col === col && (
            <p className="text-2xs/relaxed text-muted-foreground">
              Tap the sort again to put the rows back in the report&apos;s order.
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs/relaxed font-medium">Width</span>
            <Button variant="outline" size="icon-lg" onClick={() => onStep(-1)} aria-label="Narrower">
              <RiSubtractLine />
            </Button>
            <Button variant="outline" size="icon-lg" onClick={() => onStep(1)} aria-label="Wider">
              <RiAddLine />
            </Button>
            <Button
              variant="outline"
              size="lg"
              onClick={() => {
                onFit()
                onClose()
              }}
            >
              Fit to text
            </Button>
            {onResetWidth && (
              <Button variant="ghost" size="lg" onClick={onResetWidth}>
                Reset
              </Button>
            )}
          </div>

          <div className="relative">
            <RiSearchLine className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground sm:left-2.5 sm:size-3.5" />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search values"
              aria-label="Search this column's values"
              className="pl-9 sm:pl-8"
            />
          </div>

          <div className="flex flex-col gap-1.5 rounded-md border border-border p-2.5">
            <Checkbox
              label={q ? "Select all search results" : "Select all"}
              checked={allTicked && matching.length > 0}
              onChange={toggleAll}
            />
            <div className="flex max-h-64 flex-col gap-1.5 overflow-y-auto border-t border-border pt-1.5">
              {shown.map((v) => (
                <Checkbox
                  key={v.text}
                  checked={ticked.has(v.text)}
                  onChange={() => toggle(v.text)}
                  label={
                    <span className="flex items-baseline gap-2">
                      <span className={cn(!v.text && "text-muted-foreground italic")}>
                        {v.text || "(Blanks)"}
                      </span>
                      <span className="text-3xs font-normal text-muted-foreground tabular-nums">
                        {v.count}
                      </span>
                    </span>
                  }
                />
              ))}
              {matching.length === 0 && (
                <p className="py-2 text-2xs text-muted-foreground">No value matches.</p>
              )}
              {matching.length > VALUES_SHOWN && (
                <p className="py-1 text-2xs/relaxed text-muted-foreground">
                  Showing {VALUES_SHOWN} of {matching.length}. Search to find the rest.
                </p>
              )}
            </div>
          </div>
        </DialogBody>
        <DialogFooter>
          {allowed && (
            <Button
              variant="ghost"
              size="lg"
              className="mr-auto"
              onClick={() => {
                onFilter(undefined)
                onClose()
              }}
            >
              Clear filter
            </Button>
          )}
          <Button variant="outline" size="lg" onClick={onClose}>
            Cancel
          </Button>
          <Button size="lg" onClick={apply} disabled={q ? !matching.some((v) => ticked.has(v.text)) : ticked.size === 0}>
            Apply
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Every sheet at once: the tab strip holds 38 of them, too many to scroll past on a phone. */
export function SheetList({
  sheets,
  current,
  onPick,
  onClose,
}: {
  sheets: { name: string; rows: number }[]
  current: number
  onPick: (index: number) => void
  onClose: () => void
}) {
  const [query, setQuery] = React.useState("")
  const q = query.trim().toLowerCase()
  const list = sheets
    .map((sheet, index) => ({ ...sheet, index }))
    .filter((sheet) => !q || sheet.name.toLowerCase().includes(q))

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader title="All sheets" description={`${sheets.length} sheets: the whole list, the totals, then one per mandal.`} />
        <DialogBody className="gap-3">
          <div className="relative">
            <RiSearchLine className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground sm:left-2.5 sm:size-3.5" />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Find a mandal"
              aria-label="Find a sheet"
              className="pl-9 sm:pl-8"
            />
          </div>
          <ul className="flex flex-col">
            {list.map((sheet) => (
              <li key={sheet.index}>
                <button
                  type="button"
                  onClick={() => {
                    onPick(sheet.index)
                    onClose()
                  }}
                  className={cn(
                    "flex w-full items-center justify-between gap-3 rounded-md px-2.5 py-2.5 text-left text-xs/relaxed hover:bg-muted sm:py-1.5",
                    sheet.index === current && "bg-primary/10 font-medium text-primary"
                  )}
                >
                  <span className="truncate">{sheet.name}</span>
                  <span className="shrink-0 text-2xs text-muted-foreground tabular-nums">
                    {sheet.rows} {sheet.rows === 1 ? "row" : "rows"}
                  </span>
                </button>
              </li>
            ))}
            {list.length === 0 && (
              <li className="px-2.5 py-2 text-2xs text-muted-foreground">No sheet matches.</li>
            )}
          </ul>
        </DialogBody>
      </DialogContent>
    </Dialog>
  )
}

export type Freeze = { rows: number; cols: number }

/** Excel's Freeze Panes menu, plus the one this report needs most: names in view. */
export function FreezeMenu({
  selected,
  selectedRef,
  nameCol,
  current,
  maxRows,
  onFreeze,
  onClose,
}: {
  selected: CellPos | null
  /** "D12" */
  selectedRef?: string
  /** The "Full name" column, when the sheet has one. */
  nameCol: number
  current: Freeze
  /** More frozen rows than this would leave no room to scroll on a phone. */
  maxRows: number
  onFreeze: (freeze: Freeze) => void
  onClose: () => void
}) {
  const pick = (freeze: Freeze) => {
    onFreeze(freeze)
    onClose()
  }
  const options: { label: string; hint: string; freeze: Freeze; disabled?: boolean }[] = [
    ...(nameCol >= 0
      ? [
          {
            label: "Keep names in view",
            hint: "Columns up to Full name stay put while you scroll sideways.",
            freeze: { rows: current.rows, cols: nameCol + 1 },
          },
        ]
      : []),
    {
      label: selectedRef ? `Freeze panes at ${selectedRef}` : "Freeze panes",
      hint: selected
        ? "Rows above and columns left of the selected cell stay put."
        : "Select a cell first: rows above it and columns left of it stay put.",
      freeze: selected
        ? { rows: Math.min(selected.row, maxRows), cols: selected.col }
        : current,
      disabled: !selected,
    },
    { label: "Freeze top row", hint: "Row 1 stays put.", freeze: { rows: 1, cols: current.cols } },
    {
      label: "Freeze first column",
      hint: "Column A stays put.",
      freeze: { rows: current.rows, cols: 1 },
    },
    { label: "Unfreeze panes", hint: "Everything scrolls.", freeze: { rows: 0, cols: 0 } },
  ]

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader title="Freeze panes" description="Keep rows or columns in view while the rest of the sheet scrolls." />
        <DialogBody className="gap-1">
          {options.map((option) => (
            <button
              key={option.label}
              type="button"
              disabled={option.disabled}
              onClick={() => pick(option.freeze)}
              className="flex flex-col items-start gap-0.5 rounded-md px-2.5 py-2.5 text-left hover:bg-muted disabled:opacity-50 sm:py-1.5"
            >
              <span className="text-xs/relaxed font-medium">{option.label}</span>
              <span className="text-2xs/relaxed text-muted-foreground">{option.hint}</span>
            </button>
          ))}
        </DialogBody>
      </DialogContent>
    </Dialog>
  )
}

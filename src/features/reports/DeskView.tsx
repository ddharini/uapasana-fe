import { RiArrowDownSLine, RiArrowRightSLine } from "@remixicon/react"
import { cn } from "cn"
import * as React from "react"

import {
  drillReport,
  type Desk,
  type DeskCell,
  type DeskGrid,
  type DeskTable,
} from "./desks"
import { fromPreset, type Report } from "./model"

const number = new Intl.NumberFormat("en-IN")

/**
 * One team's desk: its grid (a row per day, a column per thing the team
 * counts), every number a button that opens the people behind it, and the
 * team's whole-stay lists underneath. The tabs, the split and the counting
 * choice are the screen's (`Reports`); this draws them.
 */
export function DeskView({
  desk,
  table,
  grid,
  split,
  counting,
  onOpen,
}: {
  desk: Desk
  table: DeskTable
  grid: DeskGrid
  split: boolean
  counting: Report
  onOpen: (report: Report) => void
}) {
  const [showExtra, setShowExtra] = React.useState(false)
  const extraDays = grid.rows.filter((row) => row.extra).length
  const rows = grid.rows.filter((row) => showExtra || !row.extra)
  const withPeople = table.columns.some((c) => c.withPeople)

  const open = (
    columnIndex: number,
    cell: DeskCell,
    day: string | null,
    splitLabel?: string
  ) =>
    onOpen(
      drillReport(desk, table, columnIndex, cell, counting, day, splitLabel)
    )

  const cells = (
    list: DeskCell[],
    day: string | null,
    splitLabel?: string,
    strong?: boolean
  ) =>
    list.map((cell, index) => (
      <td key={table.columns[index].key} className="px-1 py-0.5 text-right">
        <NumberCell
          cell={cell}
          withPeople={withPeople}
          strong={strong}
          onOpen={
            cell.filters && cell.value > 0
              ? () => open(index, cell, day, splitLabel)
              : undefined
          }
        />
      </td>
    ))

  return (
    <div className="flex flex-col gap-3">
      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="w-full text-left text-xs/relaxed tabular-nums">
          <thead className="bg-muted/50 text-muted-foreground">
            <tr>
              <th className="sticky left-0 bg-muted px-3 py-2 font-medium sm:bg-transparent">
                {table.days === "landing" ? "Landing on" : "Day"}
              </th>
              {table.columns.map((column) => (
                <th
                  key={column.key}
                  className="px-3 py-2 text-right font-medium whitespace-nowrap"
                >
                  {column.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.length === 0 && (
              <tr>
                <td
                  colSpan={table.columns.length + 1}
                  className="px-3 py-6 text-center text-muted-foreground"
                >
                  Nobody yet.
                </td>
              </tr>
            )}
            {rows.map((row) => (
              <React.Fragment key={row.day}>
                <tr className={cn(row.extra && "bg-muted/20")}>
                  <th
                    scope="row"
                    className="sticky left-0 bg-card px-3 py-2 font-medium whitespace-nowrap"
                  >
                    {row.label.split(" · ")[0]}
                    {row.label.includes(" · ") && (
                      <span className="block text-2xs font-normal text-muted-foreground">
                        {row.label.split(" · ")[1]}
                      </span>
                    )}
                  </th>
                  {cells(row.cells, row.day, undefined, true)}
                </tr>
                {row.split.map((s) => (
                  <tr key={s.label} className="border-t-0! text-muted-foreground">
                    <th
                      scope="row"
                      className="sticky left-0 bg-card py-0.5 pr-3 pl-6 text-2xs font-normal whitespace-nowrap"
                    >
                      {s.label}
                    </th>
                    {cells(s.cells, row.day, s.label)}
                  </tr>
                ))}
              </React.Fragment>
            ))}
          </tbody>
          <tfoot className="border-t border-border bg-muted/30">
            <tr>
              <th
                scope="row"
                className="sticky left-0 bg-muted px-3 py-2 font-medium sm:bg-transparent"
              >
                Total
                {extraDays > 0 && !showExtra && (
                  <span className="block text-2xs font-normal text-muted-foreground">
                    all days
                  </span>
                )}
              </th>
              {cells(grid.total, null, undefined, true)}
            </tr>
            {grid.totalSplit.map((s) => (
              <tr key={s.label} className="text-muted-foreground">
                <th
                  scope="row"
                  className="sticky left-0 bg-muted py-0.5 pr-3 pl-6 text-2xs font-normal whitespace-nowrap sm:bg-transparent"
                >
                  {s.label}
                </th>
                {cells(s.cells, null, s.label)}
              </tr>
            ))}
          </tfoot>
        </table>
      </div>

      {extraDays > 0 && (
        <button
          type="button"
          onClick={() => setShowExtra((v) => !v)}
          className="flex items-center gap-1 self-start text-xs text-primary hover:underline"
        >
          {showExtra ? (
            <RiArrowDownSLine className="size-4" />
          ) : (
            <RiArrowRightSLine className="size-4" />
          )}
          {showExtra ? "Hide" : "Show"} {extraDays} more{" "}
          {extraDays === 1 ? "day" : "days"} (Swayam Sevaks here early for seva)
        </button>
      )}

      <p className="text-2xs/relaxed text-muted-foreground">
        {table.hint} Tap a number for the names, a breakdown by mandal, and
        Excel or PDF.
        {split && " The age rows add up to the day's number."}
      </p>

      {desk.lists.length > 0 && (
        <section className="mt-2 flex flex-col gap-2">
          <h2 className="font-heading text-sm font-medium">
            Lists for the whole stay
          </h2>
          <ul className="flex flex-col divide-y divide-border rounded-lg border border-border">
            {desk.lists.map((preset) => (
              <li key={preset.label}>
                <button
                  type="button"
                  onClick={() =>
                    onOpen({ ...fromPreset(preset, counting), desk: desk.id })
                  }
                  className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/50"
                >
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="text-xs/relaxed font-medium">
                      {preset.label}
                    </span>
                    <span className="text-2xs/relaxed text-muted-foreground">
                      {preset.question}
                    </span>
                  </span>
                  <RiArrowRightSLine className="size-4 shrink-0 text-muted-foreground" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

/** A count in the grid: a button when it opens a list, a dash for none. */
function NumberCell({
  cell,
  withPeople,
  strong,
  onOpen,
}: {
  cell: DeskCell
  withPeople: boolean
  strong?: boolean
  onOpen?: () => void
}) {
  if (Number.isNaN(cell.value))
    return <span className="px-2 text-muted-foreground/50">·</span>
  const content = (
    <>
      <span
        className={cn(
          strong && "font-medium",
          cell.value === 0 && "font-normal text-muted-foreground/50"
        )}
      >
        {cell.value === 0 ? "–" : number.format(cell.value)}
      </span>
      {withPeople && cell.people != null && cell.value > 0 && (
        <span className="block text-3xs text-muted-foreground">
          {number.format(cell.people)}{" "}
          {cell.people === 1 ? "person" : "people"}
        </span>
      )}
    </>
  )
  return onOpen ? (
    <button
      type="button"
      onClick={onOpen}
      className="min-h-9 w-full min-w-12 rounded-md px-2 py-1 text-right transition-colors hover:bg-primary/10 hover:text-primary focus-visible:outline-2 focus-visible:outline-ring sm:min-h-7"
    >
      {content}
    </button>
  ) : (
    <span className="block px-2 py-1">{content}</span>
  )
}

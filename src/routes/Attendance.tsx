import { RiQrScanLine } from "@remixicon/react"
import * as React from "react"
import { Link } from "react-router"

import { PageHeader } from "@/components/layout/AppShell"
import { LoadError } from "@/components/LoadError"
import { buttonVariants } from "@/components/ui/button"
import { Card, CardTitle, EmptyState, Skeleton } from "@/components/ui/primitives"
import {
  type DayCount,
  useAttendanceDay,
  useAttendanceSummary,
  useUndoCount,
} from "@/features/attendance/api"
import { dayLabel, defaultEventDay, timeOf } from "@/features/attendance/format"
import { useCan } from "@/lib/access"

/**
 * The gate count, day by day: how many people were counted in on each event
 * day, by gender and mandal, and who. It is an estimate of attendance — one
 * per person per day, from the passes the volunteers scanned.
 */
export function Attendance() {
  const can = useCan()
  const summary = useAttendanceSummary()
  const [day, setDay] = React.useState<string>(defaultEventDay)
  const list = useAttendanceDay(day)
  const undo = useUndoCount()

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Attendance"
        description="People counted in at the gate, each event day. One count per person per day, however often their pass is scanned."
        actions={
          can("attendance.scan") && (
            <Link to="/attendance/scan" className={buttonVariants({ size: "sm" })}>
              <RiQrScanLine className="size-4" />
              Open the gate scanner
            </Link>
          )
        }
      />

      {summary.isError ? (
        <LoadError error={summary.error} onRetry={() => void summary.refetch()} />
      ) : !summary.data ? (
        <Skeleton className="h-40 w-full" />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {summary.data.days.map(d => (
              <DayCard
                key={d.day}
                count={d}
                registered={summary.data.registeredPeople}
                active={d.day === day}
                onSelect={() => setDay(d.day)}
              />
            ))}
          </div>

          <Card className="gap-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <CardTitle>Counted on {dayLabel(day)}</CardTitle>
              <span className="text-2xs text-muted-foreground">Newest first · refreshes every 20 seconds</span>
            </div>
            {list.isError ? (
              <LoadError title="Could not load who was counted" error={list.error} onRetry={() => void list.refetch()} />
            ) : !list.data ? (
              <Skeleton className="h-32 w-full" />
            ) : list.data.length === 0 ? (
              <EmptyState title="Nobody counted yet" description="Scans on this day will appear here." />
            ) : (
              <ul className="-mx-4 divide-y divide-border border-t border-border">
                {list.data.map(row => (
                  <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
                    <div className="flex min-w-0 flex-col">
                      <span className="text-xs/relaxed font-medium">
                        {row.name}
                        {row.code && (
                          <span className="ml-1.5 font-mono text-2xs font-normal text-muted-foreground">
                            {row.code}
                          </span>
                        )}
                      </span>
                      <span className="text-2xs text-muted-foreground">
                        {row.mandal} · {timeOf(row.scannedAt)}
                        {row.scannedByName && ` · by ${row.scannedByName}`}
                      </span>
                    </div>
                    {can("attendance.scan") && (
                      <button
                        type="button"
                        className="text-2xs text-muted-foreground underline hover:text-foreground disabled:opacity-50"
                        disabled={undo.isPending}
                        onClick={() => undo.mutate(row.id)}
                      >
                        Undo
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </>
      )}
    </div>
  )
}

function DayCard({
  count,
  registered,
  active,
  onSelect,
}: {
  count: DayCount
  registered: number
  active: boolean
  onSelect: () => void
}) {
  const share = registered > 0 ? Math.round((count.counted / registered) * 100) : 0
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={active}
      className={`flex flex-col gap-2 rounded-lg border p-4 text-left transition-colors ${
        active ? "border-foreground bg-muted/50" : "border-border hover:bg-muted/30"
      }`}
    >
      <span className="text-xs font-medium text-muted-foreground">{dayLabel(count.day)}</span>
      <span className="font-heading text-4xl font-semibold tabular-nums">{count.counted}</span>
      <span className="text-2xs text-muted-foreground tabular-nums">
        {count.male} men · {count.female} women · {share}% of {registered} registered
      </span>
      {count.byMandal.length > 0 && (
        <ul className="flex flex-col gap-0.5 text-2xs tabular-nums">
          {count.byMandal.slice(0, 4).map(m => (
            <li key={m.mandal} className="flex justify-between gap-2">
              <span className="truncate">{m.mandal}</span>
              <span>{m.counted}</span>
            </li>
          ))}
        </ul>
      )}
      <span className="text-2xs text-muted-foreground">
        {count.lastScanAt ? `Last counted ${timeOf(count.lastScanAt)}` : "Not started"}
      </span>
    </button>
  )
}

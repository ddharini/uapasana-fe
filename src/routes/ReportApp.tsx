import {
  RiArrowLeftLine,
  RiBuilding2Line,
  RiCake2Line,
  RiCalendarLine,
  RiCarLine,
  RiCloseLine,
  RiContactsBook2Line,
  RiDownload2Line,
  RiFileList3Line,
  RiFilter3Line,
  RiHome5Line,
  RiLightbulbFlashLine,
  RiLoginBoxLine,
  RiLogoutBoxRLine,
  RiMoonLine,
  RiPieChart2Line,
  RiPlaneLine,
  RiSearchLine,
  RiSunCloudyLine,
  RiSunLine,
  RiTrainLine,
  RiTruckLine,
  type RemixiconComponentType,
} from "@remixicon/react"
import { cn } from "cn"
import * as React from "react"
import { Link, useSearchParams } from "react-router"

import { PageHeader } from "@/components/layout/AppShell"
import { LoadError } from "@/components/LoadError"
import { Button, buttonVariants } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Badge,
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  Skeleton,
} from "@/components/ui/primitives"
import { NativeSelect } from "@/components/ui/select"
import { EVENT, formatEventRange } from "@/config/event"
import {
  AGE_GROUPS,
  ARRIVAL_RANGE,
  DEPARTURE_RANGE,
  EMPTY_FILTERS,
  SEGMENTS,
  ageGroupOf,
  applyState,
  byMandal,
  byWindow,
  describeState,
  readState,
  TRAVEL_GROUPS,
  toCsv,
  toRows,
  writeState,
  type AppState,
  type Row,
  type Segment,
  type TravelGroup,
  type View,
  type Window,
} from "@/features/report-app/data"
import {
  PickedMark,
  SubjectBadge,
  SubjectIcon,
} from "@/features/report-app/SubjectParts"
import { SUBJECTS, type Subject } from "@/features/report-app/subjects"
import { useRegistrations } from "@/features/registrations/api"
import {
  RegistrationQuickView,
  type QuickViewState,
} from "@/features/registrations/QuickView"
import { download } from "@/features/reports/export"

const number = new Intl.NumberFormat("en-IN")
const percent = (part: number, whole: number) =>
  whole ? `${((part / whole) * 100).toFixed(1)}%` : "0%"

/** Devotees listed at first, and how many more each "Load more" adds. */
const FIRST_CARDS = 30
const MORE_CARDS = 40

const VIEWS: {
  view: View
  label: string
  /** The phone tab bar's label: five must fit 360px in Geist Mono. */
  short: string
  title: string
  description: string
  icon: typeof RiHome5Line
}[] = [
  {
    view: "overview",
    label: "Overview",
    short: "Home",
    title: "Overview",
    description:
      "Every devotee at a glance. Tap a number, a bar or a mandal to filter everything.",
    icon: RiHome5Line,
  },
  {
    view: "yc",
    label: "Youth Convention",
    short: "Youth",
    title: "Youth Convention",
    description: "Devotees who said they will attend the Youth Convention.",
    icon: RiLightbulbFlashLine,
  },
  {
    view: "logistics",
    label: "Logistics",
    short: "Logistics",
    title: "Logistics",
    description:
      "How devotees travel, and when they arrive and leave. Tap one to see who.",
    icon: RiTruckLine,
  },
  {
    view: "mandals",
    label: "Mandals",
    short: "Mandals",
    title: "Mandals",
    description: "Every mandal's devotees, Youth Convention, beds and seva.",
    icon: RiBuilding2Line,
  },
  {
    view: "directory",
    label: "Directory",
    short: "Devotees",
    title: "Devotees",
    description:
      "Search and filter, then tap a devotee to call them or open their registration.",
    icon: RiContactsBook2Line,
  },
]

/**
 * The Report App (`/report-app`): every devotee on one phone-first screen.
 * Full screen, outside the desk's layout, but in its design system: the same
 * header, tabs (in the header from `sm` up, a tab bar along the bottom on a
 * phone), cards, buttons and type. Tap a number, a bar or a mandal to filter
 * everything; the notice under the filters says what is filtered and clears
 * it. The Reports screen (`/admin/reports`) is separate and unchanged.
 */
export function ReportApp() {
  const { data, isPending, isError, error, refetch } = useRegistrations()
  const [params, setParams] = useSearchParams()
  const state = React.useMemo(() => readState(params), [params])
  const [limit, setLimit] = React.useState(FIRST_CARDS)
  const [quickView, setQuickView] = React.useState<QuickViewState>(null)

  /** A filter change: no new history step, the list starts from the top. */
  const update = (next: Partial<AppState>) => {
    setLimit(FIRST_CARDS)
    setParams(writeState({ ...state, ...next }), { replace: true })
  }
  /** Tapping what is already picked un-picks it. */
  const toggle = <K extends keyof AppState>(key: K, value: AppState[K]) =>
    update({ [key]: state[key] === value ? "" : value } as Partial<AppState>)
  /** A view change is a step Back can undo. */
  const switchView = (view: View) => {
    setLimit(FIRST_CARDS)
    const segment: Segment =
      view === "yc"
        ? "yc"
        : view === "overview" && state.segment === "yc"
          ? "all"
          : state.segment
    setParams(writeState({ ...state, view, segment }))
    window.scrollTo({ top: 0 })
  }
  const clearAll = () => update({ ...EMPTY_FILTERS })

  const everyone = React.useMemo(() => toRows(data ?? []), [data])
  const rows = React.useMemo(
    () => applyState(everyone, state),
    [everyone, state]
  )
  const mandalOptions = React.useMemo(() => byMandal(everyone), [everyone])
  const filtered = describeState(state, everyone)

  const exportCsv = () =>
    download({
      blob: new Blob([toCsv(rows)], { type: "text/csv;charset=utf-8" }),
      name: `devotees-${new Date().toISOString().slice(0, 10)}.csv`,
    })

  const { view } = state
  const current = VIEWS.find((v) => v.view === view)!
  const showCharts = view === "overview" || view === "yc"
  const showMandals = showCharts || view === "mandals"

  return (
    <div className="flex min-h-svh flex-col [--bottom-nav-h:calc(3.5rem+env(safe-area-inset-bottom,0px))] sm:[--bottom-nav-h:0px]">
      {/* The desk's header, with the way out where its menu would be. */}
      <header className="sticky top-0 z-30 border-b border-border bg-background/90 pt-[env(safe-area-inset-top,0px)] backdrop-blur print:hidden">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-2">
            <Link
              to="/"
              aria-label="Leave the Report App"
              title="Leave the Report App"
              className={buttonVariants({ variant: "ghost", size: "icon" })}
            >
              <RiArrowLeftLine />
            </Link>
            <span
              aria-hidden
              className="flex size-7 shrink-0 items-center justify-center rounded-md bg-primary font-heading text-sm font-semibold text-primary-foreground"
            >
              ॐ
            </span>
            <div className="flex min-w-0 flex-col">
              <span className="truncate font-heading text-sm font-medium">
                Report App
              </span>
              <span className="truncate text-2xs text-muted-foreground">
                {EVENT.name} · {formatEventRange()}
              </span>
            </div>
          </div>
          <Button
            variant="outline"
            size="lg"
            onClick={exportCsv}
            disabled={isPending || rows.length === 0}
            title="Download the devotees shown, as a spreadsheet (CSV)"
          >
            <RiDownload2Line />
            <span className="hidden sm:inline">Export CSV</span>
            <span className="sm:hidden">CSV</span>
          </Button>
        </div>

        <nav
          aria-label="Report App"
          className="mx-auto hidden w-full max-w-6xl gap-0.5 px-6 sm:flex md:gap-1"
        >
          {VIEWS.map((item) => (
            <button
              key={item.view}
              type="button"
              aria-current={view === item.view ? "page" : undefined}
              onClick={() => switchView(item.view)}
              className={cn(
                "-mb-px flex shrink-0 items-center gap-1.5 border-b-2 border-transparent px-2 py-2 text-xs/relaxed text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:text-foreground md:px-2.5",
                view === item.view &&
                  "border-primary font-medium text-foreground"
              )}
            >
              <item.icon className="hidden size-3.5 md:block" />
              {item.label}
            </button>
          ))}
        </nav>
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-5 px-4 pt-5 pb-[calc(var(--bottom-nav-h)+1.5rem)] sm:gap-6 sm:px-6 sm:pt-6">
        <PageHeader title={current.title} description={current.description} />

        {/* Who: mandal, search, and the one-tap groups. */}
        <section className="flex flex-col gap-2">
          <div className="flex flex-col gap-2 sm:flex-row">
            <NativeSelect
              aria-label="Mandal"
              value={state.mandal}
              onChange={(e) => update({ mandal: e.target.value })}
              className="sm:w-64"
            >
              <option value="">All mandals ({mandalOptions.length})</option>
              {mandalOptions.map((m) => (
                <option key={m.mandal} value={m.mandal}>
                  {m.mandal} ({m.people})
                </option>
              ))}
            </NativeSelect>
            <div className="relative min-w-0 flex-1">
              <RiSearchLine className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground sm:left-2.5 sm:size-3.5" />
              <Input
                type="search"
                value={state.search}
                onChange={(e) => update({ search: e.target.value })}
                placeholder="Name, DM number, family or mobile"
                aria-label="Search devotees"
                className="pl-9 sm:pl-8"
              />
            </div>
          </div>
          <div className="-mx-4 flex [scrollbar-width:none] gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0 [&::-webkit-scrollbar]:hidden">
            {(Object.keys(SEGMENTS) as Segment[]).map((segment) => {
              const picked = state.segment === segment
              const { icon: Icon, text } = SUBJECTS[SEGMENT_SUBJECT[segment]]
              return (
                <button
                  key={segment}
                  type="button"
                  aria-pressed={picked}
                  onClick={() => update({ segment })}
                  className={cn(
                    "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-border bg-card pr-3 pl-2.5 text-xs whitespace-nowrap transition-colors hover:bg-muted/60 sm:h-7",
                    picked &&
                      "border-primary bg-primary/5 font-medium text-primary hover:bg-primary/5"
                  )}
                >
                  {picked ? (
                    <PickedMark />
                  ) : (
                    <Icon
                      aria-hidden
                      className={cn("size-4 sm:size-3.5", text)}
                    />
                  )}
                  {SEGMENTS[segment].label}
                </button>
              )
            })}
            {(["rail", "flight"] as const).map((group) => {
              const picked = state.travel === group
              const Icon = TRAVEL_ICONS[group]
              return (
                <button
                  key={group}
                  type="button"
                  aria-pressed={picked}
                  onClick={() => toggle("travel", group)}
                  className={cn(
                    "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-border bg-card pr-3 pl-2.5 text-xs whitespace-nowrap transition-colors hover:bg-muted/60 sm:h-7",
                    picked &&
                      "border-primary bg-primary/5 font-medium text-primary hover:bg-primary/5"
                  )}
                >
                  {picked ? (
                    <PickedMark />
                  ) : (
                    <Icon
                      aria-hidden
                      className={cn(
                        "size-4 sm:size-3.5",
                        SUBJECTS.transport.text
                      )}
                    />
                  )}
                  {TRAVEL_GROUPS[group].long}
                </button>
              )
            })}
          </div>
          {filtered.length > 0 && (
            // Green, the colour of a pick: amber means transport here.
            <div
              role="status"
              className="flex items-center justify-between gap-2 rounded-md border border-primary/30 bg-primary/5 px-3 py-2 text-2xs/relaxed"
            >
              <span className="flex min-w-0 items-start gap-2">
                <RiFilter3Line
                  aria-hidden
                  className="mt-0.5 size-3.5 shrink-0 text-primary"
                />
                <span className="min-w-0">
                  <span className="font-medium text-primary tabular-nums">
                    {number.format(rows.length)} shown
                  </span>{" "}
                  · {filtered.join(" · ")}
                </span>
              </span>
              <Button variant="outline" size="sm" onClick={clearAll}>
                <RiCloseLine />
                Clear
              </Button>
            </div>
          )}
        </section>

        {isError ? (
          <LoadError error={error} onRetry={() => void refetch()} />
        ) : isPending ? (
          <>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {Array.from({ length: 6 }, (_, i) => (
                <Skeleton key={i} className="h-24" />
              ))}
            </div>
            <Skeleton className="h-72" />
          </>
        ) : (
          <>
            <Stats
              rows={rows}
              everyone={everyone.length}
              segment={state.segment}
              onSegment={(segment) =>
                update({ segment: state.segment === segment ? "all" : segment })
              }
              onView={switchView}
            />

            {showCharts && (
              <div className="grid gap-5 sm:gap-6 lg:grid-cols-2">
                <TopMandals
                  rows={rows}
                  selected={state.mandal}
                  onPick={(m) => toggle("mandal", m)}
                />
                <AgeChart
                  rows={rows}
                  selected={state.age}
                  onPick={(age) => toggle("age", age)}
                />
                <Distribution
                  rows={rows}
                  state={state}
                  onToggle={(key, value) => toggle(key, value)}
                />
              </div>
            )}

            {view === "logistics" && (
              <div className="grid gap-5 sm:gap-6 lg:grid-cols-2">
                <TravelModes
                  rows={rows}
                  selected={state.travel}
                  onPick={(group) => toggle("travel", group)}
                />
                <WindowBars
                  title="Arriving"
                  icon={RiLoginBoxLine}
                  description="People arriving in each part of each day, 28 – 31 Jan."
                  empty="Nobody arriving 28 Jan morning – 31 Jan evening in this view."
                  windows={byWindow(rows, (r) => r.arrival, ARRIVAL_RANGE)}
                  selected={state.arrival}
                  onPick={(key) => toggle("arrival", key)}
                />
                <WindowBars
                  title="Leaving"
                  icon={RiLogoutBoxRLine}
                  description="People leaving in each part of each day, 31 Jan – 2 Feb."
                  empty="Nobody leaving 31 Jan morning – 2 Feb evening in this view."
                  windows={byWindow(rows, (r) => r.departure, DEPARTURE_RANGE)}
                  selected={state.departure}
                  onPick={(key) => toggle("departure", key)}
                />
              </div>
            )}

            {showMandals && (
              <MandalTable
                rows={rows}
                selected={state.mandal}
                onPick={(m) => toggle("mandal", m)}
              />
            )}

            <Directory
              rows={rows}
              limit={limit}
              onMore={() => setLimit((n) => n + MORE_CARDS)}
              onOpen={(row) =>
                setQuickView({
                  id: row.registration.id,
                  queue: [...new Set(rows.map((r) => r.registration.id))],
                })
              }
            />
          </>
        )}
      </main>

      {/* Phones: the views as the desk's tab bar, in thumb reach. */}
      <nav
        aria-label="Report App"
        className="fixed inset-x-0 bottom-0 z-40 grid auto-cols-[minmax(0,1fr)] grid-flow-col border-t border-border bg-background/95 pb-[env(safe-area-inset-bottom,0px)] backdrop-blur sm:hidden print:hidden"
      >
        {VIEWS.map((item) => (
          <button
            key={item.view}
            type="button"
            aria-current={view === item.view ? "page" : undefined}
            onClick={() => switchView(item.view)}
            className={cn(
              "flex h-14 min-w-0 flex-col items-center justify-center gap-0.5 px-0.5 text-3xs text-muted-foreground transition-colors",
              view === item.view && "font-medium text-primary"
            )}
          >
            <item.icon className="size-5" />
            <span className="max-w-full truncate">{item.short}</span>
          </button>
        ))}
      </nav>

      <RegistrationQuickView state={quickView} onChange={setQuickView} />
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Pieces                                                              */
/* ------------------------------------------------------------------ */

/** Each one-tap group's subject: its colour and icon on the pill. */
const SEGMENT_SUBJECT: Record<Segment, Subject> = {
  all: "people",
  yc: "youth",
  accom: "beds",
  seva: "seva",
  pickup: "transport",
  assist: "assist",
}

/**
 * A card in its subject's colour: the coloured top edge, the icon square
 * beside the title, and an optional count on the right.
 */
function SubjectCard({
  subject,
  icon,
  title,
  description,
  count,
  className,
  children,
}: {
  subject: Subject
  /** In place of the subject's icon: arriving and leaving are both transport. */
  icon?: RemixiconComponentType
  title: string
  description: React.ReactNode
  count?: string
  className?: string
  children: React.ReactNode
}) {
  return (
    <Card className={cn("gap-3 border-t-2", SUBJECTS[subject].edge, className)}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-2.5">
          <SubjectIcon subject={subject} icon={icon} />
          <CardHeader className="min-w-0">
            <CardTitle>{title}</CardTitle>
            <CardDescription>{description}</CardDescription>
          </CardHeader>
        </div>
        {count && <Badge variant="outline">{count}</Badge>}
      </div>
      {children}
    </Card>
  )
}

/** A colour key under a chart: "● Devotees ● Youth Convention". */
function Key({ items }: { items: { label: string; dot: string }[] }) {
  return (
    <span className="flex flex-wrap gap-x-3 gap-y-0.5">
      {items.map((item) => (
        <span key={item.label} className="inline-flex items-center gap-1.5">
          <span className={cn("size-2 rounded-full", item.dot)} />
          {item.label}
        </span>
      ))}
    </span>
  )
}

/** The stat tiles, each in its subject's colour; tapping one filters. */
function Stats({
  rows,
  everyone,
  segment,
  onSegment,
  onView,
}: {
  rows: Row[]
  everyone: number
  segment: Segment
  onSegment: (segment: Segment) => void
  onView: (view: View) => void
}) {
  const total = rows.length
  const registrations = new Set(rows.map((r) => r.registration.id)).size
  const count = (test: (r: Row) => boolean) => rows.filter(test).length
  const share = (n: number) => percent(n, total)

  const tiles: {
    label: string
    subject: Subject
    icon?: RemixiconComponentType
    value: number
    detail: React.ReactNode
    picked?: boolean
    onClick: () => void
  }[] = [
    {
      label: "Devotees",
      subject: "people",
      value: total,
      detail: `${percent(total, everyone)} of everyone`,
      onClick: () => onSegment("all"),
    },
    {
      label: "Registrations",
      subject: "people",
      icon: RiFileList3Line,
      value: registrations,
      detail: `~${registrations ? (total / registrations).toFixed(1) : 0} people each`,
      onClick: () => onView("directory"),
    },
    {
      label: "Mandals",
      subject: "mandals",
      value: new Set(rows.map((r) => r.mandal)).size,
      detail: "India and abroad",
      onClick: () => onView("mandals"),
    },
    {
      label: "Youth Convention",
      subject: "youth",
      value: count((r) => r.youth === true),
      detail: `${share(count((r) => r.youth === true))} attending`,
      picked: segment === "yc",
      onClick: () => onSegment("yc"),
    },
    {
      label: "Need a bed",
      subject: "beds",
      value: count((r) => r.accommodation),
      detail: `${share(count((r) => r.accommodation))} of these`,
      picked: segment === "accom",
      onClick: () => onSegment("accom"),
    },
    {
      label: "Early seva",
      subject: "seva",
      value: count((r) => r.seva),
      detail: `${share(count((r) => r.seva))} Swayam Sevaks`,
      picked: segment === "seva",
      onClick: () => onSegment("seva"),
    },
    {
      label: "Need pickup",
      subject: "transport",
      value: count((r) => r.pickup),
      detail: `${share(count((r) => r.pickup))} at a station`,
      picked: segment === "pickup",
      onClick: () => onSegment("pickup"),
    },
    {
      label: "Need assistance",
      subject: "assist",
      value: count((r) => r.assistance),
      detail: `${share(count((r) => r.assistance))} of these`,
      picked: segment === "assist",
      onClick: () => onSegment("assist"),
    },
  ]

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {tiles.map((tile) => (
        <button
          key={tile.label}
          type="button"
          aria-pressed={tile.picked}
          onClick={tile.onClick}
          className={cn(
            "relative flex flex-col gap-1 rounded-lg border border-t-2 border-border bg-card p-4 text-left transition-colors hover:bg-muted/40 focus-visible:outline-2 focus-visible:outline-ring",
            SUBJECTS[tile.subject].edge,
            tile.picked && "ring-2 ring-primary"
          )}
        >
          <span className="flex items-start justify-between gap-2">
            <span className="text-2xs tracking-wide text-muted-foreground uppercase">
              {tile.label}
            </span>
            {tile.picked ? (
              <PickedMark className="size-5" />
            ) : (
              <SubjectIcon subject={tile.subject} icon={tile.icon} size="sm" />
            )}
          </span>
          <span className="font-heading text-2xl font-semibold tabular-nums">
            {number.format(tile.value)}
          </span>
          <span className={cn("text-2xs/relaxed", SUBJECTS[tile.subject].text)}>
            {tile.detail}
          </span>
        </button>
      ))}
    </div>
  )
}

/** A label, its count and a bar under it, the Overview's way; tapping it filters. */
function BarRow({
  label,
  lead,
  value,
  peak,
  subject,
  picked,
  onClick,
  part,
  detail,
}: {
  label: string
  /** Before the label: an icon for the time of day. */
  lead?: React.ReactNode
  value: number
  peak: number
  subject: Subject
  picked: boolean
  onClick: () => void
  /** A part of the bar in another subject's colour: a mandal's Youth Convention share. */
  part?: { value: number; subject: Subject }
  detail?: React.ReactNode
}) {
  const look = SUBJECTS[subject]
  return (
    <li>
      <button
        type="button"
        aria-pressed={picked}
        onClick={onClick}
        className={cn(
          "-mx-2 flex w-[calc(100%+1rem)] flex-col gap-1 rounded-md px-2 py-1.5 text-left transition-colors hover:bg-muted/60",
          picked && "bg-primary/10 ring-1 ring-primary hover:bg-primary/10"
        )}
      >
        <span className="flex items-center justify-between gap-2 text-xs/relaxed">
          <span className="flex min-w-0 items-center gap-1.5">
            {picked && <PickedMark />}
            {lead}
            <span
              className={cn("truncate", picked && "font-medium text-primary")}
            >
              {label}
            </span>
          </span>
          <span className="shrink-0 tabular-nums">
            <span className="font-medium">{number.format(value)}</span>
            {detail}
          </span>
        </span>
        <span className="relative block h-2 w-full overflow-hidden rounded-full bg-muted">
          <span
            className={cn(
              "absolute inset-y-0 left-0 rounded-full transition-[width]",
              part ? look.barSoft : look.bar
            )}
            style={{ width: `${(value / peak) * 100}%` }}
          />
          {part && (
            <span
              className={cn(
                "absolute inset-y-0 left-0 rounded-full transition-[width]",
                SUBJECTS[part.subject].bar
              )}
              style={{ width: `${(part.value / peak) * 100}%` }}
            />
          )}
        </span>
      </button>
    </li>
  )
}

function TopMandals({
  rows,
  selected,
  onPick,
}: {
  rows: Row[]
  selected: string
  onPick: (mandal: string) => void
}) {
  const top = byMandal(rows).slice(0, 10)
  const peak = Math.max(1, top[0]?.people ?? 0)
  return (
    <SubjectCard
      subject="mandals"
      title="Top mandals"
      description={
        <Key
          items={[
            { label: "Devotees", dot: SUBJECTS.mandals.barSoft },
            { label: "Youth Convention", dot: SUBJECTS.youth.dot },
          ]}
        />
      }
      count={`Top ${top.length}`}
    >
      {top.length === 0 ? (
        <Nobody />
      ) : (
        <ul className="flex flex-col gap-1">
          {top.map((m) => (
            <BarRow
              key={m.mandal}
              label={m.mandal}
              subject="mandals"
              value={m.people}
              part={{ value: m.youth, subject: "youth" }}
              detail={
                <span className={SUBJECTS.youth.text}> · {m.youth} youth</span>
              }
              peak={peak}
              picked={selected === m.mandal}
              onClick={() => onPick(m.mandal)}
            />
          ))}
        </ul>
      )}
    </SubjectCard>
  )
}

function AgeChart({
  rows,
  selected,
  onPick,
}: {
  rows: Row[]
  selected: string
  onPick: (age: string) => void
}) {
  const counts = AGE_GROUPS.map(
    (g) => rows.filter((r) => ageGroupOf(r.age) === g.key).length
  )
  const peak = Math.max(1, ...counts)
  return (
    <SubjectCard
      subject="people"
      icon={RiCake2Line}
      title="Age groups"
      description="Tap a group to filter."
      count={`${number.format(rows.length)} devotees`}
    >
      <div className="grid grid-cols-6 gap-1.5">
        {AGE_GROUPS.map((group, index) => {
          const picked = selected === group.key
          return (
            <button
              key={group.key}
              type="button"
              aria-pressed={picked}
              aria-label={`${group.label} ${group.range}: ${counts[index]}`}
              onClick={() => onPick(group.key)}
              className={cn(
                "flex flex-col items-center gap-1 rounded-md px-0.5 pt-1 pb-1.5 transition-colors hover:bg-muted/60",
                picked &&
                  "bg-primary/10 ring-1 ring-primary hover:bg-primary/10"
              )}
            >
              <span
                className={cn(
                  "text-2xs font-medium tabular-nums",
                  picked && "text-primary"
                )}
              >
                {number.format(counts[index])}
              </span>
              <span className="flex h-28 w-full items-end justify-center border-b border-border">
                <span
                  className={cn(
                    "min-h-0.5 w-3/4 max-w-9 rounded-t-sm transition-[height]",
                    picked ? "bg-primary" : SUBJECTS.people.bar
                  )}
                  style={{ height: `${(counts[index] / peak) * 100}%` }}
                />
              </span>
              <span className="text-center text-3xs leading-tight text-muted-foreground">
                {group.label}
                <br />
                {group.range}
              </span>
            </button>
          )
        })}
      </div>
    </SubjectCard>
  )
}

/**
 * One ring: two slices, the legend under it filters. SVG, so the slices take
 * the subject's colour through ordinary Tailwind `stroke-*` classes.
 */
function Donut({
  title,
  center,
  slices,
}: {
  title: string
  center: number
  slices: {
    label: string
    value: number
    /** `stroke-*` for the ring, `bg-*` for the legend's dot. */
    stroke: string
    dot: string
    picked: boolean
    onClick: () => void
  }[]
}) {
  const total = slices.reduce((sum, s) => sum + s.value, 0)
  const radius = 15.915 // a circumference of 100, so a slice's dash is its percent
  let offset = 25 // start at twelve o'clock
  return (
    <div className="flex flex-col gap-3 rounded-lg border border-border p-3">
      <span className="text-xs/relaxed font-medium">{title}</span>
      <div className="flex items-center gap-4">
        <span className="relative flex size-20 shrink-0 items-center justify-center">
          <svg
            viewBox="0 0 42 42"
            aria-hidden
            className="absolute inset-0 size-full"
          >
            <circle
              cx="21"
              cy="21"
              r={radius}
              fill="none"
              strokeWidth="6"
              className="stroke-muted"
            />
            {total > 0 &&
              slices.map((s) => {
                const dash = (s.value / total) * 100
                const circle = (
                  <circle
                    key={s.label}
                    cx="21"
                    cy="21"
                    r={radius}
                    fill="none"
                    strokeWidth="6"
                    strokeDasharray={`${dash} ${100 - dash}`}
                    strokeDashoffset={offset}
                    className={cn(s.stroke, s.picked && "stroke-primary")}
                  />
                )
                offset -= dash
                return circle
              })}
          </svg>
          <span className="font-heading text-sm font-semibold tabular-nums">
            {number.format(center)}
          </span>
        </span>
        <ul className="flex min-w-0 flex-1 flex-col gap-0.5">
          {slices.map((s) => (
            <li key={s.label}>
              <button
                type="button"
                aria-pressed={s.picked}
                onClick={s.onClick}
                className={cn(
                  "flex w-full items-center justify-between gap-2 rounded-md px-1.5 py-1 text-2xs transition-colors hover:bg-muted/60",
                  s.picked &&
                    "bg-primary/10 font-medium text-primary ring-1 ring-primary hover:bg-primary/10"
                )}
              >
                <span className="flex min-w-0 items-center gap-1.5">
                  {s.picked ? (
                    <PickedMark />
                  ) : (
                    <span
                      className={cn("size-2 shrink-0 rounded-full", s.dot)}
                    />
                  )}
                  <span className="truncate">{s.label}</span>
                </span>
                <span className="shrink-0 tabular-nums">
                  {number.format(s.value)}
                  <span className="text-muted-foreground">
                    {" "}
                    · {percent(s.value, total)}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}

/** The second slice of a ring that is not a subject: a paler grey. */
const OTHER_SLICE = {
  stroke: "stroke-slate-300 dark:stroke-slate-600",
  dot: "bg-slate-300 dark:bg-slate-600",
}

function Distribution({
  rows,
  state,
  onToggle,
}: {
  rows: Row[]
  state: AppState
  onToggle: (key: "gender" | "type" | "accommodation", value: string) => void
}) {
  const count = (test: (r: Row) => boolean) => rows.filter(test).length
  const accommodation = count((r) => r.accommodation)
  const people = { stroke: SUBJECTS.people.stroke, dot: SUBJECTS.people.dot }
  return (
    <SubjectCard
      subject="people"
      icon={RiPieChart2Line}
      title="Distribution"
      description="Tap a line beside a ring to filter."
      className="lg:col-span-2"
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Donut
          title="Gender"
          center={rows.length}
          slices={[
            {
              label: "Female",
              value: count((r) => r.gender === "female"),
              ...people,
              picked: state.gender === "female",
              onClick: () => onToggle("gender", "female"),
            },
            {
              label: "Male",
              value: count((r) => r.gender === "male"),
              ...OTHER_SLICE,
              picked: state.gender === "male",
              onClick: () => onToggle("gender", "male"),
            },
          ]}
        />
        <Donut
          title="Registration"
          center={rows.length}
          slices={[
            {
              label: "Family",
              value: count((r) => r.type === "family"),
              ...people,
              picked: state.type === "family",
              onClick: () => onToggle("type", "family"),
            },
            {
              label: "Individual",
              value: count((r) => r.type === "individual"),
              ...OTHER_SLICE,
              picked: state.type === "individual",
              onClick: () => onToggle("type", "individual"),
            },
          ]}
        />
        <Donut
          title="Accommodation"
          center={accommodation}
          slices={[
            {
              label: "Needs a bed",
              value: accommodation,
              stroke: SUBJECTS.beds.stroke,
              dot: SUBJECTS.beds.dot,
              picked: state.accommodation === "yes",
              onClick: () => onToggle("accommodation", "yes"),
            },
            {
              label: "Self-arranged",
              value: rows.length - accommodation,
              ...OTHER_SLICE,
              picked: state.accommodation === "no",
              onClick: () => onToggle("accommodation", "no"),
            },
          ]}
        />
      </div>
    </SubjectCard>
  )
}

/** Rail, flight, road: all transport's amber, told apart by the icon. */
const TRAVEL_ICONS: Record<TravelGroup, RemixiconComponentType> = {
  rail: RiTrainLine,
  flight: RiPlaneLine,
  road: RiCarLine,
}

/** Every devotee card says how they come: "🚆 Rail". */
function TravelBadge({ group }: { group: TravelGroup }) {
  return (
    <SubjectBadge subject="transport" icon={TRAVEL_ICONS[group]}>
      {TRAVEL_GROUPS[group].label}
    </SubjectBadge>
  )
}

/** Rail, flight and road as three tappable counts, as the reference has them. */
function TravelModes({
  rows,
  selected,
  onPick,
}: {
  rows: Row[]
  selected: string
  onPick: (group: TravelGroup) => void
}) {
  const groups = Object.keys(TRAVEL_GROUPS) as TravelGroup[]
  return (
    <SubjectCard
      subject="transport"
      title="How they travel"
      description="The way each devotee said they come. Tap one to filter."
      className="lg:col-span-2"
    >
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        {groups.map((group) => {
          const picked = selected === group
          const Icon = TRAVEL_ICONS[group]
          const value = rows.filter((r) => r.travel === group).length
          return (
            <button
              key={group}
              type="button"
              aria-pressed={picked}
              onClick={() => onPick(group)}
              className={cn(
                "flex min-w-0 flex-col gap-1 rounded-lg border border-border p-3 text-left transition-colors hover:bg-muted/60",
                picked &&
                  "bg-primary/10 ring-1 ring-primary hover:bg-primary/10"
              )}
            >
              <span className="flex items-center gap-1.5 text-xs/relaxed">
                {picked ? (
                  <PickedMark />
                ) : (
                  <Icon
                    aria-hidden
                    className={cn("size-4 shrink-0", SUBJECTS.transport.text)}
                  />
                )}
                <span
                  className={cn(
                    "truncate",
                    picked && "font-medium text-primary"
                  )}
                >
                  {TRAVEL_GROUPS[group].label}
                </span>
              </span>
              <span className="font-heading text-xl font-semibold tabular-nums">
                {number.format(value)}
              </span>
              <span className={cn("text-2xs", SUBJECTS.transport.text)}>
                {percent(value, rows.length)} of these
              </span>
            </button>
          )
        })}
      </div>
    </SubjectCard>
  )
}

/** Morning, afternoon, evening as a picture: found before the words are read. */
function SlotIcon({ label }: { label: string }) {
  const Icon = label.endsWith("Morning")
    ? RiSunLine
    : label.endsWith("Afternoon")
      ? RiSunCloudyLine
      : label.endsWith("Evening")
        ? RiMoonLine
        : RiCalendarLine
  return (
    <Icon aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
  )
}

function WindowBars({
  title,
  icon,
  description,
  empty,
  windows,
  selected,
  onPick,
}: {
  title: string
  icon: RemixiconComponentType
  description: string
  /** Said when no window in the range has anyone. */
  empty: string
  windows: { window: Window; count: number }[]
  selected: string
  onPick: (key: string) => void
}) {
  const peak = Math.max(1, ...windows.map((w) => w.count))
  return (
    <SubjectCard
      subject="transport"
      icon={icon}
      title={title}
      description={`${description} Tap one to see who.`}
    >
      {windows.length === 0 ? (
        <p className="text-xs/relaxed text-muted-foreground">{empty}</p>
      ) : (
        <ul className="flex flex-col gap-1">
          {windows.map(({ window, count }) => (
            <BarRow
              key={window.key}
              label={window.label}
              lead={<SlotIcon label={window.label} />}
              subject="transport"
              value={count}
              peak={peak}
              picked={selected === window.key}
              onClick={() => onPick(window.key)}
            />
          ))}
        </ul>
      )}
    </SubjectCard>
  )
}

/** A count in its subject's colour, muted at zero so the gaps stand out too. */
function SubjectCount({ subject, value }: { subject: Subject; value: number }) {
  return (
    <span
      className={cn(
        "font-medium",
        value === 0 ? "text-muted-foreground/50" : SUBJECTS[subject].text
      )}
    >
      {value === 0 ? "–" : number.format(value)}
    </span>
  )
}

/** A column heading with its subject's icon. */
function SubjectHeading({
  subject,
  label,
}: {
  subject: Subject
  label: string
}) {
  const { icon: Icon, text } = SUBJECTS[subject]
  return (
    <span className="inline-flex items-center gap-1">
      <Icon aria-hidden className={cn("size-3.5", text)} />
      {label}
    </span>
  )
}

function MandalTable({
  rows,
  selected,
  onPick,
}: {
  rows: Row[]
  selected: string
  onPick: (mandal: string) => void
}) {
  const mandals = byMandal(rows)
  const total = rows.length
  const peak = Math.max(1, mandals[0]?.people ?? 0)
  return (
    <SubjectCard
      subject="mandals"
      title="By mandal"
      description="Tap a mandal to filter everything."
      count={`${mandals.length} mandals`}
    >
      {mandals.length === 0 ? (
        <Nobody />
      ) : (
        <div className="-mx-4 overflow-x-auto px-4">
          <table className="w-full min-w-[36rem] text-left text-xs/relaxed tabular-nums">
            <thead className="text-muted-foreground">
              <tr className="border-b border-border">
                <th className="py-1.5 pr-3 font-medium">Mandal</th>
                <th className="w-full py-1.5 pr-3 font-medium">Devotees</th>
                <th className="py-1.5 pr-3 text-right font-medium whitespace-nowrap">
                  Registrations
                </th>
                <th className="py-1.5 pr-3 text-right font-medium">
                  <SubjectHeading subject="youth" label="Youth" />
                </th>
                <th className="py-1.5 pr-3 text-right font-medium">
                  <SubjectHeading subject="beds" label="Beds" />
                </th>
                <th className="py-1.5 text-right font-medium">
                  <SubjectHeading subject="seva" label="Seva" />
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {mandals.map((m) => {
                const picked = selected === m.mandal
                return (
                  <tr
                    key={m.mandal}
                    tabIndex={0}
                    aria-selected={picked}
                    onClick={() => onPick(m.mandal)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault()
                        onPick(m.mandal)
                      }
                    }}
                    className={cn(
                      "cursor-pointer transition-colors outline-none hover:bg-muted/50 focus-visible:bg-muted/50",
                      picked && "bg-primary/10 hover:bg-primary/10"
                    )}
                  >
                    <td className="py-2 pr-3 whitespace-nowrap">
                      <span className="flex items-center gap-1.5">
                        {picked && <PickedMark />}
                        <span
                          className={cn(picked && "font-medium text-primary")}
                        >
                          {m.mandal}
                        </span>
                      </span>
                    </td>
                    <td className="py-2 pr-3">
                      <div className="flex items-center gap-2">
                        <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                          <div
                            className={cn(
                              "h-full rounded-full",
                              SUBJECTS.mandals.bar
                            )}
                            style={{ width: `${(m.people / peak) * 100}%` }}
                          />
                        </div>
                        <span className="w-10 shrink-0 text-right font-medium">
                          {number.format(m.people)}
                        </span>
                        <span className="w-12 shrink-0 text-right text-muted-foreground">
                          {percent(m.people, total)}
                        </span>
                      </div>
                    </td>
                    <td className="py-2 pr-3 text-right">{m.registrations}</td>
                    <td className="py-2 pr-3 text-right">
                      <SubjectCount subject="youth" value={m.youth} />
                    </td>
                    <td className="py-2 pr-3 text-right">
                      <SubjectCount subject="beds" value={m.accommodation} />
                    </td>
                    <td className="py-2 text-right">
                      <SubjectCount subject="seva" value={m.seva} />
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </SubjectCard>
  )
}

function Directory({
  rows,
  limit,
  onMore,
  onOpen,
}: {
  rows: Row[]
  limit: number
  onMore: () => void
  onOpen: (row: Row) => void
}) {
  const shown = rows.slice(0, limit)
  return (
    <SubjectCard
      subject="people"
      icon={RiContactsBook2Line}
      title="Devotees"
      description="Tap one to call them, or open their registration."
      count={`${number.format(shown.length)} of ${number.format(rows.length)}`}
    >
      {rows.length === 0 ? (
        <Nobody />
      ) : (
        <ul className="-mx-4 divide-y divide-border border-y border-border">
          {shown.map((r) => (
            <li key={r.key}>
              <button
                type="button"
                onClick={() => onOpen(r)}
                className="flex w-full flex-col gap-1.5 px-4 py-3 text-left transition-colors hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
              >
                <span className="flex items-start justify-between gap-3">
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate text-xs/relaxed font-medium">
                      {r.name}
                    </span>
                    <span className="truncate text-2xs text-muted-foreground">
                      {r.code}
                      {r.code !== r.registrationCode &&
                        ` · ${r.registrationCode}`}{" "}
                      ·{" "}
                      <span className={SUBJECTS.mandals.text}>{r.mandal}</span>
                    </span>
                  </span>
                  <span className="shrink-0 text-right text-2xs text-muted-foreground tabular-nums">
                    {r.gender === "male" ? "Male" : "Female"}, {r.age}
                    <br />
                    {r.mobile || "No mobile"}
                  </span>
                </span>
                <span className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-2xs text-muted-foreground">
                  <span>
                    {r.type === "family"
                      ? `Family${r.family ? ` · ${r.family}` : ""}`
                      : "Individual"}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <RiLoginBoxLine aria-hidden className="size-3" />
                    {r.arrival.label}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <RiLogoutBoxRLine aria-hidden className="size-3" />
                    {r.departure.label}
                  </span>
                </span>
                <span className="flex flex-wrap gap-1">
                  {r.youth && (
                    <SubjectBadge subject="youth">
                      Youth Convention
                    </SubjectBadge>
                  )}
                  {r.accommodation && (
                    <SubjectBadge subject="beds">Needs a bed</SubjectBadge>
                  )}
                  {r.seva && (
                    <SubjectBadge subject="seva">Early seva</SubjectBadge>
                  )}
                  {r.pickup && (
                    <SubjectBadge subject="transport">Pickup</SubjectBadge>
                  )}
                  {r.assistance && (
                    <SubjectBadge subject="assist">Assistance</SubjectBadge>
                  )}
                  <TravelBadge group={r.travel} />
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {limit < rows.length && (
        <Button variant="outline" size="lg" onClick={onMore}>
          Show {number.format(Math.min(MORE_CARDS, rows.length - limit))} more
        </Button>
      )}
    </SubjectCard>
  )
}

function Nobody() {
  return (
    <EmptyState
      title="Nobody matches"
      description="Remove a filter, or tap Clear above to start again."
    />
  )
}

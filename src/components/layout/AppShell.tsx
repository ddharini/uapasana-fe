import { Menu } from "@base-ui/react/menu"
import {
  RiArrowDownSLine,
  RiCalendarScheduleLine,
  RiDashboardLine,
  RiExternalLinkLine,
  RiFileList3Line,
  RiHistoryLine,
  RiHotelBedLine,
  RiKey2Line,
  RiLogoutBoxRLine,
  RiMenuLine,
  RiMessage2Line,
  RiPieChart2Line,
  RiSmartphoneLine,
  RiSendPlaneLine,
  RiSettings3Line,
  RiShieldUserLine,
  RiShirtLine,
  RiSparkling2Line,
  RiUserHeartLine,
  RiQrScanLine,
  RiVipCrownLine,
  RiWhatsappLine,
} from "@remixicon/react"
import { useQueryClient } from "@tanstack/react-query"
import { cn } from "cn"
import * as React from "react"
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router"

import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/primitives"
import { EVENT, formatEventRange } from "@/config/event"
import { type Permission, useCan, useIsSuperAdmin } from "@/lib/access"
import { isTeam, roleLabel, signOut, useSession } from "@/lib/auth-client"

type NavItem = {
  to: string
  label: string
  short: string
  icon: typeof RiDashboardLine
  /** Also active on the pages under it (a place under Accommodation). */
  nested?: boolean
  /** Shown only to people who hold it (lib/access.ts). */
  permission?: Permission
  /** Shown only to the Super Admin. */
  superAdmin?: boolean
}

const NAV: NavItem[] = [
  {
    to: "/",
    label: "Overview",
    short: "Home",
    icon: RiDashboardLine,
    permission: "registrations.view",
  },
  {
    to: "/registrations",
    label: "Registrations",
    short: "Devotees",
    icon: RiFileList3Line,
    permission: "registrations.view",
    // Also lit on a registration and on the new-registration form, which is
    // reached from this screen's "New registration" button.
    nested: true,
  },
  {
    to: "/accommodation",
    label: "Accommodation",
    short: "Stay",
    icon: RiHotelBedLine,
    nested: true,
    permission: "accommodation.view",
  },
]

/**
 * Desk screens past the three everyday ones: tabs from `sm` up, behind "More"
 * on a phone.
 */
const EXTRA_NAV: NavItem[] = [
  {
    to: "/attendance",
    label: "Attendance",
    short: "Count",
    icon: RiQrScanLine,
    permission: "attendance.view",
  },
  {
    to: "/vip",
    label: "VIP guests",
    short: "VIP",
    icon: RiVipCrownLine,
    permission: "vip.manage",
  },
  {
    to: "/guests",
    label: "Guests",
    short: "Guests",
    icon: RiUserHeartLine,
    permission: "guests.manage",
  },
  {
    to: "/vastra",
    label: "Outfits",
    short: "Outfits",
    icon: RiShirtLine,
    permission: "vastra.view",
  },
]

type NavMenu = {
  label: string
  icon: typeof RiDashboardLine
  /** Runs of items, with a divider between runs. */
  sections: NavItem[][]
}

/**
 * Everything past the everyday tabs, in two menus. Thirteen tabs in a row no
 * longer fit a laptop's width, and the ones grouped here are visited by a few
 * people, now and then, so a click to reach them costs little. On a phone
 * they are the headed sections of the "More" sheet.
 */
const MENUS: NavMenu[] = [
  {
    label: "Messages",
    icon: RiMessage2Line,
    sections: [
      [
        {
          to: "/admin/messages",
          label: "Send messages",
          short: "Send",
          icon: RiSendPlaneLine,
          // Also lit while writing a new message and on a past send.
          nested: true,
          permission: "messages.send",
        },
        {
          to: "/admin/whatsapp",
          label: "WhatsApp",
          short: "WhatsApp",
          icon: RiWhatsappLine,
          permission: "whatsapp.view",
        },
      ],
    ],
  },
  {
    label: "Admin",
    icon: RiSettings3Line,
    sections: [
      [
        {
          to: "/admin/assistant",
          label: "Assistant",
          short: "Assistant",
          icon: RiSparkling2Line,
          permission: "assistant.use",
        },
        {
          to: "/admin/reports",
          label: "Reports",
          short: "Reports",
          icon: RiPieChart2Line,
          permission: "reports.view",
        },
        {
          // Opens full screen, away from these tabs (routes/ReportApp.tsx).
          to: "/report-app",
          label: "Report App",
          short: "Report App",
          icon: RiSmartphoneLine,
          permission: "reports.view",
        },
        {
          to: "/admin/schedule",
          label: "Schedule",
          short: "Schedule",
          icon: RiCalendarScheduleLine,
          permission: "schedule.edit",
        },
        {
          to: "/admin/logs",
          label: "Logs",
          short: "Logs",
          icon: RiHistoryLine,
          permission: "logs.view",
        },
      ],
      [
        {
          to: "/admin",
          label: "Team",
          short: "Team",
          icon: RiShieldUserLine,
          permission: "team.view",
        },
        {
          to: "/admin/permissions",
          label: "Permissions",
          short: "Permissions",
          icon: RiKey2Line,
          superAdmin: true,
        },
      ],
    ],
  },
]

function SignOutButton() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [signingOut, setSigningOut] = React.useState(false)

  /**
   * The cache is cleared *after* the redirect, and it is not optional: React
   * Query keys data by id alone, with nothing about who it belongs to, so a
   * second sign-in on the same tab would otherwise paint the previous account's
   * data for as long as the refetch takes.
   */
  const handleSignOut = async () => {
    setSigningOut(true)
    const result = await signOut()
    if (result.error) {
      setSigningOut(false)
      return
    }
    navigate("/login", { replace: true })
    queryClient.clear()
  }

  return (
    <Button
      variant="ghost"
      size="icon-sm"
      aria-label="Sign out"
      disabled={signingOut}
      onClick={handleSignOut}
    >
      <RiLogoutBoxRLine />
    </Button>
  )
}

/** Who is signed in, from `md` up. Phones are short on header room. */
function SignedInAs() {
  const { data: session } = useSession()
  if (!session) return null
  return (
    <span className="hidden max-w-48 items-center gap-1.5 text-2xs text-muted-foreground md:flex">
      <span className="truncate">{session.user.name}</span>
      {isTeam(session.user.role) && (
        <Badge variant="outline">
          {roleLabel(session.user.role, session.user.mandal)}
        </Badge>
      )}
    </span>
  )
}

/** Whether `item` is the page at `pathname`, as NavLink would light it. */
const isAt = (item: NavItem, pathname: string) =>
  pathname === item.to || (!!item.nested && pathname.startsWith(`${item.to}/`))

const deskTabClass = (active: boolean) =>
  cn(
    "-mb-px flex shrink-0 items-center gap-1.5 border-b-2 border-transparent px-2 py-2 text-xs/relaxed text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:text-foreground md:px-2.5",
    active && "border-primary font-medium text-foreground"
  )

/**
 * One of the desktop bar's menus. Its trigger is lit like a tab while one of
 * its pages is open, and that page is marked inside it. A menu left with a
 * single page for this person is drawn as that page's own tab instead: a
 * dropdown holding one link is a click for nothing.
 */
function DeskMenu({ menu }: { menu: NavMenu }) {
  const { pathname } = useLocation()
  const items = menu.sections.flat()
  const active = items.some((item) => isAt(item, pathname))
  const Icon = menu.icon

  return (
    <Menu.Root modal={false}>
      <Menu.Trigger className={cn(deskTabClass(active), "cursor-pointer")}>
        <Icon className="hidden size-3.5 md:block" />
        {menu.label}
        <RiArrowDownSLine className="size-3.5 transition-transform [[data-popup-open]>&]:rotate-180" />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner sideOffset={4} align="start" className="z-50">
          <Menu.Popup className="min-w-48 origin-[var(--transform-origin)] rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-lg transition-[scale,opacity] duration-150 outline-none data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0">
            {menu.sections.map((section, i) => (
              <React.Fragment key={section[0].to}>
                {i > 0 && <Menu.Separator className="my-1 h-px bg-border" />}
                {section.map((item) => {
                  const here = isAt(item, pathname)
                  const ItemIcon = item.icon
                  return (
                    <Menu.LinkItem
                      key={item.to}
                      closeOnClick
                      aria-current={here ? "page" : undefined}
                      render={<Link to={item.to} />}
                      className={cn(
                        "flex h-8 cursor-pointer items-center gap-2 rounded-md px-2.5 text-xs text-foreground outline-none data-highlighted:bg-muted",
                        here &&
                          "bg-primary/10 font-medium text-primary data-highlighted:bg-primary/15"
                      )}
                    >
                      <ItemIcon className="size-3.5" />
                      {item.label}
                    </Menu.LinkItem>
                  )
                })}
              </React.Fragment>
            ))}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  )
}

/** A plain desktop tab. */
function DeskTab({ item }: { item: NavItem }) {
  const Icon = item.icon
  return (
    <NavLink
      to={item.to}
      end={!item.nested}
      className={({ isActive }) => deskTabClass(isActive)}
    >
      <Icon className="hidden size-3.5 md:block" />
      {item.label}
    </NavLink>
  )
}

const tabClass = (active: boolean) =>
  cn(
    "flex h-14 min-w-0 flex-col items-center justify-center gap-0.5 px-0.5 text-3xs text-muted-foreground transition-colors",
    active && "font-medium text-primary"
  )

/** A run of the "More" sheet, headed when it is one of the menus. */
type MoreSection = { heading?: string; items: NavItem[] }

/**
 * The phone tab bar. Five slots at most: at 375px and in this monospace font,
 * a sixth label no longer fits. The four everyday screens are always tabs;
 * anything beyond (Outfits, the admin screens) goes behind "More", a sheet
 * that opens above the bar.
 */
function PhoneNav({ main, more }: { main: NavItem[]; more: MoreSection[] }) {
  const { pathname } = useLocation()
  // Open only on the page it was opened on, so following a link in it, or
  // any other navigation, closes it without an effect.
  const [openOn, setOpenOn] = React.useState<string | null>(null)
  const open = openOn === pathname
  const setOpen = (next: boolean) => setOpenOn(next ? pathname : null)
  const inMore = more.some(({ items }) =>
    items.some(({ to }) => pathname === to || pathname.startsWith(`${to}/`))
  )

  // Escape closes it too.
  React.useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) =>
      event.key === "Escape" && setOpenOn(null)
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [open])

  return (
    <>
      {open && (
        <div className="fixed inset-0 z-30 sm:hidden print:hidden">
          <div
            aria-hidden
            onClick={() => setOpen(false)}
            className="absolute inset-0 bg-background/60 backdrop-blur-[2px]"
          />
          <div
            id="more-menu"
            className="absolute inset-x-0 bottom-(--bottom-nav-h) rounded-t-xl border-t border-border bg-background p-2 shadow-lg"
          >
            <ul className="flex max-h-[70svh] flex-col overflow-y-auto">
              {more.flatMap(({ heading, items }) => [
                ...(heading
                  ? [
                      <li
                        key={heading}
                        className="mt-1 border-t border-border px-3 pt-2 pb-1 text-3xs tracking-wide text-muted-foreground uppercase"
                      >
                        {heading}
                      </li>,
                    ]
                  : []),
                ...items.map(({ to, label, icon: Icon, nested }) => (
                  <li key={to}>
                    <NavLink
                      to={to}
                      end={!nested}
                      className={({ isActive }) =>
                        cn(
                          "flex h-12 items-center gap-3 rounded-md px-3 text-xs text-foreground hover:bg-muted",
                          isActive && "bg-primary/10 font-medium text-primary"
                        )
                      }
                    >
                      <Icon className="size-5" />
                      {label}
                    </NavLink>
                  </li>
                )),
              ])}
              <li className="mt-1 border-t border-border pt-1">
                <a
                  href="/schedule"
                  target="_blank"
                  rel="noreferrer"
                  className="flex h-12 items-center gap-3 rounded-md px-3 text-xs text-muted-foreground hover:bg-muted"
                >
                  <RiExternalLinkLine className="size-5" />
                  Public schedule
                </a>
              </li>
            </ul>
          </div>
        </div>
      )}

      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-40 grid auto-cols-[minmax(0,1fr)] grid-flow-col border-t border-border bg-background/95 pb-[env(safe-area-inset-bottom,0px)] backdrop-blur sm:hidden print:hidden"
      >
        {main.map(({ to, short, icon: Icon, nested }) => (
          <NavLink
            key={to}
            to={to}
            end={!nested}
            className={({ isActive }) => tabClass(isActive && !open)}
          >
            <Icon className="size-5 shrink-0" />
            <span className="max-w-full truncate">{short}</span>
          </NavLink>
        ))}
        {more.length > 0 && (
          <button
            type="button"
            aria-expanded={open}
            aria-controls="more-menu"
            onClick={() => setOpen(!open)}
            className={tabClass(open || inMore)}
          >
            <RiMenuLine className="size-5 shrink-0" />
            <span className="max-w-full truncate">More</span>
          </button>
        )}
      </nav>
    </>
  )
}

/**
 * The staff side: event name on top, navigation, and the current screen below.
 *
 * On a phone the navigation is a tab bar along the bottom, within thumb reach;
 * from `sm` up it moves into the header as tabs. `--bottom-nav-h` carries the
 * tab bar's height so anything pinned to the bottom (the form's Continue bar)
 * can sit just above it.
 */
export function AppShell() {
  const can = useCan()
  const superAdmin = useIsSuperAdmin()
  const shown = (item: NavItem) =>
    item.superAdmin ? superAdmin : !item.permission || can(item.permission)
  const main = NAV.filter(shown)
  const extra = EXTRA_NAV.filter(shown)
  // Each menu as this person may see it: sections they hold nothing in, and
  // menus left empty, drop out.
  const menus = MENUS.map((menu) => ({
    ...menu,
    sections: menu.sections
      .map((section) => section.filter(shown))
      .filter((section) => section.length > 0),
  })).filter((menu) => menu.sections.length > 0)
  const more: MoreSection[] = [
    ...(extra.length > 0 ? [{ items: extra }] : []),
    ...menus.map((menu) => ({
      heading: menu.label,
      items: menu.sections.flat(),
    })),
  ]

  // The header's height as --app-header-h, for anything that sticks just
  // below it (BackLink). Measured, since it is taller from `sm` up where the
  // tabs move into it, and taller again under a notch.
  const shellRef = React.useRef<HTMLDivElement>(null)
  const headerRef = React.useRef<HTMLElement>(null)
  React.useEffect(() => {
    const header = headerRef.current
    if (!header) return
    const observer = new ResizeObserver(() =>
      shellRef.current?.style.setProperty(
        "--app-header-h",
        `${header.getBoundingClientRect().height}px`
      )
    )
    observer.observe(header)
    return () => observer.disconnect()
  }, [])

  return (
    <div
      ref={shellRef}
      className="flex min-h-svh flex-col [--bottom-nav-h:calc(3.5rem+env(safe-area-inset-bottom,0px))] [--bottom-safe:0px] sm:[--bottom-nav-h:0px]"
    >
      <header
        ref={headerRef}
        className="sticky top-0 z-30 border-b border-border bg-background/90 pt-[env(safe-area-inset-top,0px)] backdrop-blur print:hidden"
      >
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <span
              aria-hidden
              className="flex size-7 shrink-0 items-center justify-center rounded-md bg-primary font-heading text-sm font-semibold text-primary-foreground"
            >
              ॐ
            </span>
            <div className="flex min-w-0 flex-col">
              <span className="truncate font-heading text-sm font-medium">
                {EVENT.name}
              </span>
              <span className="truncate text-2xs text-muted-foreground">
                {formatEventRange()} · {EVENT.venue}
              </span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1 sm:gap-2">
            <SignedInAs />
            <a
              href="/register"
              target="_blank"
              rel="noreferrer"
              aria-label="Open the public registration form"
              className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-2xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground sm:h-auto sm:py-1"
            >
              <span className="hidden sm:inline">Public form</span>
              <RiExternalLinkLine className="size-4 sm:size-3" />
            </a>
            <SignOutButton />
          </div>
        </div>

        <nav className="mx-auto hidden w-full max-w-6xl gap-0.5 px-6 sm:flex md:gap-1">
          {[...main, ...extra].map((item) => (
            <DeskTab key={item.to} item={item} />
          ))}
          {menus.map((menu) => {
            const items = menu.sections.flat()
            return items.length === 1 ? (
              <DeskTab key={items[0].to} item={items[0]} />
            ) : (
              <DeskMenu key={menu.label} menu={menu} />
            )
          })}
        </nav>
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-5 px-4 pt-5 pb-[calc(var(--bottom-nav-h)+1.5rem)] sm:gap-6 sm:px-6 sm:pt-6">
        {/* Screens load on first visit (App.tsx); the header and tabs stay up meanwhile. */}
        <React.Suspense fallback={null}>
          <Outlet />
        </React.Suspense>
      </main>

      <PhoneNav main={main} more={more} />
    </div>
  )
}

/** Title row shared by every staff screen. */
export function PageHeader({
  title,
  description,
  actions,
}: {
  title: React.ReactNode
  description?: React.ReactNode
  actions?: React.ReactNode
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="flex min-w-0 flex-col gap-1">
        <h1 className="font-heading text-lg font-medium text-balance">
          {title}
        </h1>
        {description && (
          <p className="text-xs/relaxed text-muted-foreground">{description}</p>
        )}
      </div>
      {/* Phones: the buttons share the full width, rows of equal-width
          buttons rather than a ragged wrap. */}
      {actions && (
        <div className="flex w-full flex-wrap items-center gap-2 *:grow sm:w-auto sm:*:grow-0">
          {actions}
        </div>
      )}
    </div>
  )
}

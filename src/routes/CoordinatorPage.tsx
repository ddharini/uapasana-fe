import {
  RiCheckboxCircleFill,
  RiLoader4Line,
  RiLogoutBoxRLine,
  RiMapPinLine,
  RiSearchLine,
  RiShieldCheckLine,
  RiWhatsappLine,
} from "@remixicon/react"
import { cn } from "cn"
import * as React from "react"
import { useParams } from "react-router"

import { PublicHeader } from "@/components/layout/PublicHeader"
import { LoadError } from "@/components/LoadError"
import { Button } from "@/components/ui/button"
import { Field, Input } from "@/components/ui/input"
import {
  Badge,
  Card,
  EmptyState,
  Progress,
  Skeleton,
} from "@/components/ui/primitives"
import { Contact } from "@/features/accommodation/components"
import {
  ID_DOC_TYPES,
  forgetSession,
  loadSession,
  signOut,
  useCoordinatorData,
  useLinkInfo,
  useSendCode,
  useSignIn,
  type CoordinatorData,
  type CoordinatorFamily,
  type CoordinatorPerson,
} from "@/features/coordinator/api"
import { IdDialog } from "@/features/coordinator/IdDialog"
import { DevCodeNote } from "@/features/registrations/components"
import { formatStay } from "@/features/registrations/format"
import { GENDERS } from "@/features/registrations/types"
import type { ApiError } from "@/lib/api"

/**
 * `/coordinator/:key`: a mandal coordinator's own page — the link the seva
 * team sends them from the Accommodation screen.
 *
 * They sign in with a code on WhatsApp, then see their rooms and every
 * devotee of their mandal who asked for a bed, and add each adult's ID for
 * the hotel. Who sleeps in which room is settled in person, not here.
 */
export function CoordinatorPage() {
  const { key = "" } = useParams()
  const [token, setToken] = React.useState(() => loadSession(key))

  const signedOut = () => {
    forgetSession(key)
    setToken(undefined)
  }

  return (
    <div className="flex min-h-svh flex-col">
      <PublicHeader eyebrow="Mandal accommodation">
        <p className="max-w-prose text-xs/relaxed text-muted-foreground">
          For mandal coordinators: the rooms given to your mandal, and an ID for
          each adult staying in them. Hotels must see one for every adult guest.
        </p>
      </PublicHeader>
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-4 px-4 pt-5 pb-10 sm:px-6 sm:py-6">
        {token ? (
          <Workspace
            token={token}
            onSignedOut={signedOut}
            onSignOut={() => {
              void signOut(token)
              signedOut()
            }}
          />
        ) : (
          <SignIn linkKey={key} onSignedIn={setToken} />
        )}
      </main>
    </div>
  )
}

function SignIn({
  linkKey,
  onSignedIn,
}: {
  linkKey: string
  onSignedIn: (token: string) => void
}) {
  const info = useLinkInfo(linkKey)
  const send = useSendCode(linkKey)
  const signIn = useSignIn(linkKey, onSignedIn)
  const [code, setCode] = React.useState("")
  const [sent, setSent] = React.useState(false)
  const [devCode, setDevCode] = React.useState<string>()
  const [wait, setWait] = React.useState(0)

  React.useEffect(() => {
    if (wait <= 0) return
    const timer = setTimeout(() => setWait((w) => w - 1), 1000)
    return () => clearTimeout(timer)
  }, [wait])

  if (info.isPending) return <Skeleton className="h-40" />
  if (info.isError) {
    return (
      <EmptyState
        title="This link is not active"
        description={info.error.message}
      />
    )
  }

  const requestCode = () =>
    send.mutate(undefined, {
      onSuccess: (result) => {
        setSent(true)
        setCode("")
        setDevCode(result.devCode)
        setWait(result.resendAfterSeconds)
      },
      onError: (error) => {
        const retry = (error as ApiError).details?.retryAfterSeconds
        if (typeof retry === "number") setWait(retry)
      },
    })

  const verify = (value: string) => {
    if (value.length === 6 && !signIn.isPending) signIn.mutate(value)
  }

  return (
    <Card className="gap-4">
      <div className="flex flex-col gap-1">
        <h2 className="font-heading text-base font-medium">
          {info.data.firstName ? `Hello, ${info.data.firstName}` : "Hello"}
        </h2>
        <p className="text-xs/relaxed text-muted-foreground">
          To open your page, we send a 6-digit code on WhatsApp to your number{" "}
          <span className="font-medium whitespace-nowrap text-foreground tabular-nums">
            {info.data.mobile}
          </span>
          .
        </p>
      </div>

      {sent && (
        <form
          noValidate
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault()
            verify(code)
          }}
        >
          <Field label="Code from WhatsApp" error={signIn.error?.message}>
            <Input
              id="coordinator-code"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              autoFocus
              value={code}
              placeholder="123456"
              aria-invalid={!!signIn.error}
              onChange={(e) => {
                const value = e.target.value.replace(/\D/g, "").slice(0, 6)
                setCode(value)
                if (value.length === 6) verify(value)
              }}
              className="text-center tracking-[0.4em] tabular-nums"
            />
          </Field>
          {devCode && <DevCodeNote code={devCode} />}
          <Button
            type="submit"
            size="lg"
            disabled={code.length !== 6 || signIn.isPending}
          >
            {signIn.isPending && <RiLoader4Line className="animate-spin" />}
            Open my page
          </Button>
        </form>
      )}

      {send.isError && (
        <p className="text-2xs/relaxed text-destructive">
          {send.error.message}
        </p>
      )}
      <Button
        type="button"
        size="lg"
        variant={sent ? "outline" : "default"}
        disabled={send.isPending || wait > 0}
        onClick={requestCode}
      >
        {send.isPending ? (
          <RiLoader4Line className="animate-spin" />
        ) : (
          <RiWhatsappLine />
        )}
        {sent
          ? wait > 0
            ? `Send again in ${wait}s`
            : "Send the code again"
          : "Send me the code"}
      </Button>
    </Card>
  )
}

const DOC_SHORT: Record<keyof typeof ID_DOC_TYPES, string> = {
  aadhaar: "Aadhaar",
  pan: "PAN",
  driving_licence: "Licence",
  voter_id: "Voter ID",
  passport: "Passport",
  other: "ID",
}

type Filter = "needed" | "all"

function Workspace({
  token,
  onSignedOut,
  onSignOut,
}: {
  token: string
  onSignedOut: () => void
  onSignOut: () => void
}) {
  const data = useCoordinatorData(token)
  const [filter, setFilter] = React.useState<Filter>("needed")
  const [query, setQuery] = React.useState("")
  const [open, setOpen] = React.useState<{
    registrationId: string
    memberId: string
  }>()

  const signedOut =
    data.isError && (data.error as ApiError).code === "COORDINATOR_SIGNED_OUT"
  React.useEffect(() => {
    if (signedOut) onSignedOut()
  }, [signedOut, onSignedOut])

  if (data.isError) {
    return (
      <LoadError
        title="Could not load your page"
        error={data.error}
        onRetry={() => void data.refetch()}
      />
    )
  }
  if (!data.data) {
    return (
      <>
        <Skeleton className="h-32" />
        <Skeleton className="h-64" />
      </>
    )
  }

  const d = data.data
  const adults = d.families.flatMap((f) => f.people.filter((p) => p.needsId))
  const done = adults.filter((p) => p.id).length
  const q = query.trim().toLowerCase()
  const shown = d.families
    .filter((f) =>
      filter === "needed" ? f.people.some((p) => p.needsId && !p.id) : true
    )
    .filter(
      (f) =>
        !q ||
        f.code.toLowerCase().includes(q) ||
        f.familyName?.toLowerCase().includes(q) ||
        f.contactMobile?.includes(q) ||
        f.people.some(
          (p) =>
            p.fullName.toLowerCase().includes(q) ||
            p.code?.toLowerCase().includes(q) ||
            p.mobile?.includes(q)
        )
    )
  const openFamily = open
    ? d.families.find((f) => f.registrationId === open.registrationId)
    : undefined
  const openPerson = openFamily?.people.find(
    (p) => p.memberId === open?.memberId
  )

  return (
    <>
      <Rooms data={d} />

      <Card className="gap-2">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <span className="text-xs/relaxed font-medium">
            ID added for {done} of {adults.length}{" "}
            {adults.length === 1 ? "adult" : "adults"}
          </span>
          {adults.length > 0 && done === adults.length && (
            <Badge variant="success">All done</Badge>
          )}
        </div>
        <Progress value={done} max={Math.max(1, adults.length)} />
        <p className="text-2xs/relaxed text-muted-foreground">
          Everyone from {d.mandals.join(", ")} who asked for a bed. Someone
          missing has not registered, or did not ask for a bed — ask them to
          register, or to change their registration.
        </p>
      </Card>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="flex rounded-md border border-border p-0.5">
          {(
            [
              ["needed", `ID needed (${adults.length - done})`],
              ["all", `Everyone (${d.families.length})`],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setFilter(value)}
              aria-pressed={filter === value}
              className={cn(
                "flex-1 rounded px-3 py-2 text-xs/relaxed whitespace-nowrap sm:py-1",
                filter === value
                  ? "bg-primary/10 font-medium text-primary"
                  : "text-muted-foreground"
              )}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="relative flex-1">
          <RiSearchLine className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            id="coordinator-search"
            type="search"
            placeholder="Name, mobile or code"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="pl-8"
          />
        </div>
      </div>

      {shown.length === 0 ? (
        <EmptyState
          title={
            q
              ? "Nobody matches"
              : filter === "needed"
                ? "Every adult has an ID"
                : "Nobody has asked for a bed yet"
          }
          description={
            q
              ? "Try part of the name, or the mobile number."
              : filter === "needed"
                ? "Switch to Everyone to see or change them."
                : "People from your mandal who register and ask for a bed show up here."
          }
        />
      ) : (
        <ul className="flex flex-col gap-3">
          {shown.map((family) => (
            <FamilyCard
              key={family.registrationId}
              family={family}
              showMandal={d.mandals.length > 1}
              onOpen={(person) =>
                setOpen({
                  registrationId: family.registrationId,
                  memberId: person.memberId,
                })
              }
            />
          ))}
        </ul>
      )}

      <div className="mt-2 flex flex-col gap-3 rounded-lg bg-muted px-4 py-3 text-2xs/relaxed text-muted-foreground">
        <p className="flex gap-2">
          <RiShieldCheckLine className="size-4 shrink-0 text-primary" />
          <span>
            ID photos are seen only by your mandal's coordinators and the event
            admins, and are deleted on{" "}
            {new Intl.DateTimeFormat("en-IN", {
              day: "numeric",
              month: "short",
              year: "numeric",
            }).format(new Date(d.deleteAfter))}
            , after the event. Please delete them from your phone and WhatsApp
            once they are added here.
          </span>
        </p>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onSignOut}
          className="self-start"
        >
          <RiLogoutBoxRLine />
          Sign out on this phone
        </Button>
      </div>

      {open && openFamily && openPerson && (
        <IdDialog
          // A fresh dialog per person and per saved ID.
          key={`${open.registrationId}:${open.memberId}:${openPerson.id?.uploadedAt ?? ""}`}
          token={token}
          registrationId={open.registrationId}
          person={openPerson}
          onClose={() => setOpen(undefined)}
        />
      )}
    </>
  )
}

/** The places and rooms given to them, with the way there. */
function Rooms({ data }: { data: CoordinatorData }) {
  return (
    <Card className="gap-3">
      <span className="text-xs/relaxed font-medium">
        {data.name ? `${data.name} · ` : ""}your rooms
      </span>
      <ul className="flex flex-col gap-3">
        {data.stays.map((stay) => {
          const beds = stay.rooms.reduce((sum, r) => sum + r.beds, 0)
          return (
            <li key={stay.id} className="flex flex-col gap-1 text-xs/relaxed">
              <span className="flex flex-wrap items-center gap-1.5">
                <span className="font-medium">
                  {stay.place?.name ?? "A place no longer listed"}
                </span>
                {data.mandals.length > 1 && (
                  <Badge variant="outline">{stay.mandal}</Badge>
                )}
              </span>
              <span className="text-2xs/relaxed text-muted-foreground tabular-nums">
                {stay.rooms.length === 1 ? "Room" : "Rooms"}{" "}
                {stay.rooms.map((r) => r.label).join(", ")} · {beds}{" "}
                {beds === 1 ? "bed" : "beds"}
              </span>
              {stay.place && (
                <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-2xs/relaxed">
                  {stay.place.mapUrl ? (
                    <a
                      href={stay.place.mapUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-primary hover:underline"
                    >
                      <RiMapPinLine className="size-3.5" />
                      {stay.place.area ?? stay.place.address}
                    </a>
                  ) : (
                    <span className="text-muted-foreground">
                      {stay.place.address}
                    </span>
                  )}
                  {(stay.place.contactName || stay.place.contactMobile) && (
                    <Contact
                      name={stay.place.contactName}
                      mobile={stay.place.contactMobile}
                    />
                  )}
                </span>
              )}
            </li>
          )
        })}
      </ul>
    </Card>
  )
}

function FamilyCard({
  family,
  showMandal,
  onOpen,
}: {
  family: CoordinatorFamily
  showMandal: boolean
  onOpen: (person: CoordinatorPerson) => void
}) {
  return (
    <li className="flex flex-col rounded-lg border border-border bg-card">
      <div className="flex flex-col gap-1 border-b border-border px-4 py-3">
        <span className="flex flex-wrap items-center gap-1.5 text-xs/relaxed font-medium">
          {family.familyName ?? family.contactName}
          <span className="font-mono text-2xs font-normal text-muted-foreground">
            {family.code}
          </span>
          {showMandal && <Badge variant="outline">{family.mandal}</Badge>}
        </span>
        {family.contactMobile && (
          <Contact
            name={family.contactName}
            mobile={family.contactMobile}
            className="text-2xs/relaxed"
          />
        )}
      </div>
      <ul className="divide-y divide-border">
        {family.people.map((person) => (
          <li key={person.memberId}>
            <button
              type="button"
              onClick={() => onOpen(person)}
              disabled={!person.needsId && !person.id}
              className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left enabled:hover:bg-muted/40 sm:py-2.5"
            >
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className="truncate text-xs/relaxed font-medium">
                  {person.fullName}
                </span>
                <span className="text-2xs/relaxed text-muted-foreground tabular-nums">
                  {GENDERS[person.gender]} · {person.age} yrs ·{" "}
                  {formatStay(person.arrival)} → {formatStay(person.departure)}
                </span>
              </span>
              <span className="shrink-0">
                {person.id ? (
                  <span className="inline-flex items-center gap-1 text-2xs font-medium text-primary">
                    <RiCheckboxCircleFill className="size-4" />
                    {DOC_SHORT[person.id.docType]}
                  </span>
                ) : person.needsId ? (
                  <Badge variant="warning">Add ID</Badge>
                ) : (
                  <span className="text-2xs text-muted-foreground">
                    Under 18
                  </span>
                )}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </li>
  )
}

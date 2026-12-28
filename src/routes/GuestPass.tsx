import {
  RiCheckboxCircleFill,
  RiCloseCircleFill,
  RiErrorWarningFill,
  RiPhoneLine,
} from "@remixicon/react"
import { useParams } from "react-router"

import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/primitives"
import { EVENT } from "@/config/event"
import { useGuestPass, useMarkArrived } from "@/features/guests/api"
import { GUEST_KINDS, type GuestKind } from "@/features/guests/kinds"
import { useCan } from "@/lib/access"
import { formatMobile } from "@/lib/phone"

const timeOf = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  })

/** What a VIP pass's QR opens (`/guest-pass/:token`). */
export const VipPass = () => <GuestPass kind="guest" />
/** What a guest pass's QR opens (`/guest-pass/:token`). */
export const GuestPassPage = () => <GuestPass kind="guest" />

/**
 * Public: what a pass's QR code opens. A swayam sevak at the gate points
 * their phone's camera at the pass and gets one of two screens, readable at
 * arm's length in sunlight:
 *
 * - the list's colour (red "VIP", blue "GUEST"): a real pass — the name to
 *   ask for, and what was arranged;
 * - grey: not a valid pass (forged, mistyped, removed, or the other list's —
 *   each list's page asks only its own endpoint).
 *
 * No login: volunteers are not app users, and a login screen at a busy gate
 * would not get used. A signed-in team member who may check people in also
 * gets "Mark arrived", which is how a forwarded copy of a pass shows up — the
 * second scan says they already arrived, and when.
 */
function GuestPass({ kind }: { kind: GuestKind }) {
  const config = GUEST_KINDS[kind]
  const { token = "" } = useParams()
  const pass = useGuestPass(kind, token)
  const can = useCan()
  const mark = useMarkArrived(kind)

  if (pass.isPending) {
    return (
      <Screen tone="neutral">
        <Skeleton className="h-40 w-full max-w-sm" />
      </Screen>
    )
  }

  if (pass.isError) {
    return (
      <Screen tone="neutral">
        <RiErrorWarningFill className="size-16" />
        <h1 className="font-heading text-2xl font-semibold">
          Could not check this pass
        </h1>
        <p className="max-w-sm text-sm/relaxed">
          No internet, or the server did not answer. Try scanning again.
        </p>
        <Button size="lg" variant="outline" onClick={() => void pass.refetch()}>
          Try again
        </Button>
      </Screen>
    )
  }

  const guest = pass.data
  if (!guest) {
    return (
      <Screen tone="neutral">
        <RiCloseCircleFill className="size-20" />
        <h1 className="font-heading text-3xl font-semibold">
          Not a valid pass
        </h1>
        <p className="max-w-sm text-sm/relaxed">
          This is not a valid {config.word} pass for {EVENT.name}. Ask their
          name and check with the registration desk.
        </p>
      </Screen>
    )
  }

  const arranged =
    guest.escortName || guest.escortMobile || guest.seating || guest.notes
  const mayMark = can("registrations.status")

  return (
    <Screen tone={config.screen}>
      <RiCheckboxCircleFill className="size-16" />
      <p className="font-heading text-6xl font-extrabold tracking-wider">
        {config.word}
      </p>
      <div className="flex flex-col gap-1">
        <h1 className="font-heading text-3xl font-semibold text-balance">
          {guest.name}
        </h1>
        <p className="font-mono text-xl font-semibold tabular-nums">
          {guest.code}
        </p>
      </div>
      <p className="max-w-sm text-sm/relaxed opacity-90">
        Ask their name — it should match.
      </p>

      {guest.arrivedAt && (
        <p
          className={`rounded-md bg-white px-3 py-1.5 text-sm font-semibold ${config.ink}`}
        >
          Already marked arrived · {timeOf(guest.arrivedAt)}
        </p>
      )}

      {arranged && (
        <dl className="flex w-full max-w-sm flex-col gap-3 rounded-lg bg-white p-4 text-left text-sm/relaxed text-neutral-900">
          {(guest.escortName || guest.escortMobile) && (
            <div>
              <dt className="text-xs text-neutral-500">Escort</dt>
              <dd className="flex flex-wrap items-center gap-x-3 font-medium">
                {guest.escortName}
                {guest.escortMobile && (
                  <a
                    href={`tel:${guest.escortMobile}`}
                    className={`inline-flex items-center gap-1 tabular-nums underline ${config.ink}`}
                  >
                    <RiPhoneLine className="size-4" />
                    {formatMobile(guest.escortMobile)}
                  </a>
                )}
              </dd>
            </div>
          )}
          {guest.seating && (
            <div>
              <dt className="text-xs text-neutral-500">Seating</dt>
              <dd className="font-medium break-words">{guest.seating}</dd>
            </div>
          )}
          {guest.notes && (
            <div>
              <dt className="text-xs text-neutral-500">Notes</dt>
              <dd className="break-words whitespace-pre-line">{guest.notes}</dd>
            </div>
          )}
        </dl>
      )}

      {mayMark && !guest.arrivedAt && (
        <Button
          size="lg"
          className={`bg-white hover:bg-white/90 ${config.ink}`}
          disabled={mark.isPending}
          onClick={() => mark.mutate({ id: guest.id, arrived: true })}
        >
          {mark.isPending ? "Saving…" : "Mark arrived"}
        </Button>
      )}
      {mayMark && guest.arrivedAt && (
        <button
          type="button"
          className="text-xs underline opacity-90"
          disabled={mark.isPending}
          onClick={() => mark.mutate({ id: guest.id, arrived: false })}
        >
          Marked by mistake? Undo
        </button>
      )}
      {mark.isError && (
        <p className="text-sm font-semibold">{mark.error.message}</p>
      )}

      <p className="mt-auto pt-6 text-xs opacity-75">{EVENT.name}</p>
    </Screen>
  )
}

const NEUTRAL =
  "bg-neutral-200 text-neutral-800 dark:bg-neutral-800 dark:text-neutral-100"

/** `tone`: "neutral", or the list's own screen classes (GUEST_KINDS). */
function Screen({
  tone,
  children,
}: {
  tone: "neutral" | string
  children: React.ReactNode
}) {
  return (
    <main
      className={`flex min-h-svh flex-col items-center gap-4 px-6 py-10 text-center ${tone === "neutral" ? NEUTRAL : tone}`}
    >
      {children}
    </main>
  )
}

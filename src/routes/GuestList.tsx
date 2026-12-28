import {
  RiAddLine,
  RiDeleteBinLine,
  RiEditLine,
  RiQrCodeLine,
} from "@remixicon/react"
import * as React from "react"

import { PageHeader } from "@/components/layout/AppShell"
import { LoadError } from "@/components/LoadError"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
} from "@/components/ui/dialog"
import { Badge, EmptyState, Skeleton } from "@/components/ui/primitives"
import { type Guest, useGuests, useRemoveGuest } from "@/features/guests/api"
import { GuestFormDialog } from "@/features/guests/GuestFormDialog"
import { GuestPassDialog } from "@/features/guests/GuestPassDialog"
import { GUEST_KINDS, type GuestKind } from "@/features/guests/kinds"
import { formatMobile } from "@/lib/phone"

const arrivedAt = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  })

/** VIP guests: VIP-001…, red passes (`/guest`). */
export const VipGuests = () => <GuestList kind="guest" />
/** Guests: GUEST-001…, blue passes (`/guests`). */
export const Guests = () => <GuestList kind="guest" />

/**
 * A hand-added guest list (features/guests/kinds.ts): a name and a phone
 * number each, numbered from the list's own series, with a pass in the list's
 * colour. Not registrations — the owner asks them nothing about dates, travel
 * or rooms — so they are in none of the desk's counts or reports. One screen
 * for every list; `key` remounts it when moving between them, so a dialog
 * open on one list never carries over to the other.
 */
function GuestList({ kind }: { kind: GuestKind }) {
  return <GuestListScreen key={kind} kind={kind} />
}

function GuestListScreen({ kind }: { kind: GuestKind }) {
  const config = GUEST_KINDS[kind]
  const { data, isPending, isError, error, refetch } = useGuests(kind)
  const [dialog, setDialog] = React.useState<
    | { kind: "add" }
    | { kind: "edit" | "pass" | "remove"; guest: Guest }
    | undefined
  >()
  const close = () => setDialog(undefined)

  const guests = data ?? []
  const arrived = guests.filter((v) => v.arrivedAt).length

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={config.title}
        description={
          isPending
            ? "Loading…"
            : `${guests.length} ${guests.length === 1 ? "guest" : "guests"} · ${arrived} arrived`
        }
        actions={
          <Button size="lg" onClick={() => setDialog({ kind: "add" })}>
            <RiAddLine />
            Add {config.one}
          </Button>
        }
      />

      {isError ? (
        <LoadError
          title={`Could not load ${config.title.toLowerCase()}`}
          error={error}
          onRetry={() => void refetch()}
        />
      ) : isPending ? (
        <Skeleton className="h-64" />
      ) : guests.length === 0 ? (
        <EmptyState
          title={`No ${config.title.toLowerCase()} yet`}
          description={`Add a ${config.one} with their name and phone number. They get a ${config.word} number and a pass that volunteers can scan at the gate.`}
        />
      ) : (
        <ul className="-mx-4 divide-y divide-border border-y border-border sm:mx-0 sm:rounded-lg sm:border">
          {guests.map((v) => {
            const arranged = [
              v.escortName && `Escort ${v.escortName}`,
              v.seating,
            ].filter(Boolean)
            return (
              <li
                key={v.id}
                className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:py-2.5"
              >
                <div className="flex min-w-0 flex-col gap-0.5">
                  <div className="flex flex-wrap items-center gap-1.5 text-xs/relaxed font-medium">
                    <Badge variant={config.badge}>{v.code}</Badge>
                    <span className="truncate">{v.name}</span>
                    {v.arrivedAt && (
                      <Badge variant="success">
                        Arrived {arrivedAt(v.arrivedAt)}
                      </Badge>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-x-1.5 text-2xs/relaxed text-muted-foreground tabular-nums">
                    <a
                      href={`tel:${v.mobile}`}
                      className="text-foreground hover:underline"
                    >
                      {formatMobile(v.mobile)}
                    </a>
                    {arranged.length > 0 && (
                      <span className="truncate">· {arranged.join(" · ")}</span>
                    )}
                  </div>
                </div>
                <div className="flex shrink-0 gap-1.5">
                  <Button
                    size="sm"
                    className="flex-1 sm:flex-none"
                    onClick={() => setDialog({ kind: "pass", guest: v })}
                  >
                    <RiQrCodeLine />
                    Pass
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="flex-1 sm:flex-none"
                    onClick={() => setDialog({ kind: "edit", guest: v })}
                  >
                    <RiEditLine />
                    Edit
                  </Button>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label={`Remove ${v.name}`}
                    onClick={() => setDialog({ kind: "remove", guest: v })}
                  >
                    <RiDeleteBinLine />
                  </Button>
                </div>
              </li>
            )
          })}
        </ul>
      )}

      {dialog?.kind === "add" && (
        <GuestFormDialog
          kind={kind}
          onClose={close}
          // Straight to the new guest's pass: printing it is the next step.
          onSaved={(guest) =>
            setTimeout(() => setDialog({ kind: "pass", guest }))
          }
        />
      )}
      {dialog?.kind === "edit" && (
        <GuestFormDialog kind={kind} guest={dialog.guest} onClose={close} />
      )}
      {dialog?.kind === "pass" && (
        <GuestPassDialog kind={kind} guest={dialog.guest} onClose={close} />
      )}
      {dialog?.kind === "remove" && (
        <RemoveDialog kind={kind} guest={dialog.guest} onClose={close} />
      )}
    </div>
  )
}

function RemoveDialog({
  kind,
  guest,
  onClose,
}: {
  kind: GuestKind
  guest: Guest
  onClose: () => void
}) {
  const remove = useRemoveGuest(kind)
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader title={`Remove ${guest.name}?`} />
        <DialogBody>
          <p className="text-xs/relaxed">
            Their pass ({guest.code}) will read{" "}
            <b>&ldquo;Not a valid pass&rdquo;</b> when scanned. The number is
            not given to anyone else.
          </p>
          {remove.isError && (
            <p className="text-xs/relaxed text-destructive">
              {remove.error.message}
            </p>
          )}
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" size="lg" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            size="lg"
            disabled={remove.isPending}
            onClick={() => remove.mutate(guest.id, { onSuccess: onClose })}
          >
            {remove.isPending ? "Removing…" : "Remove"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

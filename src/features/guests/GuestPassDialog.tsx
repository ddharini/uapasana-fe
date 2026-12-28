import {
  RiDownloadLine,
  RiErrorWarningLine,
  RiPrinterLine,
} from "@remixicon/react"
import * as React from "react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
} from "@/components/ui/dialog"
import { Skeleton } from "@/components/ui/primitives"

import { type Guest, guestPassUrl, useGuestPassToken } from "./api"
import { GUEST_KINDS, type GuestKind } from "./kinds"
import { downloadImage, drawPass, printPasses } from "./pass-card"

/**
 * One guest's pass: shown, saved as a PNG (for WhatsApp) or printed. What is
 * shown is the exact image saved and printed.
 */
export function GuestPassDialog({
  kind,
  guest,
  onClose,
}: {
  kind: GuestKind
  guest: Guest
  onClose: () => void
}) {
  const config = GUEST_KINDS[kind]
  const pass = useGuestPassToken(kind, guest.id)
  const [card, setCard] = React.useState<{ key: string; image: string }>()
  const [failed, setFailed] = React.useState(false)
  const key = JSON.stringify([pass.data?.token, guest.name, guest.code])

  React.useEffect(() => {
    const token = pass.data?.token
    if (!token) return
    let cancelled = false
    drawPass({
      name: guest.name,
      code: guest.code,
      url: guestPassUrl(kind, token),
      word: config.word,
      colour: config.colour,
    })
      .then((image) => !cancelled && setCard({ key, image }))
      .catch(() => !cancelled && setFailed(true))
    return () => {
      cancelled = true
    }
  }, [
    key,
    kind,
    config.word,
    config.colour,
    pass.data?.token,
    guest.name,
    guest.code,
  ])

  const image = card?.key === key ? card.image : undefined

  // A phone cannot open a localhost address: the pass would scan and then
  // fail at the gate, which looks like a forged pass rather than the wrong computer.
  const host = window.location.hostname
  const local =
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "::1" ||
    host.endsWith(".local")

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader
          title={`${config.word} pass · ${guest.name}`}
          description="Scanning it with any phone camera opens a page that says whether the pass is real."
        />
        <DialogBody>
          {local && (
            <div className="flex gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-2xs/relaxed text-amber-800 dark:text-amber-300">
              <RiErrorWarningLine className="mt-0.5 size-4 shrink-0" />
              <span>
                This pass points at <b>{host}</b>, this computer, so a phone
                cannot open it. Make passes from the live website instead.
              </span>
            </div>
          )}
          {pass.isError || failed ? (
            <p className="text-xs/relaxed text-destructive">
              {pass.error?.message ??
                "The pass could not be drawn. Reload the page and try again."}
            </p>
          ) : image ? (
            <img
              src={image}
              alt={`${config.word} pass for ${guest.name}, ${guest.code}`}
              className="mx-auto w-full max-w-64 rounded-md border border-border"
            />
          ) : (
            <Skeleton className="mx-auto aspect-[2/3] w-full max-w-64" />
          )}
        </DialogBody>
        <DialogFooter>
          <Button
            variant="outline"
            size="lg"
            disabled={!image}
            onClick={() =>
              image && printPasses([image], `${config.word} pass ${guest.code}`)
            }
          >
            <RiPrinterLine />
            Print
          </Button>
          <Button
            size="lg"
            disabled={!image}
            onClick={() =>
              image && downloadImage(image, `${config.word} pass ${guest.code}`)
            }
          >
            <RiDownloadLine />
            Save image
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

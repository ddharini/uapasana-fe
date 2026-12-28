import * as React from "react"

import { Button } from "@/components/ui/button"
import { QrCodeDialog } from "@/components/QrCodeDialog"
import { Skeleton } from "@/components/ui/primitives"
import { EVENT } from "@/config/event"
import { ApiError } from "@/lib/api"

import { useEntryPassToken } from "./api"

/**
 * A person's entry pass: the QR card for the desk to print or save. The code
 * opens `/entry-pass/<token>`, which reads the person's details each time it
 * is scanned, so the card never shows stale details — only the code is fixed.
 * Printed text is for people; the QR carries only the signed reference.
 */
export function EntryPassDialog({
  open,
  onOpenChange,
  registrationId,
  memberId,
  name,
  code,
  mandal,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  registrationId: string
  memberId: string
  name: string
  code: string | null
  mandal: string
}) {
  const pass = useEntryPassToken(registrationId, memberId, open)

  if (!open) return null
  if (pass.isPending) return <Skeleton className="h-40 w-full" />
  if (pass.isError || !pass.data) {
    const message =
      pass.error instanceof ApiError && pass.error.code === "PASS_UNAVAILABLE"
        ? "Passes cannot be made on this server yet (its secret is not set)."
        : "The pass could not be made. Try again."
    return (
      <p role="alert" className="text-sm text-destructive">
        {message}
      </p>
    )
  }

  const origin = window.location.origin
  return (
    <QrCodeDialog
      open={open}
      onOpenChange={onOpenChange}
      title={`${EVENT.name} · Entry pass`}
      url={`${origin}/entry-pass/${pass.data.token}`}
      caption={[name, code ?? "", mandal].filter(Boolean)}
      fileName={`entry-pass-${code ?? memberId}`}
    />
  )
}

/** The "Entry pass" button on a person's line, and the card it opens. */
export function EntryPassButton(props: {
  registrationId: string
  memberId: string
  name: string
  code: string | null
  mandal: string
}) {
  const [open, setOpen] = React.useState(false)
  return (
    <>
      <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)}>
        Entry pass
      </Button>
      <EntryPassDialog open={open} onOpenChange={setOpen} {...props} />
    </>
  )
}

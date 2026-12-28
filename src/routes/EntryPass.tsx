import type { ReactNode } from "react"
import { RiCheckboxCircleFill, RiCloseCircleFill, RiErrorWarningFill } from "@remixicon/react"
import { useParams } from "react-router"

import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/primitives"
import { EVENT } from "@/config/event"
import { useEntryPass } from "@/features/attendance/api"

/**
 * Public: what a person's entry-pass QR opens on a phone's own camera. It
 * shows who the pass is for, read afresh from the server on every open. A
 * volunteer at the gate counts the person in with the scanner; this page does
 * not count anyone, so an attendee opening it changes nothing.
 */
export function EntryPass() {
  const { token = "" } = useParams()
  const pass = useEntryPass(token)

  if (pass.isPending) {
    return (
      <Screen>
        <Skeleton className="h-40 w-full max-w-sm" />
      </Screen>
    )
  }

  if (pass.isError) {
    return (
      <Screen>
        <RiErrorWarningFill className="size-16 text-muted-foreground" />
        <h1 className="font-heading text-2xl font-semibold">Could not check this pass</h1>
        <p className="max-w-sm text-sm/relaxed text-muted-foreground">
          No internet, or the server did not answer.
        </p>
        <Button size="lg" variant="outline" onClick={() => void pass.refetch()}>
          Try again
        </Button>
      </Screen>
    )
  }

  if (!pass.data) {
    return (
      <Screen>
        <RiCloseCircleFill className="size-20 text-muted-foreground" />
        <h1 className="font-heading text-3xl font-semibold">Not a valid pass</h1>
        <p className="max-w-sm text-sm/relaxed text-muted-foreground">
          This is not a valid entry pass for {EVENT.name}. Check with the registration desk.
        </p>
      </Screen>
    )
  }

  const person = pass.data
  return (
    <Screen>
      <RiCheckboxCircleFill className="size-16 text-emerald-600" />
      <h1 className="font-heading text-3xl font-semibold text-balance">{person.name}</h1>
      {person.code && <p className="font-mono text-xl font-semibold tabular-nums">{person.code}</p>}
      <p className="text-sm text-muted-foreground">{person.mandal}</p>
      <p className="max-w-sm text-sm/relaxed">Show this to the volunteer at the gate.</p>
    </Screen>
  )
}

function Screen({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-background p-6 text-center">
      {children}
    </main>
  )
}

import { RiCheckLine, type RemixiconComponentType } from "@remixicon/react"
import { cn } from "cn"
import type * as React from "react"

import { SUBJECTS, type Subject } from "./subjects"

/* The subject palette's pieces (`subjects.ts`): its icon square, badge, and the mark on a pick. */

/** A subject's icon in its tinted square: the anchor of a tile or a card. */
export function SubjectIcon({
  subject,
  icon,
  size = "md",
  className,
}: {
  subject: Subject
  /** Another icon in the subject's colour: "Registrations" is people too. */
  icon?: RemixiconComponentType
  size?: "sm" | "md"
  className?: string
}) {
  const { chip } = SUBJECTS[subject]
  const Icon = icon ?? SUBJECTS[subject].icon
  return (
    <span
      aria-hidden
      className={cn(
        "flex shrink-0 items-center justify-center rounded-md",
        size === "md" ? "size-8 sm:size-7" : "size-6 sm:size-5",
        chip,
        className
      )}
    >
      <Icon
        className={size === "md" ? "size-4 sm:size-3.5" : "size-3.5 sm:size-3"}
      />
    </span>
  )
}

/** A soft badge with the subject's icon: "🛏 Accommodation". */
export function SubjectBadge({
  subject,
  icon,
  children,
}: {
  subject: Subject
  /** Another icon in the subject's colour: a train or a plane is transport too. */
  icon?: RemixiconComponentType
  children: React.ReactNode
}) {
  const { badge } = SUBJECTS[subject]
  const Icon = icon ?? SUBJECTS[subject].icon
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-sm px-1.5 py-0.5 text-3xs font-medium whitespace-nowrap",
        badge
      )}
    >
      <Icon aria-hidden className="size-3" />
      {children}
    </span>
  )
}

/** The mark on whatever is picked: green, the one colour no subject uses. */
export function PickedMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "flex size-4 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground",
        className
      )}
    >
      <RiCheckLine className="size-3" />
    </span>
  )
}

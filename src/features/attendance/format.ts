import { EVENT } from "@/config/event"

/** "Fri 29 Jan": an event day, read as a calendar day at the venue (no time zone shift). */
export const dayLabel = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  })

/** "10:14 am", in India time. */
export const timeOf = (iso: string) =>
  new Date(iso).toLocaleTimeString("en-IN", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  })

/** Today's event day in India, or the first event day when today is not one. */
export function defaultEventDay(now: Date = new Date()): string {
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now)
  return (EVENT.days as readonly string[]).includes(today) ? today : EVENT.days[0]
}

/** The event day today in India, or null when today is not one (counting is closed then). */
export function todayEventDay(now: Date = new Date()): string | null {
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now)
  return (EVENT.days as readonly string[]).includes(today) ? today : null
}

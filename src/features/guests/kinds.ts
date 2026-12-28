import type { Permission } from "@/lib/access"

/**
 * The hand-added guest lists (upasana-be `lib/guests.ts`): VIP guests and
 * Guests. One set of screens serves both; everything that differs between
 * them is here. A third list is a third entry (and one on the server).
 *
 * Each list's colour is on its pass, its badge and its scan screen, so the
 * card in someone's hand, the row on the desk and the phone at the gate read
 * as one thing — and a guest's blue pass can never be mistaken for a VIP's red.
 * The Tailwind classes are written out whole so the build keeps them.
 */
export type GuestKind = "vip" | "guest"

export type GuestKindConfig = {
  kind: GuestKind
  /** The API's base path. */
  api: string
  /** The desk screen. */
  path: string
  /** The public scan page the QR opens: `<origin><passPath>/<token>`. */
  passPath: string
  permission: Permission
  /** "VIP guests" — the screen's title. */
  title: string
  /** "VIP guest" — one of them. */
  one: string
  /** "VIP" — across the top of the pass and the scan screen. */
  word: string
  /** The pass's colour, for the canvas. */
  colour: string
  badge: "vip" | "guest"
  /** The scan screen for a real pass. */
  screen: string
  /** Text in the list's colour on white (the "already arrived" chip, links). */
  ink: string
}

export const GUEST_KINDS: Record<GuestKind, GuestKindConfig> = {
  vip: {
    kind: "vip",
    api: "/vip",
    path: "/vip",
    passPath: "/vip-pass",
    permission: "vip.manage",
    title: "VIP guests",
    one: "VIP guest",
    word: "VIP",
    colour: "#dc2626",
    badge: "vip",
    screen: "bg-red-600 text-white",
    ink: "text-red-700",
  },
  guest: {
    kind: "guest",
    api: "/guests",
    path: "/guests",
    passPath: "/guest-pass",
    permission: "guests.manage",
    title: "Guests",
    one: "guest",
    word: "GUEST",
    colour: "#2563eb",
    badge: "guest",
    screen: "bg-blue-600 text-white",
    ink: "text-blue-700",
  },
}

import {
  RiGroupLine,
  RiHandHeartLine,
  RiHotelBedLine,
  RiLightbulbFlashLine,
  RiMapPin2Line,
  RiTruckLine,
  RiWheelchairLine,
  type RemixiconComponentType,
} from "@remixicon/react"

/**
 * One colour and one icon per subject, the same everywhere in the Report
 * App: the tile, the card's heading, the bar, the badge and the filter pill
 * for "needs a bed" are all sky with a bed. Colour is seen before anything is
 * read, so a volunteer finds the beds by looking for sky, not by reading
 * every label. The icon always comes with the colour, so the screen still
 * reads for someone who cannot tell the hues apart, and a label always comes
 * with the icon.
 *
 * Green (`primary`) is not a subject: it only ever means "you picked this",
 * so a selection can never be mistaken for a subject.
 *
 * Calm tints, the owner's choice (2026-12-11): white cards with a coloured
 * top edge, tinted icon squares and soft badges — not filled blocks. Every
 * class is written out in full so Tailwind finds it; never build one from
 * pieces.
 */
export type Subject =
  "people" | "youth" | "beds" | "seva" | "transport" | "assist" | "mandals"

type Look = {
  icon: RemixiconComponentType
  /** The coloured top edge of a tile or card. */
  edge: string
  /** The icon in its tinted square. */
  chip: string
  /** Text and numbers in the subject's colour. */
  text: string
  /** A bar's fill, and the paler fill behind a part of it. */
  bar: string
  barSoft: string
  /** A legend dot, and an SVG ring's stroke. */
  dot: string
  stroke: string
  /** A badge: soft fill, the subject's text. */
  badge: string
}

export const SUBJECTS: Record<Subject, Look> = {
  // Everyone: the neutral of the set, so the five that mean a need stand out.
  people: {
    icon: RiGroupLine,
    edge: "border-t-slate-400 dark:border-t-slate-500",
    chip: "bg-slate-500/10 text-slate-600 dark:text-slate-300",
    text: "text-slate-700 dark:text-slate-300",
    bar: "bg-slate-500 dark:bg-slate-400",
    barSoft: "bg-slate-500/25",
    dot: "bg-slate-500",
    stroke: "stroke-slate-500 dark:stroke-slate-400",
    badge: "bg-slate-500/10 text-slate-700 dark:text-slate-300",
  },
  youth: {
    icon: RiLightbulbFlashLine,
    edge: "border-t-violet-500",
    chip: "bg-violet-500/10 text-violet-600 dark:text-violet-300",
    text: "text-violet-700 dark:text-violet-300",
    bar: "bg-violet-500",
    barSoft: "bg-violet-500/25",
    dot: "bg-violet-500",
    stroke: "stroke-violet-500",
    badge: "bg-violet-500/10 text-violet-700 dark:text-violet-300",
  },
  beds: {
    icon: RiHotelBedLine,
    edge: "border-t-sky-500",
    chip: "bg-sky-500/10 text-sky-600 dark:text-sky-300",
    text: "text-sky-700 dark:text-sky-300",
    bar: "bg-sky-500",
    barSoft: "bg-sky-500/25",
    dot: "bg-sky-500",
    stroke: "stroke-sky-500",
    badge: "bg-sky-500/10 text-sky-700 dark:text-sky-300",
  },
  seva: {
    icon: RiHandHeartLine,
    edge: "border-t-emerald-500",
    chip: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-300",
    text: "text-emerald-700 dark:text-emerald-300",
    bar: "bg-emerald-500",
    barSoft: "bg-emerald-500/25",
    dot: "bg-emerald-500",
    stroke: "stroke-emerald-500",
    badge: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  },
  transport: {
    icon: RiTruckLine,
    edge: "border-t-amber-500",
    chip: "bg-amber-500/10 text-amber-600 dark:text-amber-300",
    text: "text-amber-700 dark:text-amber-300",
    bar: "bg-amber-500",
    barSoft: "bg-amber-500/25",
    dot: "bg-amber-500",
    stroke: "stroke-amber-500",
    badge: "bg-amber-500/10 text-amber-800 dark:text-amber-300",
  },
  assist: {
    icon: RiWheelchairLine,
    edge: "border-t-rose-500",
    chip: "bg-rose-500/10 text-rose-600 dark:text-rose-300",
    text: "text-rose-700 dark:text-rose-300",
    bar: "bg-rose-500",
    barSoft: "bg-rose-500/25",
    dot: "bg-rose-500",
    stroke: "stroke-rose-500",
    badge: "bg-rose-500/10 text-rose-700 dark:text-rose-300",
  },
  mandals: {
    icon: RiMapPin2Line,
    edge: "border-t-indigo-500",
    chip: "bg-indigo-500/10 text-indigo-600 dark:text-indigo-300",
    text: "text-indigo-700 dark:text-indigo-300",
    bar: "bg-indigo-500",
    barSoft: "bg-indigo-500/25",
    dot: "bg-indigo-500",
    stroke: "stroke-indigo-500",
    badge: "bg-indigo-500/10 text-indigo-700 dark:text-indigo-300",
  },
}

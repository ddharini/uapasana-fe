import { RiArrowLeftLine, RiCameraOffLine, RiCheckboxCircleFill, RiErrorWarningFill, RiUserUnfollowLine } from "@remixicon/react"
import * as React from "react"
import { Link } from "react-router"

import { Button } from "@/components/ui/button"
import { EVENT } from "@/config/event"
import {
  type CheckInResult,
  useAttendanceSummary,
  useCheckIn,
  useUndoCount,
} from "@/features/attendance/api"
import { dayLabel, defaultEventDay, timeOf } from "@/features/attendance/format"
import { ApiError } from "@/lib/api"

/** A pass's token, as the QR carries it: a bare token, or the entry-pass address. */
const PASS_TOKEN = /^[0-9a-f]{24}-[A-Za-z0-9]{1,16}-[0-9a-f]{32}$/
function tokenFrom(scanned: string): string | null {
  const text = scanned.trim()
  const fromUrl = /\/entry-pass\/([^/?#\s]+)/.exec(text)?.[1]
  const token = fromUrl ?? text
  return PASS_TOKEN.test(token) ? token : null
}

type Shown =
  | { kind: "result"; result: CheckInResult }
  | { kind: "error"; message: string }
  | { kind: "invalid"; text: string }

/**
 * The gate scanner, for a volunteer's phone. The camera reads the QR on each
 * pass; a counted pass shows the person's name and mandal in green, a second
 * scan that day shows when they were first counted in amber, and anything
 * else is red. The day is chosen at the top and is always on screen, so a
 * scan cannot land on the wrong day. A person whose code will not scan can be
 * counted by typing their number.
 *
 * Needs HTTPS (or localhost) for the camera; the server, not this screen,
 * decides every count.
 */
export function AttendanceScan() {
  const summary = useAttendanceSummary()
  const [day, setDay] = React.useState<string>(defaultEventDay)
  const [shown, setShown] = React.useState<Shown | null>(null)
  const [typed, setTyped] = React.useState("")
  const [cameraError, setCameraError] = React.useState<string | null>(null)
  const checkIn = useCheckIn()
  const undo = useUndoCount()
  const busy = React.useRef(false)
  const last = React.useRef<{ text: string; at: number }>({ text: "", at: 0 })
  const videoRef = React.useRef<HTMLVideoElement>(null)
  const canvasRef = React.useRef<HTMLCanvasElement>(null)

  const counted = summary.data?.days.find(d => d.day === day)?.counted ?? null

  const submit = React.useCallback(
    async (input: { token?: string; code?: string }, text: string) => {
      if (busy.current) return
      busy.current = true
      try {
        const result = await checkIn.mutateAsync({ ...input, day })
        setShown({ kind: "result", result })
      } catch (error) {
        const message =
          error instanceof ApiError ? error.message : "No internet. Scan the pass again."
        if (error instanceof ApiError && error.status === 404 && input.token) {
          setShown({ kind: "invalid", text })
        } else {
          setShown({ kind: "error", message })
        }
      } finally {
        busy.current = false
      }
    },
    [checkIn, day]
  )

  // The latest submit, for the camera loop, which is started once.
  const submitRef = React.useRef(submit)
  React.useEffect(() => {
    submitRef.current = submit
  }, [submit])

  React.useEffect(() => {
    let stream: MediaStream | null = null
    let frame = 0
    let stopped = false

    async function start() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError("This browser cannot use the camera. Type the person's number below.")
        return
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
          audio: false,
        })
      } catch {
        setCameraError("The camera is not allowed here. Allow it in the browser, or type the number below.")
        return
      }
      const video = videoRef.current
      if (!video || stopped) return
      video.srcObject = stream
      await video.play().catch(() => undefined)

      const { default: jsQR } = await import("jsqr")
      const canvas = canvasRef.current
      const context = canvas?.getContext("2d", { willReadFrequently: true })
      if (!canvas || !context) return

      const scan = () => {
        if (stopped) return
        if (video.readyState === video.HAVE_ENOUGH_DATA && video.videoWidth > 0) {
          // A phone's full frame is more than the reader needs; 640 wide is plenty.
          const width = Math.min(video.videoWidth, 640)
          const height = Math.round((video.videoHeight / video.videoWidth) * width)
          canvas.width = width
          canvas.height = height
          context.drawImage(video, 0, 0, width, height)
          const image = context.getImageData(0, 0, width, height)
          const code = jsQR(image.data, width, height, { inversionAttempts: "dontInvert" })
          const now = Date.now()
          if (code && !busy.current && (code.data !== last.current.text || now - last.current.at > 4000)) {
            last.current = { text: code.data, at: now }
            const token = tokenFrom(code.data)
            if (token) void submitRef.current({ token }, code.data)
            else setShown({ kind: "invalid", text: code.data })
          }
        }
        frame = requestAnimationFrame(scan)
      }
      frame = requestAnimationFrame(scan)
    }

    void start()
    return () => {
      stopped = true
      cancelAnimationFrame(frame)
      stream?.getTracks().forEach(track => track.stop())
    }
  }, [])

  const typedSubmit = (event: React.FormEvent) => {
    event.preventDefault()
    const code = typed.trim().toUpperCase()
    if (!code) return
    setTyped("")
    void submit({ code }, code)
  }

  return (
    <main className="flex min-h-dvh flex-col bg-neutral-950 text-white">
      <header className="flex items-center justify-between gap-2 border-b border-white/10 px-4 py-3">
        <Link to="/attendance" className="inline-flex items-center gap-1 text-sm text-white/80">
          <RiArrowLeftLine className="size-4" />
          Count
        </Link>
        <span className="text-sm font-medium">{EVENT.name}</span>
      </header>

      <div className="flex gap-2 overflow-x-auto px-4 pt-3" role="radiogroup" aria-label="Day">
        {EVENT.days.map(d => (
          <button
            key={d}
            type="button"
            role="radio"
            aria-checked={d === day}
            onClick={() => {
              setDay(d)
              setShown(null)
            }}
            className={`shrink-0 rounded-full px-4 py-2 text-sm font-semibold ${
              d === day ? "bg-white text-neutral-950" : "bg-white/10 text-white"
            }`}
          >
            {dayLabel(d)}
          </button>
        ))}
      </div>
      <p className="px-4 pt-2 text-sm text-white/70 tabular-nums">
        Counted on this day: <span className="font-semibold text-white">{counted ?? "…"}</span>
      </p>

      <div className="relative mx-4 mt-3 aspect-square overflow-hidden rounded-xl bg-black">
        <video ref={videoRef} playsInline muted className="size-full object-cover" />
        <canvas ref={canvasRef} className="hidden" />
        <div className="pointer-events-none absolute inset-8 rounded-lg border-2 border-white/60" />
        {cameraError && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-6 text-center text-sm">
            <RiCameraOffLine className="size-10 text-white/70" />
            {cameraError}
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-4 p-4">
        {checkIn.isPending && <p className="text-sm text-white/70">Counting…</p>}

        {shown?.kind === "result" && (
          <Outcome
            tone={shown.result.status === "counted" ? "ok" : "again"}
            title={shown.result.status === "counted" ? "Counted in" : "Already counted"}
            name={shown.result.person.name}
            detail={[
              shown.result.person.code,
              shown.result.person.mandal,
              shown.result.status === "already"
                ? `First counted ${timeOf(shown.result.attendance.scannedAt)}`
                : null,
            ]}
            action={
              shown.result.status === "counted" ? (
                <Button
                  variant="outline"
                  size="sm"
                  className="border-white/40 bg-transparent text-white hover:bg-white/10"
                  disabled={undo.isPending}
                  onClick={() => {
                    const id = shown.result.attendance.id
                    undo.mutate(id, { onSuccess: () => setShown(null) })
                  }}
                >
                  Undo this count
                </Button>
              ) : null
            }
          />
        )}
        {shown?.kind === "invalid" && (
          <Outcome
            tone="no"
            title="Not a valid pass"
            name={`This is not a pass for ${EVENT.name}`}
            detail={["Ask for their name, and check with the desk."]}
          />
        )}
        {shown?.kind === "error" && (
          <Outcome tone="no" title="Not counted" name={shown.message} detail={[]} />
        )}

        <form onSubmit={typedSubmit} className="mt-auto flex flex-col gap-2">
          <label htmlFor="typed-code" className="text-sm text-white/80">
            Or type the number on the pass (for example DM-0142)
          </label>
          <div className="flex gap-2">
            <input
              id="typed-code"
              value={typed}
              onChange={e => setTyped(e.target.value)}
              autoCapitalize="characters"
              autoComplete="off"
              className="h-11 min-w-0 flex-1 rounded-md bg-white px-3 font-mono text-base text-neutral-950"
            />
            <Button type="submit" size="lg" disabled={!typed.trim() || checkIn.isPending} className="bg-white text-neutral-950 hover:bg-white/90">
              Count in
            </Button>
          </div>
        </form>
      </div>
    </main>
  )
}

function Outcome({
  tone,
  title,
  name,
  detail,
  action,
}: {
  tone: "ok" | "again" | "no"
  title: string
  name: string
  detail: (string | null)[]
  action?: React.ReactNode
}) {
  const colour = { ok: "bg-emerald-600", again: "bg-amber-500 text-neutral-950", no: "bg-red-600" }[tone]
  const Icon = tone === "ok" ? RiCheckboxCircleFill : tone === "again" ? RiUserUnfollowLine : RiErrorWarningFill
  return (
    <section className={`flex flex-col gap-2 rounded-xl p-4 ${colour}`} aria-live="assertive">
      <div className="flex items-center gap-2">
        <Icon className="size-6" />
        <span className="font-heading text-xl font-semibold">{title}</span>
      </div>
      <p className="text-lg font-semibold text-balance">{name}</p>
      {detail.filter(Boolean).map(line => (
        <p key={line} className="text-sm opacity-90">
          {line}
        </p>
      ))}
      {action}
    </section>
  )
}

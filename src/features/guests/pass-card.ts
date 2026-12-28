import { EVENT } from "@/config/event"

/**
 * A guest's pass as a PNG: a card in their list's colour (red for VIPs, blue
 * for guests), the list's word ("VIP", "GUEST") in white across the top, their
 * name and number, and a QR code that opens the list's scan page.
 *
 * The colour is on the card, never on the code. A volunteer sees it from
 * across the gate; the scan is what proves it. The code itself stays black on
 * white: a coloured code scans worse, a black-and-white photocopy would turn
 * it grey, and the word is printed as well so nobody relies on colour alone.
 *
 * Drawn in the browser by `qrcode`, like the form posters (QrCodeDialog), so
 * no QR web service ever sees a pass's link.
 */

const WIDTH = 1050
const PADDING = 70
const BORDER = 24
const QR_SIZE = 620
const INK = "#111111"

export type PassInput = {
  name: string
  code: string
  url: string
  /** "VIP", "GUEST". */
  word: string
  /** The list's colour. */
  colour: string
}

export async function drawPass({
  name,
  code,
  url,
  word,
  colour,
}: PassInput): Promise<string> {
  const QRCode = await import("qrcode")
  const qr = document.createElement("canvas")
  // "Q": a pass lives in a pocket or on a lanyard, and survives a crease or a
  // scratch better with more error correction than a wall poster needs.
  await QRCode.toCanvas(qr, url, {
    errorCorrectionLevel: "Q",
    margin: 2,
    width: QR_SIZE,
    color: { dark: INK, light: "#ffffff" },
  })

  await document.fonts.ready
  const heading = "'Instrument Sans Variable', system-ui, sans-serif"
  const body = "system-ui, sans-serif"
  const mono = "'Geist Mono Variable', ui-monospace, monospace"
  const textWidth = WIDTH - PADDING * 2

  const measure = document.createElement("canvas").getContext("2d")!
  measure.font = `700 72px ${heading}`
  const nameLines = wrap(measure, name, textWidth)

  const BAND = 300
  const FOOT = 150
  const height =
    BAND +
    60 +
    nameLines.length * 86 +
    20 +
    80 + // the number
    40 +
    QR_SIZE +
    40 +
    FOOT

  const canvas = document.createElement("canvas")
  canvas.width = WIDTH
  canvas.height = height
  const ctx = canvas.getContext("2d")!
  ctx.textAlign = "center"
  ctx.textBaseline = "top"
  const centre = WIDTH / 2

  // The card: the colour all round, white inside, bands top and bottom.
  ctx.fillStyle = colour
  ctx.fillRect(0, 0, WIDTH, height)
  ctx.fillStyle = "#ffffff"
  ctx.fillRect(BORDER, BAND, WIDTH - BORDER * 2, height - BAND - FOOT)

  ctx.fillStyle = "#ffffff"
  // "GUEST" is wider than "VIP": smaller type when it would not fit.
  ctx.font = `800 170px ${heading}`
  const wordSize = Math.min(
    170,
    Math.floor((170 * textWidth) / ctx.measureText(word).width)
  )
  ctx.font = `800 ${wordSize}px ${heading}`
  ctx.fillText(word, centre, 40 + (170 - wordSize) / 2)
  ctx.font = `500 40px ${heading}`
  ctx.fillText(EVENT.name, centre, 225)

  let y = BAND + 60
  ctx.fillStyle = INK
  ctx.font = `700 72px ${heading}`
  for (const line of nameLines) {
    ctx.fillText(line, centre, y)
    y += 86
  }
  y += 20
  ctx.fillStyle = colour
  ctx.font = `700 64px ${mono}`
  ctx.fillText(code, centre, y)
  y += 80
  y += 40

  ctx.imageSmoothingEnabled = false
  ctx.drawImage(qr, (WIDTH - QR_SIZE) / 2, y, QR_SIZE, QR_SIZE)
  y += QR_SIZE + 40

  ctx.fillStyle = "#ffffff"
  ctx.font = `600 40px ${body}`
  ctx.fillText("Volunteers: scan with your phone camera", centre, y + 30)
  ctx.font = `400 32px ${body}`
  ctx.fillText("to check this pass", centre, y + 82)

  return canvas.toDataURL("image/png")
}

function wrap(ctx: CanvasRenderingContext2D, text: string, width: number) {
  const lines: string[] = []
  let line = ""
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word
    if (line && ctx.measureText(next).width > width) {
      lines.push(line)
      line = word
    } else line = next
  }
  if (line) lines.push(line)
  return lines
}

/**
 * Prints passes, one to a page, through a hidden frame (see QrCodeDialog's
 * printImage for why not a window). Sized to a third of an A4 page's width
 * would be too small to scan from a lanyard; each fills its page instead, and
 * the printer's "pages per sheet" makes smaller cards when wanted.
 */
export function printPasses(images: string[], title: string) {
  const frame = document.createElement("iframe")
  frame.setAttribute("aria-hidden", "true")
  frame.style.cssText =
    "position:fixed;right:0;bottom:0;width:0;height:0;border:0"
  document.body.appendChild(frame)

  const doc = frame.contentDocument!
  doc.open()
  doc.write(`<!doctype html><html><head><title></title><style>
    @page { margin: 12mm; }
    html, body { margin: 0; }
    div { height: calc(100vh - 1px); display: flex; align-items: center; justify-content: center; break-after: page; }
    div:last-child { break-after: auto; }
    img { max-width: 100%; max-height: 100%; }
  </style></head><body></body></html>`)
  doc.close()
  doc.title = title

  let loaded = 0
  for (const src of images) {
    const page = doc.createElement("div")
    const img = doc.createElement("img")
    img.alt = ""
    img.onload = () => {
      loaded += 1
      if (loaded < images.length) return
      frame.contentWindow!.focus()
      frame.contentWindow!.print()
      setTimeout(() => frame.remove(), 60_000)
    }
    img.src = src
    page.appendChild(img)
    doc.body.appendChild(page)
  }
}

export function downloadImage(dataUrl: string, fileName: string) {
  const link = document.createElement("a")
  link.href = dataUrl
  link.download = `${fileName}.png`
  link.click()
}

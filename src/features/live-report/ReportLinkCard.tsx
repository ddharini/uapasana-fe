import { RiCheckLine, RiExternalLinkLine, RiFileCopyLine } from "@remixicon/react"
import * as React from "react"

import { Button, buttonVariants } from "@/components/ui/button"

import { useReportLink } from "./api"

/** What REPORT_LINK_MESSAGE on the server means for the 4 pm send. */
const MESSAGE = {
  off: "The 4 pm message still carries the two Excel files. The link message starts once its template is approved on WhatsApp.",
  both: "The 4 pm message carries the two Excel files and this link.",
  only: "The 4 pm message carries this link and the day's numbers, no files.",
} as const

/**
 * The live report's link, for the team to copy or open — on the WhatsApp
 * screen, behind `whatsapp.view`, which a sanchalak never holds: the report
 * shows every mandal. Anyone the link reaches can read it.
 */
export function ReportLinkCard() {
  const link = useReportLink()
  const [copied, setCopied] = React.useState(false)
  if (!link.data) return null
  const { url, message } = link.data

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // Clipboard refused: Open still gets there.
    }
  }

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="text-xs/relaxed font-medium">Live report link</span>
        <span className="text-2xs/relaxed text-muted-foreground">
          The daily reports as a spreadsheet nobody can edit, always up to date. {MESSAGE[message]}{" "}
          Anyone with the link can open it, so share it only with the report&apos;s readers.
        </span>
        <span title={url} className="truncate text-2xs/relaxed text-foreground">
          {url}
        </span>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <Button variant="outline" size="lg" onClick={copy}>
          {copied ? <RiCheckLine /> : <RiFileCopyLine />}
          {copied ? "Copied" : "Copy"}
        </Button>
        <a
          href={url}
          target="_blank"
          rel="noreferrer noopener"
          className={buttonVariants({ variant: "outline", size: "lg" })}
        >
          <RiExternalLinkLine /> Open
        </a>
      </div>
    </div>
  )
}

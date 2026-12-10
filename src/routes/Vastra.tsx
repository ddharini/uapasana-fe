import {
  RiDeleteBinLine,
  RiDownload2Line,
  RiLoader4Line,
  RiSearchLine,
} from "@remixicon/react"
import { cn } from "cn"
import * as React from "react"
import { useSearchParams } from "react-router"

import { PageHeader } from "@/components/layout/AppShell"
import { LoadError } from "@/components/LoadError"
import { ShareLink } from "@/components/ShareLink"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge, Card, EmptyState, Skeleton } from "@/components/ui/primitives"
import { NativeSelect } from "@/components/ui/select"
import {
  VASTRA_PRICE_INR,
  useDeleteVastraOrder,
  useVastraOrders,
  type VastraOrder,
} from "@/features/vastra/api"
import { formatCreatedAt } from "@/features/registrations/format"
import { useCan } from "@/lib/access"
import { formatMobile } from "@/lib/phone"

const number = new Intl.NumberFormat("en-IN")
const rupees = (n: number) => `₹${number.format(n)}`

/**
 * The full notice, in Gujarati, as the team wrote it: the message the link is
 * shared in. The form itself stays short and in English. WhatsApp bolds with
 * single asterisks; `{link}` is where ShareLink puts the form's address.
 */
const WHATSAPP_TEXT = `🙏 *જય શ્રી સ્વામિનારાયણ* 🙏

🌸 *ઉપાસનાધામ દશાબ્દી મહોત્સવ – એકરૂપ વસ્ત્ર પરિધાન* 🌸

પરમ પૂજ્ય ગુરુહરિ સંતભગવંત સાહેબજી મહારાજશ્રીના મંગલકારી સાંનિધ્ય અને આશીર્વાદ સાથે ઉપાસનાધામ સ્વામિનારાયણ મંદિરના દશાબ્દી મહોત્સવ તથા મંત્રદીક્ષા સુવર્ણ જયંતી મહોત્સવનું ભવ્ય આયોજન થવા જઈ રહ્યું છે.

આ મહોત્સવના વિવિધ પ્રસંગોમાં અમદાવાદ મંડળના સભ્યો એકસરખા વસ્ત્રોમાં ઉપસ્થિત રહે અને મંડળની એકતા, સંપ તથા સુહૃદભાવની સુંદર અભિવ્યક્તિ થાય તે હેતુથી ખાસ ડિઝાઇનર વસ્ત્રો તૈયાર કરાવવાનું આયોજન કરવામાં આવ્યું છે.

👔 *વસ્ત્રોની વિગતો:*

📅 *તા. ૨૯ જાન્યુઆરી, ૨૦૨૭*
• ડિઝાઇનર ટ્રેડિશનલ ઝભ્ભો અને લેંઘો.

📅 *તા. ૩૧ જાન્યુઆરી, ૨૦૨૭*
• ફોર્મલ ડિઝાઇનર કોટી – જે પોતાના સફેદ શર્ટ અને બ્લેક પેન્ટ ઉપર પહેરી શકાય તેવી હશે.

💰 *કુલ ખર્ચ: ₹૩,૧૫૦/- પ્રતિ વ્યક્તિ*

📌 *નોંધ:* આ આયોજન માત્ર અમદાવાદ મંડળના સભ્યો માટે જ છે.

🙏 જો આપ આ ખાસ વસ્ત્રો તૈયાર કરાવવાની ઇચ્છા ધરાવતા હોવ, તો કૃપા કરીને નીચે આપેલ ફોર્મ ભરીને તમારી સંમતિ આપશો.

👉 {link}

📍 *ખાસ નોંધ:*
• તા. ૧૨ ડિસેમ્બર, શનિવારની સભા પહેલાં આ ફોર્મ ભરી આપવા વિનંતી.
• વસ્ત્રો માટેની રકમ મંદિરે *સાધુ પૂજ્ય ચંદ્રેશદાસજી અથવા પૂજ્ય વિનિતભાઈ* પાસે રૂબરૂમાં જમા કરાવવા વિનંતી.

📞 *સંપર્ક વ્યક્તિ:* પૂજ્ય વિનિતભાઈ – 9586860429

🌸 આપના સહકાર બદલ ખૂબ ખૂબ આભાર!

🙏 *જય સ્વામિનારાયણ* 🙏`

type Answer = "" | "yes" | "no"

function Totals({
  orders,
  selected,
  onSelect,
}: {
  orders: VastraOrder[]
  selected: Answer
  onSelect: (answer: Answer) => void
}) {
  const yes = orders.filter((o) => o.wants).length
  const tiles: {
    answer: Answer
    label: string
    value: string
    note?: string
  }[] = [
    {
      answer: "yes",
      label: "Yes — tailor",
      value: number.format(yes),
      note: `${rupees(yes * VASTRA_PRICE_INR)} at ${rupees(VASTRA_PRICE_INR)} each`,
    },
    { answer: "no", label: "No", value: number.format(orders.length - yes) },
    { answer: "", label: "Answered", value: number.format(orders.length) },
  ]
  return (
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
      {tiles.map((tile) => {
        const active = selected === tile.answer
        return (
          <button
            key={tile.label}
            type="button"
            aria-pressed={active}
            onClick={() => onSelect(tile.answer)}
            className={cn(
              "flex items-center justify-between gap-3 rounded-lg border border-border bg-card p-3 text-left transition-colors hover:bg-muted/60 sm:flex-col sm:items-start sm:gap-1",
              active && "border-primary bg-primary/5 hover:bg-primary/5"
            )}
          >
            <span className="text-2xs text-muted-foreground">{tile.label}</span>
            <span className="flex items-baseline gap-3 sm:flex-col sm:gap-0.5">
              <span className="font-heading text-xl font-semibold tabular-nums">
                {tile.value}
              </span>
              {tile.note && (
                <span className="text-2xs text-muted-foreground tabular-nums">
                  {tile.note}
                </span>
              )}
            </span>
          </button>
        )
      })}
    </div>
  )
}

function matches(order: VastraOrder, query: string) {
  if (!query) return true
  const q = query.toLowerCase()
  const digits = q.replace(/\D/g, "")
  return (
    order.name.toLowerCase().includes(q) ||
    (digits.length >= 3 && order.mobile.includes(digits))
  )
}

function downloadCsv(orders: VastraOrder[]) {
  const header = [
    "Name",
    "Mobile",
    "Tailor outfits",
    "Amount",
    "Answered at",
    "Times answered",
  ]
  const rows = orders.map((o) => [
    o.name,
    formatMobile(o.mobile),
    o.wants ? "Yes" : "No",
    o.wants ? VASTRA_PRICE_INR : 0,
    o.updatedAt,
    o.answers,
  ])
  const csv = [header, ...rows]
    .map((row) =>
      row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(",")
    )
    .join("\n")
  // A BOM, so Excel opens the file as UTF-8 rather than mangling it.
  const url = URL.createObjectURL(
    new Blob(["﻿", csv], { type: "text/csv;charset=utf-8" })
  )
  const link = document.createElement("a")
  link.href = url
  link.download = `outfits-${new Date().toISOString().slice(0, 10)}.csv`
  link.click()
  URL.revokeObjectURL(url)
}

function DeleteButton({ order }: { order: VastraOrder }) {
  const remove = useDeleteVastraOrder()
  const [confirming, setConfirming] = React.useState(false)
  if (!confirming) {
    return (
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={`Remove ${order.name}'s answer`}
        className="text-muted-foreground hover:text-destructive"
        onClick={() => setConfirming(true)}
      >
        <RiDeleteBinLine />
      </Button>
    )
  }
  return (
    <span className="flex items-center gap-1.5">
      <span className="text-2xs">Remove?</span>
      <Button variant="ghost" size="sm" onClick={() => setConfirming(false)}>
        Keep
      </Button>
      <Button
        variant="destructive"
        size="sm"
        disabled={remove.isPending}
        onClick={() => remove.mutate(order.id)}
      >
        {remove.isPending && <RiLoader4Line className="animate-spin" />}
        Remove
      </Button>
      {remove.error && (
        <span className="text-2xs text-destructive">
          {remove.error.message}
        </span>
      )}
    </span>
  )
}

/**
 * `/vastra`: the Dashabdi Mahotsav outfits — who in the Ahmedabad mandal
 * wants the welcome outfits tailored, how many, and what it comes to. With
 * the link to share.
 */
export function Vastra() {
  const can = useCan()
  const { data: orders, isPending, isError, error, refetch } = useVastraOrders()
  const [params, setParams] = useSearchParams()
  const [query, setQuery] = React.useState("")

  const raw = params.get("answer")
  const answer: Answer = raw === "yes" || raw === "no" ? raw : ""
  const setAnswer = (value: Answer) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current)
        if (value) next.set("answer", value)
        else next.delete("answer")
        return next
      },
      { replace: true, preventScrollReset: true }
    )

  const shown = (orders ?? []).filter(
    (o) => (!answer || o.wants === (answer === "yes")) && matches(o, query)
  )

  const header = (
    <PageHeader
      title="Dashabdi outfits"
      description={`Ahmedabad mandal members who want the welcome outfits tailored (jhabbho and lengho for 29 Jan, a koti for 31 Jan), at ${rupees(VASTRA_PRICE_INR)} a person.`}
      actions={
        <Button
          variant="outline"
          size="lg"
          disabled={!orders?.length}
          onClick={() => downloadCsv(shown)}
        >
          <RiDownload2Line />
          CSV
        </Button>
      }
    />
  )

  if (isError) {
    return (
      <>
        {header}
        <LoadError
          title="Could not load the answers"
          error={error}
          onRetry={() => void refetch()}
        />
      </>
    )
  }

  return (
    <>
      {header}
      <ShareLink
        title="Outfit form link"
        description="For Ahmedabad mandal members only. The WhatsApp button sends the full Gujarati notice with the link. No sign-in needed."
        path="/vastra/register"
        whatsappText={WHATSAPP_TEXT}
        openLabel="Open the outfit form"
        qrTitle="Dashabdi outfits"
        qrCaption={["એકરૂપ વસ્ત્ર પરિધાન – ફોર્મ ભરો"]}
        qrFileName="outfit-form-qr"
      />

      {isPending ? (
        <>
          <Skeleton className="h-24" />
          <Skeleton className="h-64" />
        </>
      ) : (
        <>
          <Totals orders={orders} selected={answer} onSelect={setAnswer} />

          <Card className="gap-3">
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="relative flex-1">
                <RiSearchLine className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground sm:left-2.5 sm:size-3.5" />
                <Input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Name or mobile"
                  aria-label="Search answers"
                  className="pl-9 sm:pl-7"
                />
              </div>
              <NativeSelect
                value={answer}
                onChange={(e) => setAnswer(e.target.value as Answer)}
                aria-label="Answer"
                className="sm:w-48"
              >
                <option value="">Yes and no</option>
                <option value="yes">Yes only</option>
                <option value="no">No only</option>
              </NativeSelect>
            </div>
            <span className="text-2xs text-muted-foreground">
              {shown.length === orders.length
                ? `${shown.length} ${shown.length === 1 ? "answer" : "answers"}`
                : `${shown.length} of ${orders.length} answers`}
            </span>
          </Card>

          {shown.length === 0 ? (
            <EmptyState
              title={orders.length ? "No answers match" : "No answers yet"}
              description={
                orders.length
                  ? "Try another search, or show yes and no."
                  : "Share the outfit form link with the Ahmedabad mandal. Answers show up here."
              }
            />
          ) : (
            <ul className="flex flex-col divide-y divide-border rounded-lg border border-border bg-card">
              {shown.map((order) => (
                <li
                  key={order.id}
                  className="flex items-center justify-between gap-3 px-4 py-3"
                >
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <span className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs/relaxed font-medium">
                        {order.name}
                      </span>
                      <Badge variant={order.wants ? "success" : "outline"}>
                        {order.wants ? "Yes" : "No"}
                      </Badge>
                      {order.source === "staff" && (
                        <Badge variant="outline">Desk</Badge>
                      )}
                    </span>
                    <span className="text-2xs/relaxed text-muted-foreground">
                      <a
                        href={`tel:${order.mobile}`}
                        className="tabular-nums hover:text-foreground hover:underline"
                      >
                        {formatMobile(order.mobile)}
                      </a>{" "}
                      · {formatCreatedAt(order.updatedAt)}
                      {order.answers > 1 &&
                        ` · answered ${order.answers} times`}
                    </span>
                  </div>
                  {can("vastra.delete") && <DeleteButton order={order} />}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </>
  )
}

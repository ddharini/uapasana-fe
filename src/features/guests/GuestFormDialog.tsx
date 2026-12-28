import * as React from "react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
} from "@/components/ui/dialog"
import { Field, Input, Textarea } from "@/components/ui/input"
import { PhoneInput } from "@/components/ui/phone-input"
import { hasNonLatinLetters } from "@/features/registrations/form/schema"
import { ApiError } from "@/lib/api"
import {
  DEFAULT_COUNTRY_CODE,
  cleanNationalNumber,
  fromE164,
  mobileError,
  toE164,
} from "@/lib/phone"

import { type Guest, useSaveGuest } from "./api"
import { GUEST_KINDS, type GuestKind } from "./kinds"

/** A stored number back into the country select and the digits. */
function splitMobile(e164: string | null | undefined) {
  const parts = e164 ? fromE164(e164) : undefined
  return {
    country: parts?.code ?? DEFAULT_COUNTRY_CODE,
    digits: parts?.national ?? "",
  }
}

function nameError(name: string) {
  const value = name.trim()
  if (!value) return "Enter the name"
  if (hasNonLatinLetters(value)) return "Type the name in English letters"
  return undefined
}

/**
 * Adding someone to a guest list, or changing them. Only the name and the
 * phone number are asked (owner, 2026-12-28). Editing also shows what the team
 * arranged for them — escort, seating, notes for the gate — all optional, for
 * the scan page.
 *
 * Nothing is red until Save is pressed; from then on the errors follow the
 * fields as they are fixed, like the registration form.
 */
export function GuestFormDialog({
  kind,
  guest,
  onClose,
  onSaved,
}: {
  kind: GuestKind
  /** The guest being changed; none to add a new one. */
  guest?: Guest
  onClose: () => void
  onSaved?: (guest: Guest) => void
}) {
  const config = GUEST_KINDS[kind]
  const save = useSaveGuest(kind, guest?.id)
  const own = splitMobile(guest?.mobile)
  const escort = splitMobile(guest?.escortMobile)

  const [name, setName] = React.useState(guest?.name ?? "")
  const [country, setCountry] = React.useState<string>(own.country)
  const [mobile, setMobile] = React.useState(own.digits)
  const [escortName, setEscortName] = React.useState(guest?.escortName ?? "")
  const [escortCountry, setEscortCountry] = React.useState<string>(
    escort.country
  )
  const [escortMobile, setEscortMobile] = React.useState(escort.digits)
  const [seating, setSeating] = React.useState(guest?.seating ?? "")
  const [notes, setNotes] = React.useState(guest?.notes ?? "")
  const [attempted, setAttempted] = React.useState(false)
  // What the server refused, by field, until that field is changed.
  const [serverErrors, setServerErrors] = React.useState<
    Record<string, string>
  >({})

  const errors = {
    name: nameError(name) ?? serverErrors.name,
    mobile: mobile
      ? (mobileError(mobile, country) ?? serverErrors.mobile)
      : "Enter the phone number",
    escortMobile: escortMobile
      ? mobileError(escortMobile, escortCountry)
      : undefined,
  }
  const shown: Partial<typeof errors> = attempted ? errors : {}
  const clearServer = (field: string) =>
    setServerErrors((current) => {
      const next = { ...current }
      delete next[field]
      return next
    })

  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    setAttempted(true)
    if (Object.values(errors).some(Boolean)) return
    save.mutate(
      {
        name: name.trim(),
        mobile: toE164(country, mobile),
        ...(guest
          ? {
              escortName: escortName.trim() || null,
              escortMobile: escortMobile
                ? toE164(escortCountry, escortMobile)
                : null,
              seating: seating.trim() || null,
              notes: notes.trim() || null,
            }
          : {}),
      },
      {
        onSuccess: (saved) => {
          onSaved?.(saved)
          onClose()
        },
        onError: (error) => {
          if (!(error instanceof ApiError)) return
          const list = (error.details.errors ?? []) as {
            path: string
            message: string
          }[]
          setServerErrors(
            Object.fromEntries(list.map((e) => [e.path, e.message]))
          )
        },
      }
    )
  }

  // A refusal that names a field is shown on it; anything else goes here.
  const generalError =
    save.isError &&
    !(
      save.error instanceof ApiError &&
      Array.isArray(save.error.details.errors) &&
      save.error.details.errors.length > 0
    )
      ? save.error.message
      : undefined

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <form onSubmit={submit} noValidate className="flex min-h-0 flex-col">
          <DialogHeader
            title={
              guest ? `${guest.code} · ${guest.name}` : `Add a ${config.one}`
            }
            description={
              guest
                ? undefined
                : `Only their name and phone number. They get the next ${config.word} number and a pass.`
            }
          />
          <DialogBody>
            <Field label="Full name" required error={shown.name}>
              <Input
                value={name}
                maxLength={100}
                autoComplete="off"
                aria-invalid={!!shown.name}
                onChange={(e) => {
                  setName(e.target.value)
                  clearServer("name")
                }}
              />
            </Field>
            <Field label="Phone number" required error={shown.mobile}>
              <PhoneInput
                id="guest-mobile"
                countryCode={country}
                placeholder="9876543210"
                invalid={!!shown.mobile}
                codeProps={{
                  value: country,
                  onChange: (e) => {
                    setCountry(e.target.value)
                    clearServer("mobile")
                  },
                }}
                numberProps={{
                  value: mobile,
                  onChange: (e) => {
                    setMobile(cleanNationalNumber(e.target.value, country))
                    clearServer("mobile")
                  },
                }}
              />
            </Field>

            {guest && (
              <div className="flex flex-col gap-4 border-t border-border pt-4">
                <p className="text-2xs/relaxed text-muted-foreground">
                  For the team, all optional. Shown to whoever scans their pass
                  at the gate.
                </p>
                <Field label="Escort (volunteer looking after them)">
                  <Input
                    value={escortName}
                    maxLength={80}
                    onChange={(e) => setEscortName(e.target.value)}
                  />
                </Field>
                <Field label="Escort's phone" error={shown.escortMobile}>
                  <PhoneInput
                    id="guest-escort-mobile"
                    countryCode={escortCountry}
                    placeholder="9876543210"
                    invalid={!!shown.escortMobile}
                    codeProps={{
                      value: escortCountry,
                      onChange: (e) => setEscortCountry(e.target.value),
                    }}
                    numberProps={{
                      value: escortMobile,
                      onChange: (e) =>
                        setEscortMobile(
                          cleanNationalNumber(e.target.value, escortCountry)
                        ),
                    }}
                  />
                </Field>
                <Field
                  label="Seating"
                  hint="For example: Front row, stage left."
                >
                  <Input
                    value={seating}
                    maxLength={120}
                    onChange={(e) => setSeating(e.target.value)}
                  />
                </Field>
                <Field label="Notes for the gate">
                  <Textarea
                    value={notes}
                    maxLength={500}
                    rows={3}
                    onChange={(e) => setNotes(e.target.value)}
                  />
                </Field>
              </div>
            )}

            {generalError && (
              <p className="text-xs/relaxed text-destructive">{generalError}</p>
            )}
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" size="lg" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" size="lg" disabled={save.isPending}>
              {save.isPending ? "Saving…" : guest ? "Save" : "Add"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

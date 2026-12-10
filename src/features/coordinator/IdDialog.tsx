import {
  RiCameraLine,
  RiCloseLine,
  RiDeleteBinLine,
  RiLoader4Line,
} from "@remixicon/react"
import * as React from "react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
} from "@/components/ui/dialog"
import { Field } from "@/components/ui/input"
import { NativeSelect } from "@/components/ui/select"
import { formatCreatedAt } from "@/features/registrations/format"

import {
  ID_DOC_TYPES,
  coordinatorPhoto,
  useRemoveId,
  useSaveId,
  type CoordinatorPerson,
  type IdDocType,
} from "./api"
import { shrinkPhoto } from "./photo"

/** An ID photo, fetched with the coordinator's token and let go when it leaves the screen. */
export function IdPhoto({
  load,
  alt,
}: {
  load: () => Promise<string>
  alt: string
}) {
  const [state, setState] = React.useState<
    { url: string } | { error: string } | undefined
  >()
  // Loaded once per mount: every look is a logged request on the server.
  const loadRef = React.useRef(load)
  React.useEffect(() => {
    let url: string | undefined
    let cancelled = false
    loadRef
      .current()
      .then((u) => {
        url = u
        if (cancelled) URL.revokeObjectURL(u)
        else setState({ url: u })
      })
      .catch((e: Error) => !cancelled && setState({ error: e.message }))
    return () => {
      cancelled = true
      if (url) URL.revokeObjectURL(url)
    }
  }, [])
  if (!state) {
    return <div className="aspect-[3/2] animate-pulse rounded-md bg-muted" />
  }
  if ("error" in state) {
    return (
      <p className="rounded-md bg-muted px-3 py-6 text-center text-2xs/relaxed text-muted-foreground">
        {state.error}
      </p>
    )
  }
  return (
    <a href={state.url} target="_blank" rel="noreferrer">
      <img
        src={state.url}
        alt={alt}
        className="max-h-72 w-full rounded-md border border-border bg-muted object-contain"
      />
    </a>
  )
}

/** A big button that opens the camera or the gallery, and the photo once chosen. */
function PhotoPicker({
  id,
  label,
  hint,
  value,
  onChange,
}: {
  id: string
  label: string
  hint?: string
  value?: string
  onChange: (dataUrl: string | undefined) => void
}) {
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState<string>()
  return (
    <Field label={label} hint={hint} error={error}>
      {value ? (
        <div className="relative">
          <img
            src={value}
            alt={label}
            className="max-h-56 w-full rounded-md border border-border bg-muted object-contain"
          />
          <Button
            type="button"
            size="icon"
            variant="outline"
            aria-label={`Remove the ${label.toLowerCase()}`}
            onClick={() => onChange(undefined)}
            className="absolute top-2 right-2 bg-background"
          >
            <RiCloseLine />
          </Button>
        </div>
      ) : (
        <label
          htmlFor={id}
          className="flex h-24 cursor-pointer flex-col items-center justify-center gap-1 rounded-md border border-dashed border-border text-xs text-muted-foreground hover:bg-muted/50"
        >
          {busy ? (
            <RiLoader4Line className="size-5 animate-spin" />
          ) : (
            <RiCameraLine className="size-5" />
          )}
          {busy ? "Preparing the photo…" : "Take or choose a photo"}
        </label>
      )}
      {/* No `capture`: the coordinator often has the photo already, sent to
          them on WhatsApp, and needs the gallery as much as the camera. */}
      <input
        id={id}
        type="file"
        accept="image/*"
        className="sr-only"
        onChange={async (event) => {
          const file = event.target.files?.[0]
          event.target.value = ""
          if (!file) return
          setBusy(true)
          setError(undefined)
          try {
            onChange(await shrinkPhoto(file))
          } catch (e) {
            setError((e as Error).message)
          } finally {
            setBusy(false)
          }
        }}
      />
    </Field>
  )
}

/**
 * One person's ID: what is held, with its photos, or the form to add one.
 * Adding again replaces what was there.
 */
export function IdDialog({
  token,
  registrationId,
  person,
  onClose,
}: {
  token: string
  registrationId: string
  person: CoordinatorPerson
  onClose: () => void
}) {
  const save = useSaveId(token)
  const remove = useRemoveId(token)
  const [editing, setEditing] = React.useState(!person.id)
  const [docType, setDocType] = React.useState<IdDocType>(
    person.id?.docType ?? "aadhaar"
  )
  const [front, setFront] = React.useState<string>()
  const [back, setBack] = React.useState<string>()
  const [missingFront, setMissingFront] = React.useState(false)
  const [confirmRemove, setConfirmRemove] = React.useState(false)

  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    if (!front) {
      setMissingFront(true)
      return
    }
    save.mutate(
      {
        registrationId,
        memberId: person.memberId,
        docType,
        photos: back ? [front, back] : [front],
      },
      { onSuccess: onClose }
    )
  }

  const held = person.id
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader
          title={person.fullName}
          description={`${person.age} yrs${person.code ? ` · ${person.code}` : ""}`}
        />
        {held && !editing ? (
          <>
            <DialogBody className="gap-3">
              <p className="text-xs/relaxed">
                <span className="font-medium">
                  {ID_DOC_TYPES[held.docType]}
                </span>
                <span className="text-muted-foreground">
                  {" "}
                  · added by {held.uploadedByName},{" "}
                  {formatCreatedAt(held.uploadedAt)}
                </span>
              </p>
              {Array.from({ length: held.photos }, (_, i) => (
                <IdPhoto
                  key={`${held.uploadedAt}-${i}`}
                  alt={`${person.fullName}'s ID, ${i === 0 ? "front" : "back"}`}
                  load={() =>
                    coordinatorPhoto(token, registrationId, person.memberId, i)
                  }
                />
              ))}
              {remove.isError && (
                <p className="text-2xs/relaxed text-destructive">
                  {remove.error.message}
                </p>
              )}
            </DialogBody>
            <DialogFooter>
              {confirmRemove ? (
                <>
                  <span className="mr-auto text-2xs/relaxed text-muted-foreground">
                    Delete this ID?
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => setConfirmRemove(false)}
                  >
                    Keep
                  </Button>
                  <Button
                    type="button"
                    variant="destructive"
                    disabled={remove.isPending}
                    onClick={() =>
                      remove.mutate(
                        { registrationId, memberId: person.memberId },
                        { onSuccess: onClose }
                      )
                    }
                  >
                    {remove.isPending && (
                      <RiLoader4Line className="animate-spin" />
                    )}
                    Delete
                  </Button>
                </>
              ) : (
                <>
                  <Button
                    type="button"
                    variant="ghost"
                    className="mr-auto text-destructive"
                    onClick={() => setConfirmRemove(true)}
                  >
                    <RiDeleteBinLine />
                    Delete
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setEditing(true)}
                  >
                    Replace
                  </Button>
                  <Button type="button" onClick={onClose}>
                    Done
                  </Button>
                </>
              )}
            </DialogFooter>
          </>
        ) : (
          <form noValidate onSubmit={submit} className="contents">
            <DialogBody className="gap-4">
              <Field label="Type of ID" required>
                <NativeSelect
                  id="id-type"
                  value={docType}
                  onChange={(e) => setDocType(e.target.value as IdDocType)}
                >
                  {Object.entries(ID_DOC_TYPES).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
              {docType === "aadhaar" && (
                <p className="rounded-md bg-muted px-3 py-2 text-2xs/relaxed text-muted-foreground">
                  If they have a masked Aadhaar — only the last 4 digits
                  showing, downloaded from the UIDAI website — use that one.
                </p>
              )}
              <PhotoPicker
                id="id-front"
                label="Front"
                value={front}
                onChange={(v) => {
                  setFront(v)
                  if (v) setMissingFront(false)
                }}
              />
              {missingFront && (
                <p className="-mt-2 text-2xs/relaxed text-destructive">
                  Add a photo of the front of the ID.
                </p>
              )}
              <PhotoPicker
                id="id-back"
                label="Back (optional)"
                hint="When the address is on the back, as on an Aadhaar card."
                value={back}
                onChange={setBack}
              />
              {held && (
                <p className="text-2xs/relaxed text-muted-foreground">
                  Saving replaces the {ID_DOC_TYPES[held.docType]} already
                  added.
                </p>
              )}
              {save.isError && (
                <p className="text-2xs/relaxed text-destructive">
                  {save.error.message}
                </p>
              )}
            </DialogBody>
            <DialogFooter>
              <Button
                type="button"
                variant="ghost"
                onClick={held ? () => setEditing(false) : onClose}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={save.isPending}>
                {save.isPending && <RiLoader4Line className="animate-spin" />}
                Save ID
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}

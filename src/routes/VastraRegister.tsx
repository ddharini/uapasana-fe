import { RiCheckboxCircleLine, RiLoader4Line } from "@remixicon/react"
import * as React from "react"

import { Button } from "@/components/ui/button"
import { ChoiceGroup } from "@/components/ui/choice"
import { Field, Input } from "@/components/ui/input"
import { PhoneInput } from "@/components/ui/phone-input"
import { Card } from "@/components/ui/primitives"
import {
  VASTRA_PRICE_INR,
  useSubmitVastraOrder,
  type VastraSubmitResult,
} from "@/features/vastra/api"
import {
  initialValues,
  toInput,
  validate,
  type VastraFormValues,
} from "@/features/vastra/form"
import { ApiError } from "@/lib/api"

const PRICE = `₹${new Intl.NumberFormat("en-IN").format(VASTRA_PRICE_INR)}`

/**
 * Name, mobile, yes or no. Nothing turns red while it is being filled in;
 * after Submit the errors follow the fields live and clear as they are fixed.
 */
function VastraForm({
  carry,
  onSent,
}: {
  /** The number from the last answer: the next family member shares it. */
  carry?: Pick<VastraFormValues, "countryCode" | "mobile">
  onSent: (result: VastraSubmitResult, values: VastraFormValues) => void
}) {
  const submitOrder = useSubmitVastraOrder()
  const [values, setValues] = React.useState(() => initialValues(carry))
  const [submitted, setSubmitted] = React.useState(false)
  const errors = submitted ? validate(values) : {}

  const set = <K extends keyof VastraFormValues>(
    field: K,
    value: VastraFormValues[K]
  ) => setValues((current) => ({ ...current, [field]: value }))

  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    setSubmitted(true)
    if (Object.keys(validate(values)).length > 0) {
      requestAnimationFrame(() =>
        document
          .querySelector("[aria-invalid='true']")
          ?.scrollIntoView({ behavior: "smooth", block: "center" })
      )
      return
    }
    submitOrder.mutate(toInput(values), {
      onSuccess: (result) => onSent(result, values),
    })
  }

  const error = submitOrder.error
  const serverError = !error
    ? undefined
    : error instanceof ApiError && error.code === "TOO_MANY_ENTRIES"
      ? "This number has already answered for many people. Please call the seva team."
      : error.message

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      <Field
        label="Your name"
        required
        hint="One form per person. Family members can use the same mobile number."
        error={errors.name}
      >
        <Input
          value={values.name}
          onChange={(e) => set("name", e.target.value)}
          placeholder="Full name"
          maxLength={80}
          autoComplete="name"
          aria-invalid={!!errors.name}
        />
      </Field>

      <Field label="Mobile number" required error={errors.mobile}>
        <PhoneInput
          id="vastraMobile"
          countryCode={values.countryCode}
          invalid={!!errors.mobile}
          placeholder="98765 43210"
          codeProps={{
            value: values.countryCode,
            onChange: (e) => set("countryCode", e.target.value),
          }}
          numberProps={{
            value: values.mobile,
            onChange: (e) => set("mobile", e.target.value),
            "aria-invalid": !!errors.mobile,
          }}
        />
      </Field>

      <Field
        label="Do you want the outfits made for you?"
        required
        error={errors.wants}
      >
        <ChoiceGroup
          name="wants"
          value={values.wants}
          onChange={(wants) => set("wants", wants)}
          invalid={!!errors.wants}
          className="sm:grid-cols-2"
          options={[
            { value: "yes", label: "Yes", description: `${PRICE} per person` },
            { value: "no", label: "No" },
          ]}
        />
      </Field>

      <div className="flex flex-col gap-3 border-t border-border pt-4">
        <p className="text-2xs text-muted-foreground">
          <span className="text-destructive">*</span> Required
        </p>
        {submitted && Object.keys(errors).length > 0 && (
          <p className="text-2xs/relaxed text-destructive">
            Some details are missing — they are marked in red above.
          </p>
        )}
        {serverError && (
          <p className="text-2xs/relaxed text-destructive">{serverError}</p>
        )}
        <Button
          type="submit"
          size="lg"
          disabled={submitOrder.isPending}
          className="sm:self-end"
        >
          {submitOrder.isPending && <RiLoader4Line className="animate-spin" />}
          Submit
        </Button>
      </div>
    </form>
  )
}

/** What was received, so they can check it before closing the page. */
function Sent({
  result,
  onAnother,
}: {
  result: VastraSubmitResult
  onAnother: () => void
}) {
  const changed = result.updated && result.previous !== result.wants
  return (
    <Card className="gap-5">
      <div className="flex items-start gap-3">
        <RiCheckboxCircleLine className="size-6 shrink-0 text-primary" />
        <div className="flex flex-col gap-1">
          <h2 className="font-heading text-base font-medium">
            Thank you, {result.name}
          </h2>
          <p className="text-xs/relaxed text-muted-foreground">
            {result.updated
              ? changed
                ? "Your earlier answer has been changed."
                : "We already had this answer from you; nothing changed."
              : "Your answer has been received."}
          </p>
        </div>
      </div>
      <p className="rounded-md border border-border px-3 py-2 text-xs/relaxed">
        Your answer: <strong>{result.wants ? "Yes" : "No"}</strong>
        {result.wants && ` · ${PRICE}`}
      </p>
      <p className="text-2xs/relaxed text-muted-foreground">
        Changed your mind? Fill in the form again with the same name and number.
      </p>
      <Button size="lg" variant="outline" onClick={onAnother}>
        Fill in for another family member
      </Button>
    </Card>
  )
}

/**
 * `/vastra/register`: the public link shared with Ahmedabad mandal members
 * for the Dashabdi Mahotsav outfits. Plain English and short on purpose: the
 * full notice goes out in Gujarati on WhatsApp with the link. No sign-in;
 * asks name, mobile, and yes or no.
 */
export function VastraRegister() {
  const [sent, setSent] = React.useState<VastraSubmitResult>()
  const [carry, setCarry] =
    React.useState<Pick<VastraFormValues, "countryCode" | "mobile">>()
  const [formKey, setFormKey] = React.useState(0)

  return (
    <div className="flex min-h-svh flex-col">
      {/* No event banner, dates or Schedule/Register tabs (owner, 2026-12-10):
          the WhatsApp notice carries the context; the page is just the form. */}
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 px-4 pt-[calc(env(safe-area-inset-top,0px)+1.5rem)] pb-10 sm:px-6 sm:pt-10">
        <div className="flex flex-col gap-1">
          <h1 className="font-heading text-lg font-medium">
            Dashabdi Mahotsav outfits
          </h1>
          <p className="text-xs/relaxed text-muted-foreground">
            For Ahmedabad mandal members only. {PRICE} per person.
          </p>
        </div>
        {sent ? (
          <Sent
            result={sent}
            onAnother={() => {
              setSent(undefined)
              setFormKey((k) => k + 1)
              window.scrollTo({ top: 0 })
            }}
          />
        ) : (
          <VastraForm
            key={formKey}
            carry={carry}
            onSent={(result, values) => {
              setSent(result)
              setCarry({
                countryCode: values.countryCode,
                mobile: values.mobile,
              })
              window.scrollTo({ top: 0 })
            }}
          />
        )}
      </main>
    </div>
  )
}

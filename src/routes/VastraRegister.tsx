import {
  RiCheckboxCircleLine,
  RiLoader4Line,
  RiWhatsappLine,
} from "@remixicon/react"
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
import { useSendOtp, useVerifyOtp } from "@/features/registrations/api"
import { DevCodeNote } from "@/features/registrations/components"
import {
  initialValues,
  isVerified,
  toInput,
  validate,
  type VastraCarry,
  type VastraFormValues,
} from "@/features/vastra/form"
import { mobileError, toE164 } from "@/lib/phone"
import { ApiError } from "@/lib/api"

const PRICE = `₹${new Intl.NumberFormat("en-IN").format(VASTRA_PRICE_INR)}`

/**
 * Proves the number with a 6-digit code on WhatsApp (the same /otp/* the
 * registration form uses). Once verified the number is locked; "Change
 * number" starts over. The proof carries to the next family member's form.
 */
function VerifyNumber({
  values,
  onVerified,
  onChange,
}: {
  values: VastraFormValues
  onVerified: (mobile: string, token: string) => void
  onChange: () => void
}) {
  const send = useSendOtp()
  const verify = useVerifyOtp()
  const [sentTo, setSentTo] = React.useState("")
  const [code, setCode] = React.useState("")
  const [devCode, setDevCode] = React.useState<string>()
  const [wait, setWait] = React.useState(0)

  React.useEffect(() => {
    if (wait <= 0) return
    const timer = setTimeout(() => setWait((w) => w - 1), 1000)
    return () => clearTimeout(timer)
  }, [wait])

  if (isVerified(values)) {
    return (
      <p className="flex flex-wrap items-center gap-2 text-2xs/relaxed text-primary">
        <RiCheckboxCircleLine className="size-4" />
        Verified on WhatsApp
        <button
          type="button"
          onClick={onChange}
          className="text-muted-foreground underline hover:text-foreground"
        >
          Change number
        </button>
      </p>
    )
  }

  if (!values.mobile || mobileError(values.mobile, values.countryCode))
    return null
  const mobile = toE164(values.countryCode, values.mobile)
  const codeSent = sentTo === mobile

  const requestCode = () =>
    send.mutate(mobile, {
      onSuccess: (result) => {
        setSentTo(mobile)
        setCode("")
        setDevCode(result.devCode)
        setWait(result.resendAfterSeconds)
      },
      onError: (error) => {
        const retry = (error as ApiError).details?.retryAfterSeconds
        if (typeof retry === "number") setWait(retry)
      },
    })

  const check = (value: string) => {
    if (value.length !== 6 || verify.isPending) return
    verify.mutate(
      { mobile, code: value },
      { onSuccess: (result) => onVerified(mobile, result.verificationToken) }
    )
  }

  return (
    <div className="flex flex-col gap-2 rounded-md border border-border p-3">
      {codeSent && (
        <>
          <Field
            label="6-digit code from WhatsApp"
            error={verify.error?.message}
          >
            <Input
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              autoFocus
              value={code}
              placeholder="123456"
              aria-invalid={!!verify.error}
              onChange={(e) => {
                const value = e.target.value.replace(/\D/g, "").slice(0, 6)
                setCode(value)
                check(value)
              }}
              className="text-center tracking-[0.4em] tabular-nums"
            />
          </Field>
          {devCode && <DevCodeNote code={devCode} />}
          {verify.isPending && (
            <p className="flex items-center gap-1.5 text-2xs text-muted-foreground">
              <RiLoader4Line className="size-3.5 animate-spin" /> Checking…
            </p>
          )}
        </>
      )}
      {send.isError && (
        <p className="text-2xs/relaxed text-destructive">
          {send.error.message}
        </p>
      )}
      <Button
        type="button"
        size="lg"
        variant={codeSent ? "outline" : "default"}
        disabled={send.isPending || wait > 0}
        onClick={requestCode}
      >
        {send.isPending ? (
          <RiLoader4Line className="animate-spin" />
        ) : (
          <RiWhatsappLine />
        )}
        {codeSent
          ? wait > 0
            ? `Send again in ${wait}s`
            : "Send the code again"
          : "Send code on WhatsApp"}
      </Button>
    </div>
  )
}

/**
 * Name, mobile, yes or no. Nothing turns red while it is being filled in;
 * after Submit the errors follow the fields live and clear as they are fixed.
 */
function VastraForm({
  carry,
  onSent,
}: {
  /** The number from the last answer: the next family member shares it. */
  carry?: VastraCarry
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
            disabled: isVerified(values),
            onChange: (e) => set("countryCode", e.target.value),
          }}
          numberProps={{
            value: values.mobile,
            readOnly: isVerified(values),
            onChange: (e) => set("mobile", e.target.value),
            "aria-invalid": !!errors.mobile,
          }}
        />
        <VerifyNumber
          values={values}
          onVerified={(verifiedMobile, token) =>
            setValues((v) => ({ ...v, verifiedMobile, token }))
          }
          onChange={() =>
            setValues((v) => ({
              ...v,
              mobile: "",
              verifiedMobile: "",
              token: "",
            }))
          }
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
  const [carry, setCarry] = React.useState<VastraCarry>()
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
                verifiedMobile: values.verifiedMobile,
                token: values.token,
              })
              window.scrollTo({ top: 0 })
            }}
          />
        )}
      </main>
    </div>
  )
}

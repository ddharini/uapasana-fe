import { hasNonLatinLetters } from "@/features/registrations/form/schema"
import { DEFAULT_COUNTRY_CODE, mobileError, toE164 } from "@/lib/phone"

import type { VastraOrderInput } from "./api"

/**
 * The outfit form's values, rules and request body, apart from the screen.
 * Rules mirror `vastraOrderSchema` in upasana-be/src/lib/vastra.ts.
 *
 * The form is in plain English; the full notice goes out in Gujarati on
 * WhatsApp with the link (routes/Vastra.tsx).
 */

export type VastraFormValues = {
  name: string
  countryCode: string
  /** National digits. */
  mobile: string
  /** Unanswered until a choice is tapped: never read as "no". */
  wants: "yes" | "no" | ""
}

/**
 * What the next family member's form starts with: the same number. No
 * WhatsApp code since 2026-12-17 (owner) — the number is taken as typed.
 */
export type VastraCarry = Pick<VastraFormValues, "countryCode" | "mobile">

export type VastraFormErrors = Partial<Record<keyof VastraFormValues, string>>

/** A fresh form; the number carries over for the next person in the family. */
export const initialValues = (carry?: VastraCarry): VastraFormValues => ({
  name: "",
  countryCode: carry?.countryCode ?? DEFAULT_COUNTRY_CODE,
  mobile: carry?.mobile ?? "",
  wants: "",
})

/** Every problem at once. */
export function validate(v: VastraFormValues): VastraFormErrors {
  const errors: VastraFormErrors = {}
  const name = v.name.trim()
  if (!name) errors.name = "Enter your name"
  else if (hasNonLatinLetters(name))
    errors.name = "Write the name in English letters"
  else if (name.length > 80) errors.name = "Keep it under 80 characters"

  if (!v.mobile) errors.mobile = "Enter your mobile number"
  else {
    const problem = mobileError(v.mobile, v.countryCode)
    if (problem) errors.mobile = problem
  }

  if (!v.wants) errors.wants = "Choose yes or no"
  return errors
}

/** The request body, once `validate` passes. */
export const toInput = (v: VastraFormValues): VastraOrderInput => ({
  name: v.name.trim().replace(/\s+/g, " "),
  mobile: toE164(v.countryCode, v.mobile),
  wants: v.wants === "yes",
})

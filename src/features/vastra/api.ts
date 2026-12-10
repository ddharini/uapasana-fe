import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import { api } from "@/lib/api"

/**
 * Dashabdi Mahotsav outfits, from upasana-be: Ahmedabad mandal members saying
 * yes or no to having the welcome outfits tailored, at ₹3,150 a person.
 *
 *   POST   /vastra       public; the shared /vastra/register link, and the desk
 *   GET    /vastra       desk (`vastra.view`); every answer
 *   DELETE /vastra/:id   desk (`vastra.delete`)
 *
 * Validation mirrors upasana-be/src/lib/vastra.ts — change both together.
 */

/** The tailoring cost per person, in rupees. Mirrors VASTRA_PRICE_INR. */
export const VASTRA_PRICE_INR = 3150

export type VastraOrder = {
  id: string
  name: string
  /** E.164. */
  mobile: string
  /** true: tailor the outfits for them. */
  wants: boolean
  /** "self" from the public link, "staff" from the desk. */
  source: "self" | "staff"
  /** How many times this person sent the form. More than 1: they answered again. */
  answers: number
  createdAt: string
  updatedAt: string
}

/** What POST answers: the row, and whether it replaced this person's earlier answer. */
export type VastraSubmitResult = VastraOrder & {
  updated: boolean
  /** The earlier answer, when there was one. */
  previous: boolean | null
}

export type VastraOrderInput = Pick<
  VastraOrder,
  "name" | "mobile" | "wants"
> & {
  /** From POST /otp/verify for `mobile`. Checked, not spent: family members reuse it. */
  verificationToken: string
}

const keys = { all: ["vastra"] as const }

export function useVastraOrders() {
  return useQuery({
    queryKey: keys.all,
    queryFn: () => api.get<VastraOrder[]>("/vastra"),
    // Answers come in while the link is being shared round.
    refetchInterval: 30_000,
  })
}

export function useSubmitVastraOrder() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: VastraOrderInput) =>
      api.post<VastraSubmitResult>("/vastra", input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.all }),
  })
}

export function useDeleteVastraOrder() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api.delete<{ id: string }>(`/vastra/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.all }),
  })
}

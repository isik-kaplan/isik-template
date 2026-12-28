'use client'

import { i18next } from '@/i18n/client'

import { tooManyRequestsMessage } from './tooManyRequestsMessage'
import { allauthEnvelope } from '@isikk/core/allauth'
import { PreconditionRequiredError, createSubmitHooks } from '@isikk/core/hooks'
import { toast } from 'sonner'

// Called per refusal, so it is in the page's language at that moment.
const throttled = tooManyRequestsMessage
export const stale = () => i18next.t('common:staleChanged')

const main = createSubmitHooks(toast, { throttled, stale })

/** Submit hooks for the main API, whose DRF errors (412 included) are the library's default shape. */
export const { useAct, useValidatedFormState, useVersionedFormState } = main

/** A write sent without its etag is this code's mistake, not the network's: it still fails loudly. */
export function throwAMistake(error: unknown): void {
  if (error instanceof PreconditionRequiredError) throw error
}

/** The library's submit, except that a call with no answer at all (offline, timed out, refused by the browser) says it
 *  failed instead of throwing into a click handler, where nobody would see it. `unanswered` may do something about it
 *  first, and answers whether it did. */
export function useAPISubmit() {
  const { isSubmitting, submit } = main.useAPISubmit()
  // One signature for the library's several, which differ only in what the call is handed.
  const send = submit as (...args: Parameters<typeof submit>) => Promise<boolean>
  const guarded = async (
    request: Parameters<typeof submit>[0],
    { unanswered, ...options }: Parameters<typeof submit>[1] & { unanswered?: () => Promise<boolean> }
  ) => {
    try {
      return await send(request, options)
    } catch (error) {
      throwAMistake(error)
      if (await unanswered?.()) return true
      toast.error(options.failure)
      return false
    }
  }
  return { isSubmitting, submit: guarded as typeof submit & typeof guarded }
}

/** The same pair for allauth's headless error shape. */
export const { useAPISubmit: useAuthAPISubmit, useValidatedFormState: useAuthValidatedFormState } = createSubmitHooks(
  toast,
  { envelope: allauthEnvelope, throttled }
)

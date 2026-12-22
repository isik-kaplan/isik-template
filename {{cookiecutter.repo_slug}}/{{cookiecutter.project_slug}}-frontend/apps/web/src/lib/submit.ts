'use client'

import { i18next } from '@/i18n/client'

import { tooManyRequestsMessage } from './tooManyRequestsMessage'
import { allauthEnvelope } from '@isikk/core/allauth'
import { PreconditionRequiredError, createSubmitHooks } from '@isikk/core/hooks'
import { toast } from 'sonner'

// Called per refusal, so it is in the page's language at that moment.
const throttled = tooManyRequestsMessage
const stale = () => i18next.t('common:staleChanged')

const main = createSubmitHooks(toast, { throttled, stale })

/** Submit hooks for the main API, whose DRF errors (412 included) are the library's default shape. */
export const { useValidatedFormState, useVersionedFormState } = main

/** The library's submit, except that a call with no answer at all (offline, timed out, refused by the browser) says it
 *  failed instead of throwing into a click handler, where nobody would see it. */
export function useAPISubmit() {
  const { isSubmitting, submit } = main.useAPISubmit()
  // One signature for the library's several, which differ only in what the call is handed.
  const send = submit as (...args: Parameters<typeof submit>) => Promise<boolean>
  const guarded = async (...args: Parameters<typeof submit>) => {
    try {
      return await send(...args)
    } catch (error) {
      // A write sent without its etag is this code's mistake, not the network's: it still fails loudly.
      if (error instanceof PreconditionRequiredError) throw error
      toast.error(args[1].failure)
      return false
    }
  }
  return { isSubmitting, submit: guarded as typeof submit }
}

/** The same pair for allauth's headless error shape. */
export const { useAPISubmit: useAuthAPISubmit, useValidatedFormState: useAuthValidatedFormState } = createSubmitHooks(
  toast,
  { envelope: allauthEnvelope, throttled }
)

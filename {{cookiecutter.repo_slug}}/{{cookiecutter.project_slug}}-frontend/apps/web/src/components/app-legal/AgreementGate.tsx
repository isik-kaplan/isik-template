'use client'

import type React from 'react'
import { useRef } from 'react'

import { useAgreements } from '@/lib/useAgreements'

import { AgreementQuestion } from './AgreementQuestion'

/** The page, or in its place the legal documents to agree to first. The address stays, so agreeing opens the page they
 *  were going to. */
export function AgreementGate({ children }: { children: React.ReactNode }) {
  const { asking, owed, error, sending, agree } = useAgreements()
  const page = useRef<HTMLDivElement>(null)

  async function goOn() {
    // The pressed button is gone: a screen reader goes on from the top of the page.
    if (await agree()) page.current?.focus()
  }

  return (
    <div ref={page} tabIndex={-1} className="flex flex-1 flex-col outline-none">
      {asking ? <AgreementQuestion owed={owed} error={error} sending={sending} onAgree={goOn} /> : children}
    </div>
  )
}

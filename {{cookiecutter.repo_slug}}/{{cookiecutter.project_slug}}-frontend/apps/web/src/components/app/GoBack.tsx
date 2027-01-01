'use client'

import { useRouter } from 'next/navigation'

import type React from 'react'

import { Button } from '@/components/base/button'

/** Back to the page before, or home where this tab has none. */
export function GoBack({ children }: { children: React.ReactNode }) {
  const router = useRouter()
  return (
    <Button
      type="button"
      variant="outline"
      size="lg"
      onClick={() => (window.history.length > 1 ? router.back() : router.push('/'))}
    >
      {children}
    </Button>
  )
}

'use client'

import { useRouter } from 'next/navigation'

import { useEffect } from 'react'

const EVERY = 3000

/** Reads the page again every few seconds, for what a worker is doing meanwhile. Rendered only while it is, and still
 *  while nobody looks at the tab. */
export function KeepFresh() {
  const router = useRouter()
  useEffect(() => {
    const timer = setInterval(() => {
      if (!document.hidden) router.refresh()
    }, EVERY)
    return () => clearInterval(timer)
  }, [router])
  return null
}

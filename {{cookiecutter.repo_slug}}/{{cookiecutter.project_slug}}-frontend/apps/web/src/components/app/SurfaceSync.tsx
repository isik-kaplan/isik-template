'use client'

import { usePathname } from 'next/navigation'

import { useEffect } from 'react'

import { wearsTheShellsLook } from '@/lib/shellSurface'

/** Keeps <html>'s look in step on client navigation, which doesn't re-render the root layout: the admin's look in the
 *  profile's shell and on the legal pages, the app's elsewhere. The admin host always wears it. */
export function SurfaceSync({ admin }: { admin: boolean }) {
  const pathname = usePathname()
  useEffect(() => {
    if (admin || wearsTheShellsLook(pathname)) document.documentElement.dataset.surface = 'admin'
    else delete document.documentElement.dataset.surface
  }, [admin, pathname])
  return null
}

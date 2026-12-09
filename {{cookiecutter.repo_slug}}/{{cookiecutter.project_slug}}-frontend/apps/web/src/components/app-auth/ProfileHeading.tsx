'use client'

import { usePathname } from 'next/navigation'

import { PageTitle } from '@/components/app/PageTitle'

/** A profile page's heading, named for the section the address is in - the layout above it cannot read the path.
 *  Pages beyond /profile, such as /webhooks, title themselves. */
export function ProfileHeading({ sections }: { sections: { href: string; label: string; description?: string }[] }) {
  const pathname = usePathname()
  const section = sections.find(
    ({ href }) => href.startsWith('/profile/') && (pathname === href || pathname.startsWith(`${href}/`))
  )
  return section ? <PageTitle description={section.description}>{section.label}</PageTitle> : null
}

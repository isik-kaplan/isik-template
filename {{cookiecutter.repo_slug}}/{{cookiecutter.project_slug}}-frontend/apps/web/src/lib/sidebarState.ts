import { cookies } from 'next/headers'

import { SIDEBAR_COOKIE_NAME } from '@/lib/sidebarCookie'

// Read here rather than in the provider that writes it: a client read would render expanded, then collapse on
// hydration.
const left = async () => ((await cookies()).get(SIDEBAR_COOKIE_NAME)?.value ?? '').split(',')

/** Open unless the cookie says otherwise. */
export async function sidebarOpenHere(): Promise<boolean> {
  return (await left())[0] !== 'false'
}

/** The groups somebody folded away, by name. */
export async function sidebarFoldedHere(): Promise<string[]> {
  return (await left()).slice(1)
}

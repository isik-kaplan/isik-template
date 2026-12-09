import { cookies } from 'next/headers'

import { SIDEBAR_COOKIE_NAME } from '@/components/base/sidebar'

// Read here rather than in the provider that writes it: a client read would render expanded, then collapse on
// hydration. Open unless the cookie says otherwise.
export async function sidebarOpenHere(): Promise<boolean> {
  return (await cookies()).get(SIDEBAR_COOKIE_NAME)?.value !== 'false'
}

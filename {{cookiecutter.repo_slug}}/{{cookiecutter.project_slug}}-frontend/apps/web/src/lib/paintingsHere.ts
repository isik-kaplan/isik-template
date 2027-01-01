import { cookies } from 'next/headers'

import { PAINTINGS_COOKIE_NAME, type Paintings, readPaintings } from '@/lib/paintings'

/** What this browser was told to paint, so the first draw already has it. */
export async function paintingsHere(): Promise<Paintings> {
  return readPaintings((await cookies()).get(PAINTINGS_COOKIE_NAME)?.value)
}

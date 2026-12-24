import { headers } from 'next/headers'

import { siblingOrigin } from './hosts'
import { requestOrigin } from './requestOrigin'

/** Where the browser loads a photo the API names by its path; undefined for none. */
export async function photoUrl(photo: string | null | undefined): Promise<string | undefined> {
  return photo ? `${siblingOrigin(requestOrigin(await headers()), 'api')}${photo}` : undefined
}

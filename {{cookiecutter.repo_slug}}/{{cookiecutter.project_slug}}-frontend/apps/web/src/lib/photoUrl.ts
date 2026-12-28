import { headers } from 'next/headers'

import { siblingOrigin } from './hosts'
import { requestOrigin } from './requestOrigin'

type Photo = string | null | undefined

/** Where the browser loads photos the API names by their path; undefined for none. */
export async function photoUrls(): Promise<(photo: Photo) => string | undefined> {
  const api = siblingOrigin(requestOrigin(await headers()), 'api')
  return (photo) => (photo ? `${api}${photo}` : undefined)
}

/** The same for one of them. */
export const photoUrl = async (photo: Photo) => (photo ? (await photoUrls())(photo) : undefined)

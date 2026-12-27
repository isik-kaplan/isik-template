import { headers } from 'next/headers'

import { siblingOrigin } from './hosts'
import { requestOrigin } from './requestOrigin'

/** Where the browser downloads a task run's file, by the run's id. */
export async function runFiles(): Promise<(id: string) => string> {
  const api = siblingOrigin(requestOrigin(await headers()), 'api')
  return (id) => `${api}/v0/task-runs/${id}/download/`
}

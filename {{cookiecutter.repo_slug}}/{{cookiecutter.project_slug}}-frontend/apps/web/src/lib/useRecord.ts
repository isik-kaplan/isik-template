'use client'

import type { Api } from '@{{ cookiecutter.repo_slug }}/api'

import { type Data, type Result, type Sent, usePageAct } from './usePageAct'
import type { Versioned } from '@isikk/core'
import type { ActHeaders } from '@isikk/core/hooks'

type Kind<Changes, Made extends Result> = {
  /** What its acts are named by: `<name>:save` and `<name>:delete`. */
  name: string
  path: string
  create: (api: Api, changes: Changes, sent: Sent) => Promise<Made>
  update: (api: Api, id: string, changes: Changes, sent: Sent<ActHeaders & Versioned>) => Promise<Result>
  remove: (api: Api, id: string, sent: Sent<ActHeaders & Versioned>) => Promise<Result>
  said: { saved: string; saveError: string; deleted: string; deleteError: string }
  /** Where a new one leads, when not back to the list. */
  made?: (data: Data<Made>) => string
}

/** What a form does with a row: makes it, or changes and deletes `row` against the version it was opened on. */
export function useRecord<Changes, Made extends Result>(
  row: { id: string } | undefined,
  etag: string | null,
  { name, path, create, update, remove, said, made }: Kind<Changes, Made>
) {
  type Asked = { changes: Changes; version: string | null }
  const saving = usePageAct(
    `${name}:save`,
    (api, { changes }: Asked, sent): Promise<Result> =>
      row ? update(api, row.id, changes, sent) : create(api, changes, sent),
    {
      version: ({ version }) => version,
      said: () => ({ done: said.saved, failed: said.saveError }),
      leaves: !row,
      next: (_, data) => (row ? undefined : (made?.(data as Data<Made>) ?? path)),
    }
  )
  const deleting = usePageAct(
    `${name}:delete`,
    (api, { id }: { id: string; version: string | null }, sent) => remove(api, id, sent),
    {
      version: ({ version }) => version,
      said: () => ({ done: said.deleted, failed: said.deleteError }),
      leaves: true,
      next: () => path,
    }
  )
  return {
    isBusy: saving.isRunning || deleting.isRunning,
    save: (changes: Changes) => saving.run({ changes, version: row ? etag : null }),
    /** Only for one that exists. */
    remove: row && (() => deleting.run({ id: row.id, version: etag })),
  }
}

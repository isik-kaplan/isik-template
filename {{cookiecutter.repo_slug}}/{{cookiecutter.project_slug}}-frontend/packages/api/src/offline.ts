import type { components } from './schema'
import DOCUMENT from './sync.json'
import { type QueuedModel, type SyncEngine, type SyncEngineOptions, openSyncEngine } from '@isikk/core/sync'

/** What a device keeps, each table by the name its model syncs under. sync.json holds their `x-sync` from the API
 *  document, and check-sync.mjs keeps both to it. */
export type DeviceTables = {
  inbox: components['schemas']['InboxItem']
  profile: components['schemas']['Profile']
}

/** What staff may change offline without a copy of the rows: an edit waits here until it is sent. A model of your own
 *  goes here and in QUEUED. */
export type StaffEdits = {
  users: components['schemas']['ManagedUser']
{%- if cookiecutter.legal_documents != "excluded" %}
  'document-versions': components['schemas']['DocumentVersion']
  'document-texts': components['schemas']['DocumentText']
{%- endif %}
}

const QUEUED: Record<keyof StaffEdits, QueuedModel> = {
  // Labels come back in the labels' own order, not the one they were sent in.
  users: { path: '/v0/users/', unordered: ['labels'] },
{%- if cookiecutter.legal_documents != "excluded" %}
  'document-versions': { path: '/v0/document-versions/' },
  'document-texts': { path: '/v0/document-texts/' },
{%- endif %}
}

export type DeviceCopy = SyncEngine<DeviceTables, StaffEdits>

/** What each app brings: its store, its person, its way to the API and to hearing it is back in front. */
export type DeviceCopyOptions = Pick<SyncEngineOptions, 'adapter' | 'user' | 'baseUrl' | 'fetch' | 'foreground'>

// Read here and somewhere else: whoever was first, it is read, so there is nothing to ask.
async function settleReadTwice(copy: DeviceCopy): Promise<void> {
  for (const { seq, model, conflict } of await copy.pendingEntries({ state: 'conflict' })) {
    if (model === 'inbox' && conflict?.current.read_at) await copy.takeTheirs(seq)
  }
}

/** Opens this person's copy on the device. `start()` it to keep it current. */
export async function openDeviceCopy(options: DeviceCopyOptions): Promise<DeviceCopy> {
  const copy = await openSyncEngine<DeviceTables, StaffEdits>({
    document: DOCUMENT,
    queued: QUEUED,
    syncPath: '/v0/sync',
    debounce: 500,
    interval: 60_000,
    backoff: { base: 2_000, max: 300_000 },
    ...options,
  })
  await settleReadTwice(copy)
  // Refused once the copy is closed: the next open settles what is left.
  copy.subscribe(({ outbox }) => {
    if (outbox) settleReadTwice(copy).catch(() => undefined)
  })
  return copy
}

const DAY = 24 * 60 * 60 * 1000

/** Whether a copy last brought up to date at `syncedAt` is older than the `days` a device may keep one. */
export function isPastKeeping(syncedAt: number | null, days: number, now = Date.now()): boolean {
  return syncedAt !== null && now - syncedAt > days * DAY
}

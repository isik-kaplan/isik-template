import type { Translate } from '@/i18n/config'

import { detailOf, messagesOf, toFormErrors } from '@{{ cookiecutter.repo_slug }}/api'

import type { DeadLetter, Entry } from '@isikk/core/sync'

/** What a waiting change is to its person: staff's edits bring their own words. A synced model of your own gets its line here; without one its name shows. */
export function changeTitle({ model, label }: Pick<Entry, 'model' | 'label'>, t: Translate): string {
  if (label) return label
  if (model === 'inbox') return t('auth:offlineChangeRead')
  if (model === 'profile') return t('auth:offlineChangeProfile')
  return model
}

function fieldLabel(field: string, t: Translate): string {
  if (field === 'first_name') return t('auth:nameFirstNameLabel')
  if (field === 'last_name') return t('auth:nameLastNameLabel')
  if (field === 'username') return t('auth:nameUsernameLabel')
{%- if cookiecutter.legal_documents != "excluded" %}
  if (field === 'body') return t('auth:offlineFieldText')
  if (field === 'note') return t('auth:documentsNoteLabel')
  if (field === 'effective_at') return t('auth:offlineFieldEffectiveAt')
  if (field === 'requires_reacceptance') return t('auth:documentsReacceptanceField')
{%- endif %}
  return field
}

export type ChangedField = { field: string; label: string; mine: string; theirs: string }

/** The words of a value: a rich text's own, a moment as this browser writes one. */
function shown(value: unknown, field: string, t: Translate): string {
  if (value === null || value === undefined) return ''
  if (typeof value === 'boolean') return value ? t('auth:offlineYes') : t('auth:offlineNo')
  if (field.endsWith('_at')) return new Date(String(value)).toLocaleString()
  if (typeof value === 'object') return wordsOf(value)
  return String(value)
}

function wordsOf(node: object): string {
  const { text, doc, content = [] } = node as { text?: string; doc?: object; content?: object[] }
  return (text ?? [...(doc ? [doc] : []), ...content].map(wordsOf).join(' ')).trim()
}

const EXCERPT = 200

/** Both cut to where they part: the start of two long texts is mostly the same. */
function excerpts(mine: string, theirs: string): [string, string] {
  const parts = [...mine].findIndex((letter, index) => letter !== theirs[index])
  const from = mine.length > EXCERPT || theirs.length > EXCERPT ? Math.max(0, parts - 40) : 0
  const cut = (words: string) =>
    `${from > 0 ? '…' : ''}${words.slice(from, from + EXCERPT)}${words.length > from + EXCERPT ? '…' : ''}`
  return [cut(mine), cut(theirs)]
}

// Named by the change itself, or saying nothing worth reading: whose labels, and the moment something was read.
const UNSAID = ['read_at', 'labels']

/** The fields a change writes, each beside what the server holds where the two disagree. */
export function changedFields({ body = {}, conflict }: Pick<Entry, 'body' | 'conflict'>, t: Translate): ChangedField[] {
  return Object.entries(body)
    .filter(([field]) => !UNSAID.includes(field))
    .map(([field, value]) => {
      const [mine, theirs] = excerpts(shown(value, field, t), shown(conflict?.current[field], field, t))
      return { field, label: fieldLabel(field, t), mine, theirs }
    })
}

/** Where the row a change is of can be seen as it is now, for the ones with a page of their own. */
export function pageOf({ model, id }: Pick<Entry, 'model' | 'id'>): string | null {
  if (model === 'users') return `/people/${id}`
{%- if cookiecutter.legal_documents != "excluded" %}
  if (model === 'document-versions') return `/documents/${id}`
{%- endif %}
  return null
}

/** Why the server didn't take a change, in its own words where it gave any. */
export function refusalOf({ reason, errors }: Pick<DeadLetter, 'reason' | 'errors'>, t: Translate): string {
  if (reason === 'deleted') return t('auth:offlineRefusedDeleted')
  return detailOf(errors) ?? messagesOf(toFormErrors(errors)) ?? t('auth:offlineRefused')
}

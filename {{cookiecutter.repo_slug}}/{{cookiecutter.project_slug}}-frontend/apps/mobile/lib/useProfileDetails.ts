import { useCallback, useEffect, useState } from 'react'

import { getApi } from '@/lib/api'
import { type SUPPORTED_LANGUAGES, setLanguage, useTranslation } from '@/lib/i18n'
import { type NameField, editableNames } from '@/lib/names'
{%- if cookiecutter.offline != "excluded" %}
import { hadNoAnswer, keepCopy } from '@/lib/offline'
import { useOnDevice } from '@/lib/useOnDevice'
{%- endif %}

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

import { anyVersion, etagOf, freshIdempotencyKey, ifMatch, isPreconditionFailed } from '@isikk/core'
import { useIsMounted } from '@isikk/core/hooks'

type Me = ApiType<'User'>
{%- if cookiecutter.offline != "excluded" %}
type Person = Pick<Me, 'id' | 'email' | NameField>
{%- endif %}
type Names = Record<NameField, string>
type Language = (typeof SUPPORTED_LANGUAGES)[number]

export const namesOf = (me: {% if cookiecutter.offline != "excluded" %}Person{% else %}Me{% endif %}): Names => ({
  first_name: me.first_name ?? '',
  last_name: me.last_name ?? '',
  username: me.username ?? '',
})

/** The account's details: reading them, and changing the names and the language. */
export function useProfileDetails() {
  const { t } = useTranslation()
  const [me, setMe] = useState<Me | undefined>()
  // The read's version: a save made from an older copy is refused, so another device's change isn't overwritten.
  const [etag, setEtag] = useState<string | null>(null)
  const [names, setNames] = useState<Names | undefined>()
  const [error, setError] = useState<string | undefined>()
  const [saving, setSaving] = useState(false)
  const isMounted = useIsMounted()
{%- if cookiecutter.offline != "excluded" %}
  const { leads, lead, data: profiles, waiting, change } = useOnDevice('profile', (copy) => copy.query('profile'))
  const person: Person | undefined = leads ? profiles?.[0] : me
{%- else %}
  const person = me
{%- endif %}

  const read = useCallback(async () => {
    const { data, response } = await getApi().me()
{%- if cookiecutter.offline != "excluded" %}
    if (!isMounted()) return
    if (hadNoAnswer(response)) lead(true)
    if (!data) return
{%- else %}
    if (!isMounted() || !data) return
{%- endif %}
    setMe(data)
    setEtag(etagOf(response))
  }, [isMounted{% if cookiecutter.offline != "excluded" %}, lead{% endif %}])

  useEffect(() => {
    void read()
  }, [read])

  async function save({% if cookiecutter.offline != "excluded" %}
    asked: Partial<Names> & { language?: Language },
    version: string | null,
    keep?: () => Promise<boolean>
  {% else %}change: Partial<Names> & { language?: Language }, version: string | null{% endif %}): Promise<boolean> {
    setError(undefined)
    setSaving(true)
    const { data, response } = await getApi().updateMe({% if cookiecutter.offline != "excluded" %}asked{% else %}change{% endif %}, {
      ...(version ? ifMatch(version) : anyVersion()),
      ...freshIdempotencyKey(),
    })
    if (!isMounted()) return false
    setSaving(false)
    if (data) {
      setMe(data)
      setEtag(etagOf(response))
      return true
    }
{%- if cookiecutter.offline != "excluded" %}
    if (hadNoAnswer(response) && (await keep?.())) return true
{%- endif %}
    // Changed elsewhere since it was read: shown afresh, to change again from there.
    if (isPreconditionFailed(response)) {
      setError(t('profileDetailsChangedElsewhere'))
      await read()
      return false
    }
    setError(t('profileDetailsSaveError'))
    return false
  }
{% if cookiecutter.offline != "excluded" %}
  /** Only the names that differ: one changed elsewhere meanwhile is then not asked about for nothing. */
  async function keepNames(of: Person, asked: Partial<Names>): Promise<boolean> {
    const before = namesOf(of)
    const changed = Object.fromEntries(
      Object.entries(asked).filter(([name, value]) => value !== before[name as NameField])
    )
    return Object.keys(changed).length === 0 || change(of.id, changed)
  }

  async function saveNames(of: Person, values: Names) {
    const asked = Object.fromEntries(editableNames(of).map((name) => [name, values[name]]))
    const keep = () => keepNames(of, asked)
    if (await (leads ? keep() : save(asked, etag, keep))) setNames(undefined)
    else if (leads) setError(t('profileDetailsSaveError'))
  }
{%- else %}
  async function saveNames(of: Me, values: Names) {
    const shown = editableNames(of)
    if (await save(Object.fromEntries(shown.map((name) => [name, values[name]])), etag)) setNames(undefined)
  }
{%- endif %}

  // Any version: this writes the language alone, so there is nothing of anybody else's to overwrite.
  async function chooseLanguage(language: Language) {
{%- if cookiecutter.offline != "excluded" %}
    if (!(await save({ language }, null))) return
    setLanguage(language)
    // The copy holds the inbox in the former language.
    void keepCopy().catch(() => undefined)
{%- else %}
    if (await save({ language }, null)) setLanguage(language)
{%- endif %}
  }

  return {
    me,
    etag,
    person,
{%- if cookiecutter.offline != "excluded" %}
    leads,
    waiting,
{%- endif %}
    /** What is typed while the names are being changed. */
    names,
    setNames,
    error,
    saving,
    saveNames,
    chooseLanguage,
{%- if cookiecutter.profile_photo != "excluded" %}
    photoSaved: (saved: Me, version: string | null) => {
      setMe(saved)
      setEtag(version)
    },
{%- endif %}
  }
}

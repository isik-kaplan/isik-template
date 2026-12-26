'use client'

import { useState } from 'react'
import type React from 'react'

import { NameFields, changedNames, nameSchema } from '@/components/app-auth/NameFields'
import { SettingsPanel, SettingsPanelBody } from '@/components/app/SettingsPanel'
import { Button } from '@/components/base/button'

import { useClientTranslation } from '@/i18n/client'
import { type NameField, editableNames } from '@/lib/names'

import type { DeviceCopy, DeviceTables } from '@{{ cookiecutter.repo_slug }}/api/offline'

import { useLiveQuery } from '@isikk/core/sync/react'
import { z } from 'zod'

function NamesForm({ copy, profile }: { copy: DeviceCopy; profile: DeviceTables['profile'] }) {
  const { t } = useClientTranslation(['auth'])
  // Only what was typed: a name that changes underneath shows, unless this one is being changed too.
  const [typed, setTyped] = useState<Partial<Record<NameField, string>>>({})
  const [errors, setErrors] = useState<Partial<Record<NameField, string[]>>>({})
  const shown = editableNames(profile)
  const values = {
    first_name: profile.first_name ?? '',
    last_name: profile.last_name ?? '',
    username: profile.username ?? '',
    ...typed,
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    const read = z.object(nameSchema(t)).safeParse(values)
    if (!read.success) {
      setErrors(z.flattenError(read.error).fieldErrors)
      return
    }
    setErrors({})
    await copy.update('profile', profile.id, changedNames(read.data, profile, shown))
    setTyped({})
  }

  return (
    <form method="post" onSubmit={handleSubmit} className="flex flex-col gap-4">
      <NameFields
        shown={shown}
        values={values}
        errors={errors}
        onChange={(name) => (event) => setTyped({ ...typed, [name]: event.target.value })}
      />
      <Button
        type="submit"
        className="self-end"
        disabled={Object.keys(changedNames(values, profile, shown)).length === 0}
      >
        {t('auth:offlineSave')}
      </Button>
    </form>
  )
}

/** The person's own names, from the device and changed there first. */
export function OfflineProfile({ copy }: { copy: DeviceCopy }) {
  const { t } = useClientTranslation(['auth'])
  const { data: [profile] = [] } = useLiveQuery(
    copy,
    (held) => held.query('profile', { index: ['created_at'], limit: 1 }),
    [],
    { models: ['profile'] }
  )
  if (!profile || editableNames(profile).length === 0) return null
  return (
    <SettingsPanel title={t('auth:profileDetailsPanelTitle')}>
      <SettingsPanelBody>
        <NamesForm copy={copy} profile={profile} />
      </SettingsPanelBody>
    </SettingsPanel>
  )
}

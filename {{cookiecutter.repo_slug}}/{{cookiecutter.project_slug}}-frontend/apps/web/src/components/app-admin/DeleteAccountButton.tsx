'use client'

import { act } from '@/components/app/act'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

type Asked = { person: { id: string; name: string }; mode: ApiType<'DeletionMode'> }

/** Deletes this person's account now, erased or anonymized as the backend is set to, after saying which. */
export const DeleteAccountButton = act({
  name: 'account:delete',
  variant: 'destructive',
  destructive: true,
  call: (api, { person }: Asked, { key }) => api.deleteAccountOf(person.id, key),
  words: (t, { person: { name }, mode }) => ({
    label: t('auth:personDelete'),
    ask: {
      title: t('auth:personDeleteTitle', { name }),
      hint: mode === 'anonymize' ? t('auth:personDeleteAnonymizes') : t('auth:personDeleteErases'),
      confirm: t('auth:personDeleteConfirm'),
    },
    done: t('auth:personDeleteDone', { name }),
    failed: t('auth:personDeleteError'),
  }),
  next: () => '/people',
})

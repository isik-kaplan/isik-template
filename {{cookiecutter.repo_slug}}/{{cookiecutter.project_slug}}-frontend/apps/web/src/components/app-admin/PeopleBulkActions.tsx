'use client'

import { bulkActs } from '@/components/app/act'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

/** Letting the picked people sign in or stopping them, resetting their two-factor authentication, and deleting their
 *  accounts when `deletion` says how; each for every one or, refused for one, none. */
export const PeopleBulkActions = bulkActs<{ deletion?: ApiType<'DeletionMode'> }>([
  {
    name: 'people:deactivate-picked',
    destructive: true,
    call: (api, ids, { key }) => api.setPeopleActive(ids, false, key),
    words: (t) => ({
      label: t('auth:peopleDeactivate'),
      title: t('auth:peopleDeactivateTitle'),
      hint: t('auth:peopleDeactivateHint'),
      done: t('auth:peopleDeactivated'),
      failed: t('auth:peopleBulkError'),
    }),
  },
  {
    name: 'people:activate-picked',
    call: (api, ids, { key }) => api.setPeopleActive(ids, true, key),
    words: (t) => ({
      label: t('auth:peopleActivate'),
      title: t('auth:peopleActivateTitle'),
      hint: t('auth:peopleActivateHint'),
      done: t('auth:peopleActivated'),
      failed: t('auth:peopleBulkError'),
    }),
  },
  {
    name: 'people:reset-second-factors-picked',
    destructive: true,
    call: (api, ids, { key }) => api.resetSecondFactors(ids, key),
    words: (t) => ({
      label: t('auth:secondFactorReset'),
      title: t('auth:peopleSecondFactorsResetTitle'),
      hint: t('auth:peopleSecondFactorsResetHint'),
      done: t('auth:peopleSecondFactorsReset'),
      failed: t('auth:peopleBulkError'),
    }),
  },
  {
    name: 'people:delete-picked',
    destructive: true,
    may: ({ deletion }) => !!deletion,
    call: (api, ids, { key }) => api.deleteAccountsOf(ids, key),
    words: (t, { deletion }) => ({
      label: t('auth:peopleDelete'),
      title: t('auth:peopleDeleteTitle'),
      hint: deletion === 'anonymize' ? t('auth:peopleDeleteAnonymizes') : t('auth:peopleDeleteErases'),
      done: t('auth:peopleDeleted'),
      failed: t('auth:peopleBulkError'),
    }),
  },
])

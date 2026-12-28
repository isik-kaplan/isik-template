'use client'

import { act } from '@/components/app/act'

/** Takes down this person's photo, for whoever manages accounts. Under the page's version, so one they changed
 *  since is looked at first: the page is then shown afresh. */
export const RemovePersonPhotoButton = act({
  name: 'photos:remove',
  destructive: true,
  call: (api, { person }: { person: { id: string; name: string }; etag: string }, { headers }) =>
    api.removePhotoOf(person.id, headers),
  version: ({ etag }) => etag,
  words: (t, { person: { name } }) => ({
    label: t('auth:personPhotoRemove'),
    ask: {
      title: t('auth:personPhotoRemoveTitle', { name }),
      hint: t('auth:personPhotoRemoveExplained'),
      confirm: t('auth:personPhotoRemoveConfirm'),
    },
    done: t('auth:personPhotoRemoved', { name }),
    failed: t('auth:personPhotoRemoveError'),
    changed: t('auth:personPhotoChanged'),
  }),
})

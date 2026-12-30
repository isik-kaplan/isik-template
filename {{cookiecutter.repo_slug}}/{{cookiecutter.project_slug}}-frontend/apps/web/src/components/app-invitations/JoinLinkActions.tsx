'use client'

import { act } from '@/components/app/act'

type Link = { id: string; gone?: string }

const RevokeLink = act({
  name: 'join-links:revoke',
  call: (api, { id }: Link, { headers }) => api.revokeJoinLink(id, headers),
  destructive: true,
  version: () => '*',
  words: (t) => ({
    label: t('auth:joinLinkRevoke'),
    ask: { title: t('auth:joinLinkRevokeTitle'), hint: t('auth:joinLinkRevokeHint') },
    done: t('auth:joinLinkRevoked'),
    failed: t('auth:joinLinkRevokeError'),
  }),
})

const DeleteLink = act({
  name: 'join-links:delete',
  variant: 'destructive',
  call: (api, { id }: Link, { headers }) => api.deleteJoinLink(id, headers),
  destructive: true,
  version: () => '*',
  words: (t) => ({
    label: t('auth:joinLinkDelete'),
    ask: { title: t('auth:joinLinkDeleteTitle'), hint: t('auth:joinLinkDeleteHint') },
    done: t('auth:joinLinkDeleted'),
    failed: t('auth:joinLinkDeleteError'),
  }),
  next: ({ gone }) => gone,
})

/** Revokes a link for good; one nobody has used yet may be deleted instead, leaving for `gone` if given: its own
 *  page, read again, would find nothing. */
export function JoinLinkActions({ used, revoked, ...link }: Link & { used: boolean; revoked: boolean }) {
  return (
    <div className="flex justify-end gap-2">
      {!revoked && <RevokeLink {...link} />}
      {!used && <DeleteLink {...link} />}
    </div>
  )
}

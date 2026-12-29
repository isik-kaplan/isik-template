import { headers } from 'next/headers'

import { AttachmentLink } from '@/components/app-admin/AttachmentLink'
import type { Fields } from '@/components/app-admin/pages/fields'
import { resource } from '@/components/app-admin/pages/resource'

import type { Translate } from '@/i18n/config'
import { maySeeAttachments } from '@/lib/access'
import { fileSize } from '@/lib/attachments'
import { siblingOrigin } from '@/lib/hosts'
import { requestOrigin } from '@/lib/requestOrigin'
import { HERE } from '@/lib/when'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

export const attachments = resource({
  list: 'attachments',
  one: (api, id) => api.attachment(id),
  path: '/attachments',
  see: maySeeAttachments,
  named: (attachment) => attachment.name,
  words: (t) => ({
    title: t('auth:attachmentsTitle'),
    hint: t('auth:attachmentsHint'),
    empty: t('auth:attachmentsEmpty'),
    noMatches: t('auth:attachmentsNoMatches'),
    back: t('auth:attachmentsBack'),
  }),
})

type Attachment = ApiType<'Attachment'>

/** Where files are served from. */
export const filesOrigin = async () => siblingOrigin(requestOrigin(await headers()), 'api')

/** Since when nothing shows it, or that something does. */
export const inUse = ({ unused_since }: Attachment, at: Fields<Attachment>['on'], t: Translate) =>
  unused_since ? at(unused_since, t('auth:attachmentsUnusedSince', { when: HERE })) : t('auth:attachmentsInUse')

/** What every list of files says of each. */
export const fileFields = (show: Fields<Attachment>, t: Translate, language: string, files: string) => ({
  file: {
    label: t('auth:attachmentsColumnFile'),
    cell: (attachment: Attachment) => <AttachmentLink attachment={attachment} files={files} />,
  },
  type: show.note('content_type', t('auth:attachmentsColumnType')),
  size: show.text(({ size }) => fileSize(size, language), t('auth:attachmentsColumnSize')),
  use: show.text((attachment) => inUse(attachment, show.on, t), t('auth:attachmentsColumnUse')),
})

import { AttachmentsBulkActions } from '@/components/app-admin/AttachmentsBulkActions'
import { UploadAttachmentButton } from '@/components/app-admin/UploadAttachmentButton'
import { listPage } from '@/components/app-admin/pages/listPage'
import { Badge } from '@/components/base/badge'

import { mayManageAttachments } from '@/lib/access'
import { attachmentFilters } from '@/lib/attachments'

import { attachments, fileFields, filesOrigin } from './resource'

/** Every attached file, for staff: in which libraries, how large, whether anything shows it; holders of the
 *  attachments permission upload more. */
export default listPage(attachments, {
  load: async ({ api }) => ({ libraries: (await api.attachmentLibraries()).data ?? [], files: await filesOrigin() }),
  actions: ({ me, more }) => mayManageAttachments(me) && <UploadAttachmentButton libraries={more.libraries} />,
  filters: (by, { t, more }) => [
    by.one({
      name: 'library',
      label: t('auth:attachmentsLibraryFilter'),
      anyLabel: t('auth:attachmentsFilterAny'),
      options: more.libraries.map(({ key, label }) => ({ value: key, label })),
    }),
    ...attachmentFilters(t),
  ],
  fields: (show, { t, language, more }) => {
    const { file, type, size, use } = fileFields(show, t, language, more.files)
    const labelOf = (key: string) => more.libraries.find((library) => library.key === key)?.label ?? key
    return [
      file,
      {
        label: t('auth:attachmentsColumnLibraries'),
        cell: ({ libraries }) => (
          <span className="flex flex-wrap gap-1">
            {libraries.map((key) => (
              <Badge key={key} variant="outline">
                {labelOf(key)}
              </Badge>
            ))}
          </span>
        ),
      },
      type,
      size,
      use,
    ]
  },
  // Only a file nothing shows can be deleted, so only those are picked.
  bulk: {
    may: mayManageAttachments,
    only: ({ unused_since }) => unused_since !== null,
    acts: () => <AttachmentsBulkActions />,
  },
})

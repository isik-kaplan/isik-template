import { detailPage } from '@/components/app-admin/pages/detailPage'
import { listing } from '@/components/app-admin/pages/listing'
import { rowsOf } from '@/components/app-admin/pages/resource'

import { attachmentFilters, libraryRules } from '@/lib/attachments'

import { fileFields, filesOrigin } from '../../attachments/resource'
import { libraries } from '../resource'

const files = rowsOf({
  list: 'attachments',
  words: (t) => ({
    title: t('auth:libraryFilesTitle'),
    empty: t('auth:attachmentsEmpty'),
    noMatches: t('auth:attachmentsNoMatches'),
  }),
})

/** One declared library, for staff: its rules, and the files in it a page at a time. */
export default detailPage(libraries, {
  load: filesOrigin,
  fields: (show, { t, language, row }) => {
    const rules = libraryRules(row, t, language)
    return [
      show.code('key', t('auth:libraryKey')),
      show.text(() => rules.types, t('auth:librariesColumnTakes')),
      show.text(() => rules.size, t('auth:libraryLargestFile')),
      show.text(() => rules.sweep, t('auth:librariesColumnSweep')),
      show.code(() => rules.adds, t('auth:librariesColumnAdds')),
      show.text(() => rules.holds, t('auth:librariesColumnHolds')),
    ]
  },
  children: async (page) => {
    const { body } = await listing(
      files,
      page,
      {
        filters: (_by, { t }) => attachmentFilters(t),
        fields: (show, { t, language, more: origin }) => Object.values(fileFields(show, t, language, origin)),
      },
      { where: { library: page.id } }
    )
    return body
  },
})

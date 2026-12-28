import { AdminPage } from '@/components/app-admin/AdminPage'
import { RowTable } from '@/components/app-admin/pages/RowTable'
import { fieldsFor } from '@/components/app-admin/pages/fields'
import { visit } from '@/components/app-admin/pages/visit'
import { TablePanel } from '@/components/app/TablePanel'

import { libraryRules } from '@/lib/attachments'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

import { libraries } from './resource'

/** The attachment libraries declared in code, for staff: their rules, and what each holds now. */
export default async function LibrariesPage() {
  const { api, t, language } = await visit(libraries.see)
  const { data } = await api.attachmentLibraries()
  const show = fieldsFor<ApiType<'AttachmentLibrary'>>(language, ({ key }) => `/libraries/${encodeURIComponent(key)}`)
  const rows = (data ?? []).map((library) => ({ ...library, rules: libraryRules(library, t, language) }))

  return (
    <AdminPage title={t('auth:librariesTitle')} description={t('auth:librariesHint')}>
      <TablePanel title={t('auth:librariesTitle')}>
        <RowTable
          rows={rows}
          keyOf={(library) => library.key}
          empty={t('auth:librariesEmpty')}
          fields={[
            show.own('label', t('auth:librariesColumnLibrary'), {
              wrap: false,
              under: ({ key }) => <span className="font-mono text-2xs text-muted-foreground">{key}</span>,
            }),
            {
              label: t('auth:librariesColumnTakes'),
              className: 'whitespace-normal',
              cell: ({ rules }) => (
                <span className="flex flex-col gap-0.5">
                  <span>{rules.types}</span>
                  <span className="text-muted-foreground">{rules.size}</span>
                </span>
              ),
            },
            { label: t('auth:librariesColumnSweep'), cell: ({ rules }) => rules.sweep },
            {
              label: t('auth:librariesColumnAdds'),
              className: 'font-mono text-2xs',
              cell: ({ rules }) => rules.adds,
            },
            { label: t('auth:librariesColumnHolds'), cell: ({ rules }) => rules.holds },
          ]}
          t={t}
        />
      </TablePanel>
    </AdminPage>
  )
}

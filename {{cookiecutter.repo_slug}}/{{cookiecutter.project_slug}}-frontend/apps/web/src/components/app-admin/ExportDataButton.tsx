'use client'

import { act } from '@/components/app/act'

/** Has a copy of this person's data prepared for them, after saying who gets it. */
export const ExportDataButton = act({
  name: 'data-export:ask-for',
  call: (api, { person }: { person: { id: string; name: string } }, { key }) =>
    api.requestDataExportFor(person.id, key),
  words: (t, { person: { name } }) => ({
    label: t('auth:personExport'),
    ask: {
      title: t('auth:personExportTitle', { name }),
      hint: t('auth:personExportExplained'),
      confirm: t('auth:personExportConfirm'),
    },
    done: t('auth:personExportDone', { name }),
    failed: t('auth:personExportError'),
    refused: { 409: t('auth:personExportNotNow') },
  }),
})

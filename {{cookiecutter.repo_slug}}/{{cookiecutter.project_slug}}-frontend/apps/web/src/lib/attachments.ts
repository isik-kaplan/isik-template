import { type FilterSpec, filtersFor } from '@/components/app/Filters/filterSpec'

import type { Translate } from '@/i18n/config'

import type { ApiQuery, ApiType } from '@{{ cookiecutter.repo_slug }}/api'

export type AttachmentsQuery = NonNullable<ApiQuery<'/v0/attachments/'>>

/** A file's size in the reader's language, in the largest unit that keeps it above one: 512 B, 1.4 MB. */
export function fileSize(bytes: number, language: string): string {
  const units = ['byte', 'kilobyte', 'megabyte', 'gigabyte'] as const
  const step = Math.min(units.length - 1, bytes > 0 ? Math.floor(Math.log(bytes) / Math.log(1024)) : 0)
  return new Intl.NumberFormat(language, {
    style: 'unit',
    unit: units[step],
    unitDisplay: step === 0 ? 'narrow' : 'short',
    maximumFractionDigits: step === 0 ? 0 : 1,
  }).format(bytes / 1024 ** step)
}

/** Whether a content type is one a browser draws as a picture, so a preview is worth showing. */
export function isImage(contentType: string): boolean {
  return contentType.startsWith('image/')
}

/** What a listing of files is narrowed by, whichever library they are in. */
export function attachmentFilters(t: Translate): FilterSpec<AttachmentsQuery>[] {
  return [
    filtersFor<AttachmentsQuery>().one({
      name: 'content_type',
      label: t('auth:attachmentsTypeFilter'),
      anyLabel: t('auth:attachmentsFilterAny'),
      options: [{ value: 'image/*', label: t('auth:attachmentsTypeImages') }],
    }),
    filtersFor<AttachmentsQuery>().boolean({
      name: 'unused',
      label: t('auth:attachmentsUseFilter'),
      anyLabel: t('auth:attachmentsFilterAny'),
      yes: t('auth:attachmentsUnused'),
      no: t('auth:attachmentsInUse'),
    }),
  ]
}

/** A library's rules in words: the types and size it takes, what becomes of its unused files, and who adds to it. */
export function libraryRules(library: ApiType<'AttachmentLibrary'>, t: Translate, language: string) {
  const days = new Intl.NumberFormat(language, { style: 'unit', unit: 'day', unitDisplay: 'long' })
  return {
    types: library.content_types?.join(', ') ?? t('auth:librariesAnyType'),
    size:
      library.max_size === null
        ? t('auth:librariesAnySize')
        : t('auth:librariesUpTo', { size: fileSize(library.max_size, language) }),
    sweep:
      library.sweep_after === null
        ? t('auth:librariesKept')
        : t('auth:librariesSweptAfter', { after: days.format(Math.round(library.sweep_after / 86400)) }),
    adds: library.add_permission ?? t('auth:librariesAnybody'),
    holds: t('auth:librariesHolds', { count: library.files, size: fileSize(library.size, language) }),
  }
}

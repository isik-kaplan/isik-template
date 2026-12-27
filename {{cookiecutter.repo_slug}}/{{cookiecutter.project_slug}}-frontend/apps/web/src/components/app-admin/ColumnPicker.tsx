'use client'

import { useId } from 'react'

import { ChevronDown } from 'lucide-react'

import { Badge } from '@/components/base/badge'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/base/popover'

import { useClientTranslation } from '@/i18n/client'
import type { Chosen, ColumnGroup } from '@/lib/peopleExport'
import { fieldsOf, numberedIn } from '@/lib/peopleExport'

/** One kind of data as a drop-down: its fields to tick and, where somebody may have several rows of it, whether they
 *  share a column or get numbered ones. */
export function ColumnPicker({
  group,
  chosen,
  onChange,
}: {
  group: ColumnGroup
  chosen: Chosen
  onChange: (chosen: Chosen) => void
}) {
  const { t } = useClientTranslation(['auth'])
  const id = useId()
  const fields = fieldsOf(group)
  const ticked = fields.filter(({ key }) => chosen.columns.includes(key))
  const related = numberedIn(group)

  const toggle = (key: string) =>
    onChange({
      ...chosen,
      columns: chosen.columns.includes(key) ? chosen.columns.filter((each) => each !== key) : [...chosen.columns, key],
    })
  const lay = (key: string, numbered: boolean) =>
    onChange({
      ...chosen,
      numbered: [...chosen.numbered.filter((each) => each !== key), ...(numbered ? [key] : [])],
    })

  return (
    <Popover>
      <PopoverTrigger className="flex h-9 items-center gap-2 border border-input bg-transparent px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring">
        {group.label}
        {ticked.length > 0 && <Badge>{ticked.length}</Badge>}
        <ChevronDown aria-hidden className="size-4 opacity-60" />
      </PopoverTrigger>
      <PopoverContent align="start" aria-label={group.label} className="gap-2 text-sm">
        {fields.map((field) => (
          <label key={field.key} className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={chosen.columns.includes(field.key)}
              onChange={() => toggle(field.key)}
              className="size-4 accent-primary"
            />
            {field.label}
          </label>
        ))}
        {related.map((key) => (
          <fieldset key={key} className="flex flex-col gap-2 border-t border-border pt-2">
            <legend className="sr-only">{t('auth:peopleExportSeveral')}</legend>
            {[false, true].map((numbered) => (
              <label key={String(numbered)} className="flex items-center gap-2">
                <input
                  type="radio"
                  name={`${id}-${key}`}
                  checked={chosen.numbered.includes(key) === numbered}
                  onChange={() => lay(key, numbered)}
                  className="accent-primary"
                />
                {numbered ? t('auth:peopleExportNumbered') : t('auth:peopleExportJoined')}
              </label>
            ))}
          </fieldset>
        ))}
      </PopoverContent>
    </Popover>
  )
}

'use client'

import { useRouter } from 'next/navigation'

import { useEffect, useId, useState } from 'react'

import { ColumnPicker } from '@/components/app-admin/ColumnPicker'
import { Unfold } from '@/components/app/Unfold'
import { Button } from '@/components/base/button'
import { Label } from '@/components/base/label'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/base/table'

import { useClientTranslation } from '@/i18n/client'
import { createApi } from '@/lib/apiClients'
import { apiOrigin } from '@/lib/apiOrigin'
import { type Chosen, type ColumnGroup, PREVIEWED, TASK, askedFor } from '@/lib/peopleExport'
import { useAPISubmit } from '@/lib/submit'
import { type Period, periodLabel } from '@/lib/taskRuns'

import type { ApiQuery, ApiType } from '@{{ cookiecutter.repo_slug }}/api'

import { useIdempotencyKey } from '@isikk/core/hooks'

type Keep = NonNullable<ApiType<'TaskRead'>['keep_files_for']>
type Preview = ApiType<'UserPreview'>

const DAY = 86400
const OFFERED: Period[] = [DAY, 7 * DAY, 30 * DAY, 'forever']

/** The choices the code allows, its own among them, shortest first. */
export function periodsOf({ least, most, forever_allowed, effective }: Keep): Period[] {
  const allowed = OFFERED.filter((period) =>
    period === 'forever' ? forever_allowed : period >= (least ?? 0) && period <= (most ?? Infinity)
  )
  const length = (period: Period) => (period === 'forever' ? Infinity : period)
  return [...new Set([...allowed, effective])].sort((one, other) => length(one) - length(other))
}

/** Exports everybody the page's filters find: what to put in the file, its first rows, and how long to keep it. */
export function PeopleExport({
  groups,
  filters,
  keep,
  last,
}: {
  groups: ColumnGroup[]
  /** The page's filters, as its address holds them. */
  filters: string
  keep: Keep
  /** What this person's last export held. */
  last: Chosen | null
}) {
  const { t, i18n } = useClientTranslation(['auth'])
  const router = useRouter()
  const { isSubmitting, submit } = useAPISubmit()
  const starting = useIdempotencyKey()
  const field = useId()
  const [open, setOpen] = useState(false)
  const [chosen, setChosen] = useState<Chosen>({ columns: [], numbered: [] })
  const [kept, setKept] = useState<Period>(keep.effective)
  const [preview, setPreview] = useState<Preview | null>(null)
  const periods = periodsOf(keep)
  const asked = open && chosen.columns.length > 0

  useEffect(() => {
    if (!asked) return
    // An answer to what is no longer ticked is dropped.
    let wanted = true
    const params = Object.fromEntries(
      [...new Set(new URLSearchParams(filters).keys())].map((name) => [name, new URLSearchParams(filters).getAll(name)])
    )
    const { columns, numbered } = askedFor(chosen)
    const query = {
      ...params,
      tabular_columns: columns,
      tabular_numbered: numbered,
      tabular_rows: PREVIEWED,
    } as ApiQuery<'/v0/users/preview/'>
    createApi(apiOrigin())
      .peoplePreview(query)
      .then(({ data }) => wanted && setPreview(data ?? null))
      .catch(() => wanted && setPreview(null))
    return () => {
      wanted = false
    }
  }, [asked, chosen, filters])

  const body = { task: TASK, kwargs: { ...askedFor(chosen), filters }, keep_files_for: kept }
  const start = () =>
    submit(() => createApi(apiOrigin()).startTask(body, starting.keyFor(body)), {
      success: t('auth:peopleExportStarted'),
      failure: t('auth:peopleExportError'),
      onSuccess: () => {
        starting.used()
        setOpen(false)
        router.refresh()
      },
    })

  return (
    <Unfold
      label={t('auth:peopleExport')}
      title={t('auth:peopleExportTitle')}
      description={t('auth:peopleExportHint')}
      open={open}
      onOpenChange={setOpen}
      submit={
        <Button disabled={isSubmitting || chosen.columns.length === 0} onClick={start}>
          {asked && preview ? t('auth:peopleExportCount', { count: preview.total }) : t('auth:peopleExport')}
        </Button>
      }
    >
      <div className="flex flex-wrap items-center gap-2">
        {groups.map((group) => (
          <ColumnPicker key={group.label} group={group} chosen={chosen} onChange={setChosen} />
        ))}
        {last && (
          <Button variant="link" size="sm" onClick={() => setChosen(last)}>
            {t('auth:peopleExportSame')}
          </Button>
        )}
      </div>
      {asked && preview && (
        <div className="overflow-x-auto border border-border bg-background">
          <Table>
            <TableHeader>
              <TableRow>
                {preview.header.map((label, at) => (
                  <TableHead key={at}>{label}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {preview.rows.map((row, at) => (
                <TableRow key={at}>
                  {row.map((cell, column) => (
                    <TableCell key={column}>{cell}</TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      {periods.length > 1 && (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={field}>{t('auth:peopleExportDelete')}</Label>
          <select
            id={field}
            value={String(kept)}
            onChange={(event) => setKept(periods.find((period) => String(period) === event.target.value)!)}
            className="h-9 w-fit border border-input bg-transparent px-2 text-sm"
          >
            {periods.map((period) => (
              <option key={period} value={String(period)}>
                {period === 'forever'
                  ? t('auth:peopleExportNever')
                  : t('auth:peopleExportAfter', { period: periodLabel(period, t, i18n.language) })}
              </option>
            ))}
          </select>
          {kept === 'forever' && <p className="text-sm text-muted-foreground">{t('auth:peopleExportKeepWarning')}</p>}
        </div>
      )}
    </Unfold>
  )
}

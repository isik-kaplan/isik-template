'use client'

import { useRouter } from 'next/navigation'

import { type FormEvent, useId, useState } from 'react'

import { Button } from '@/components/base/button'
import { Input } from '@/components/base/input'
import { Label } from '@/components/base/label'

import { useClientTranslation } from '@/i18n/client'
import { createApi } from '@/lib/apiClients'
import { apiOrigin } from '@/lib/apiOrigin'
import { useAPISubmit } from '@/lib/submit'
import { type Period, logLabel, periodLabel } from '@/lib/taskRuns'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

import { useIdempotencyKey } from '@isikk/core/hooks'

type Task = ApiType<'TaskRead'>
type Keep = NonNullable<Task['keep_runs_for']>

const DAY = 86400

/** Which runs of a task are written down, and how long they and their files are kept, within what its code allows. */
export function TaskSettingsForm({ task }: { task: Task }) {
  const { t } = useClientTranslation(['auth'])
  const router = useRouter()
  const { isSubmitting, submit } = useAPISubmit()
  const saving = useIdempotencyKey()
  const log = useId()
  const [picked, setPicked] = useState<string>(task.log.effective)
  const [runs, setRuns] = useState<Period>(task.keep_runs_for!.effective)
  const [files, setFiles] = useState<Period>(task.keep_files_for!.effective)
  const change = {
    ...(picked !== task.log.effective && { log: picked as Task['log']['effective'] }),
    ...(runs !== task.keep_runs_for!.effective && { keep_runs_for: runs }),
    ...(files !== task.keep_files_for!.effective && { keep_files_for: files }),
  }
  const unread = [runs, files].some((period) => period !== 'forever' && !(period >= DAY))

  function save(event: FormEvent) {
    event.preventDefault()
    return submit(() => createApi(apiOrigin()).configureTask(task.name, change, saving.keyFor(change)), {
      success: t('auth:tasksSaved'),
      failure: t('auth:tasksSaveError'),
      onSuccess: () => {
        saving.used()
        router.refresh()
      },
    })
  }

  return (
    <form method="post" onSubmit={save} className="flex flex-col gap-4 border border-border p-4 text-sm">
      <h2 className="font-medium">{t('auth:tasksSettings')}</h2>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={log}>{t('auth:tasksLog')}</Label>
        <select
          id={log}
          value={picked}
          onChange={(event) => setPicked(event.target.value)}
          className="h-9 max-w-sm border border-input bg-transparent px-2"
        >
          {task.log.choices.map((choice) => (
            <option key={choice} value={choice}>
              {logLabel(choice, t)}
            </option>
          ))}
        </select>
      </div>
      <PeriodPicker label={t('auth:tasksKeepRuns')} keep={task.keep_runs_for!} value={runs} onPick={setRuns} />
      {task.files && (
        <PeriodPicker label={t('auth:tasksKeepFiles')} keep={task.keep_files_for!} value={files} onPick={setFiles} />
      )}
      <Button type="submit" className="w-fit" disabled={isSubmitting || unread || Object.keys(change).length === 0}>
        {t('auth:tasksSave')}
      </Button>
    </form>
  )
}

/** A number of days, or for good where the code allows it. */
function PeriodPicker({
  label,
  keep,
  value,
  onPick,
}: {
  label: string
  keep: Keep
  value: Period
  onPick: (period: Period) => void
}) {
  const { t, i18n } = useClientTranslation(['auth'])
  const name = useId()
  // What the box goes back to when "for good" is taken off again.
  const [days, setDays] = useState(String(value === 'forever' ? 90 : Math.max(1, Math.round(value / DAY))))
  const least = Math.max(1, Math.ceil((keep.least ?? 0) / DAY))
  const most = keep.most === null ? undefined : Math.floor(keep.most / DAY)

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1.5 font-medium">{label}</legend>
      <label className="flex items-center gap-2">
        <input
          type="radio"
          name={name}
          checked={value !== 'forever'}
          onChange={() => onPick(Number(days) * DAY)}
          className="accent-primary"
        />
        <Input
          type="number"
          min={least}
          max={most}
          step={1}
          aria-label={t('auth:tasksDaysLabel', { what: label })}
          value={days}
          disabled={value === 'forever'}
          onChange={(event) => {
            setDays(event.target.value)
            onPick(Number(event.target.value) * DAY)
          }}
          className="w-24"
        />
        {t('auth:tasksDays')}
      </label>
      {keep.forever_allowed && (
        <label className="flex items-center gap-2">
          <input
            type="radio"
            name={name}
            checked={value === 'forever'}
            onChange={() => onPick('forever')}
            className="accent-primary"
          />
          {t('auth:tasksForever')}
        </label>
      )}
      <p className="text-xs text-muted-foreground">
        {t('auth:tasksDefault', { period: periodLabel(keep.code, t, i18n.language) })}
      </p>
    </fieldset>
  )
}

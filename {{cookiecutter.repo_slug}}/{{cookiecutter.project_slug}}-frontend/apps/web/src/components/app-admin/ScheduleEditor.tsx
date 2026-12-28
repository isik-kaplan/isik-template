'use client'

import { useState } from 'react'

import { Unfold } from '@/components/app/Unfold'
import { Button } from '@/components/base/button'
import { Input } from '@/components/base/input'
import { Label } from '@/components/base/label'

import { useClientTranslation } from '@/i18n/client'
import { UNITS, inUnits, wasMoved } from '@/lib/scheduledTasks'
import { usePageAct } from '@/lib/usePageAct'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

type Task = ApiType<'ScheduledTask'>

/** Moves a task to run every so often or at a crontab, or back to the code's schedule; what staff save outlasts a
 *  restart. Only for a task whose declaration lets staff reschedule it. */
export function ScheduleEditor({ task, etag }: { task: Task; etag: string | null }) {
  const { t } = useClientTranslation(['auth'])
  const current = inUnits(task.effective.every)
  const [open, setOpen] = useState(false)
  const [kind, setKind] = useState<'every' | 'crontab'>(task.effective.every === null ? 'crontab' : 'every')
  const [amount, setAmount] = useState(String(current.amount))
  const [unit, setUnit] = useState(current.unit)
  const [crontab, setCrontab] = useState(task.effective.crontab ?? '')
  const change = kind === 'every' ? { every: Number(amount) * unit.seconds } : { crontab: crontab.trim() }
  const ready = kind === 'every' ? Number(amount) >= 1 && Number.isInteger(Number(amount)) : crontab.trim() !== ''
  const title = task.title ?? task.name
  const told = {
    said: () => ({ done: t('auth:scheduledTasksChanged'), failed: t('auth:scheduledTasksChangeError') }),
    onDone: () => setOpen(false),
  }
  const saving = usePageAct(
    'schedules:change',
    (api, asked: { name: string; change: typeof change; version: string | null }, { headers }) =>
      api.rescheduleScheduledTask(asked.name, asked.change, headers),
    { ...told, version: ({ version }) => version }
  )
  const resetting = usePageAct(
    'schedules:reset',
    (api, name: string, { key }) => api.resetScheduledTask(name, key),
    told
  )
  const isRunning = saving.isRunning || resetting.isRunning

  return (
    <Unfold
      label={t('auth:scheduledTasksReschedule')}
      title={t('auth:scheduledTasksRescheduleTitle', { task: title })}
      description={t('auth:scheduledTasksKeptNote')}
      open={open}
      onOpenChange={setOpen}
      submit={
        <>
          {wasMoved(task) && (
            <Button variant="ghost" disabled={isRunning} onClick={() => resetting.run(task.name)}>
              {t('auth:scheduledTasksReset')}
            </Button>
          )}
          <Button disabled={isRunning || !ready} onClick={() => saving.run({ name: task.name, change, version: etag })}>
            {t('auth:scheduledTasksSave')}
          </Button>
        </>
      }
    >
      <fieldset className="flex flex-col gap-3">
        <legend className="sr-only">{t('auth:scheduledTasksRescheduleTitle', { task: title })}</legend>
        <label className="flex items-center gap-2 text-sm">
          <input type="radio" name="kind" checked={kind === 'every'} onChange={() => setKind('every')} />
          {t('auth:scheduledTasksEveryOption')}
        </label>
        {kind === 'every' && (
          <div className="flex gap-2 pl-6">
            <Input
              type="number"
              min={1}
              step={1}
              aria-label={t('auth:scheduledTasksAmountLabel')}
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              className="w-24"
            />
            <select
              aria-label={t('auth:scheduledTasksUnitLabel')}
              value={unit.name}
              onChange={(event) => setUnit(UNITS.find((each) => each.name === event.target.value)!)}
              className="h-9 border border-input bg-transparent px-2 text-sm"
            >
              {UNITS.map((each) => (
                <option key={each.name} value={each.name}>
                  {t(each.label)}
                </option>
              ))}
            </select>
          </div>
        )}
        <label className="flex items-center gap-2 text-sm">
          <input type="radio" name="kind" checked={kind === 'crontab'} onChange={() => setKind('crontab')} />
          {t('auth:scheduledTasksCrontabOption')}
        </label>
        {kind === 'crontab' && (
          <div className="flex flex-col gap-1 pl-6">
            <Label htmlFor={`crontab_${task.name}`}>{t('auth:scheduledTasksCrontabLabel')}</Label>
            <Input
              id={`crontab_${task.name}`}
              value={crontab}
              placeholder="30 4 * * *"
              className="font-mono"
              onChange={(event) => setCrontab(event.target.value)}
            />
            <p className="text-xs text-muted-foreground">{t('auth:scheduledTasksCrontabHint')}</p>
          </div>
        )}
      </fieldset>
    </Unfold>
  )
}

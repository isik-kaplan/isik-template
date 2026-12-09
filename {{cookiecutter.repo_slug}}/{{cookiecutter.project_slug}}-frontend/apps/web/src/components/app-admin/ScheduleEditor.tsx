'use client'

import { useRouter } from 'next/navigation'

import { useState } from 'react'

import { Button } from '@/components/base/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/base/dialog'
import { Input } from '@/components/base/input'
import { Label } from '@/components/base/label'

import { useClientTranslation } from '@/i18n/client'
import { createApi } from '@/lib/apiClients'
import { apiOrigin } from '@/lib/apiOrigin'
import { UNITS, inUnits, wasMoved } from '@/lib/scheduledTasks'
import { useAPISubmit } from '@/lib/submit'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

import { useIdempotencyKey } from '@isikk/core/hooks'

type Task = ApiType<'ScheduledTask'>

/** Moves a task to run every so often or at a crontab, or back to the code's schedule; what staff save outlasts a
 *  restart. Only for a task whose declaration lets staff reschedule it. */
export function ScheduleEditor({ task, etag }: { task: Task; etag: string | null }) {
  const { t } = useClientTranslation(['auth'])
  const router = useRouter()
  const { isSubmitting, submit } = useAPISubmit()
  const saving = useIdempotencyKey()
  const resetting = useIdempotencyKey()
  const api = () => createApi(apiOrigin())
  const current = inUnits(task.effective.every)
  const [open, setOpen] = useState(false)
  const [kind, setKind] = useState<'every' | 'crontab'>(task.effective.every === null ? 'crontab' : 'every')
  const [amount, setAmount] = useState(String(current.amount))
  const [unit, setUnit] = useState(current.unit)
  const [crontab, setCrontab] = useState(task.effective.crontab ?? '')
  const done = (key: { used: () => void }) => ({
    success: t('auth:scheduledTasksChanged'),
    failure: t('auth:scheduledTasksChangeError'),
    onStale: () => router.refresh(),
    onSuccess: () => {
      key.used()
      setOpen(false)
      router.refresh()
    },
  })
  const change = kind === 'every' ? { every: Number(amount) * unit.seconds } : { crontab: crontab.trim() }
  const ready = kind === 'every' ? Number(amount) >= 1 && Number.isInteger(Number(amount)) : crontab.trim() !== ''
  const title = task.title ?? task.name

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" size="sm" />}>
        {t('auth:scheduledTasksReschedule')}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('auth:scheduledTasksRescheduleTitle', { task: title })}</DialogTitle>
          <DialogDescription>{t('auth:scheduledTasksKeptNote')}</DialogDescription>
        </DialogHeader>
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
        <DialogFooter>
          {wasMoved(task) && (
            <Button
              variant="ghost"
              disabled={isSubmitting}
              onClick={() => submit(() => api().resetScheduledTask(task.name, resetting.keyFor(null)), done(resetting))}
            >
              {t('auth:scheduledTasksReset')}
            </Button>
          )}
          <Button
            disabled={isSubmitting || !ready}
            onClick={() =>
              submit(
                (headers) =>
                  api().rescheduleScheduledTask(task.name, change, { ...headers, ...saving.headerFor(change) }),
                { ...done(saving), etag }
              )
            }
          >
            {t('auth:scheduledTasksSave')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

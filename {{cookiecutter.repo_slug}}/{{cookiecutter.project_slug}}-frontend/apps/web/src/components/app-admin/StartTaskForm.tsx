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

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

import { useIdempotencyKey } from '@isikk/core/hooks'

/** What was typed, as the value it reads as: 3 is a number, ["a"] a list, and anything that isn't JSON a text. */
export function valueOf(typed: string): unknown {
  try {
    return JSON.parse(typed)
  } catch {
    return typed
  }
}

/** Starts a task with what it takes, and goes to its run. A secret can't be given here: it would be written down. */
export function StartTaskForm({ task }: { task: ApiType<'TaskRead'> }) {
  const { t } = useClientTranslation(['auth'])
  const router = useRouter()
  const { isSubmitting, submit } = useAPISubmit()
  const starting = useIdempotencyKey()
  const id = useId()
  const [typed, setTyped] = useState<Record<string, string>>({})
  const takes = task.takes!.filter((each) => !each.secret)
  const missing = takes.some((each) => each.required && !typed[each.name])

  function start(event: FormEvent) {
    event.preventDefault()
    const given = Object.entries(typed).filter(([, value]) => value !== '')
    const body = { task: task.name, kwargs: Object.fromEntries(given.map(([name, value]) => [name, valueOf(value)])) }
    return submit(() => createApi(apiOrigin()).startTask(body, starting.keyFor(body)), {
      success: t('auth:tasksStarted'),
      failure: t('auth:tasksStartError'),
      onSuccess: ({ data }) => {
        starting.used()
        router.push(`/task-runs/${data!.id}`)
      },
    })
  }

  if (task.takes!.some((each) => each.required && each.secret)) {
    return <p className="text-sm text-muted-foreground">{t('auth:tasksNeedsSecret')}</p>
  }
  return (
    <form method="post" onSubmit={start} className="flex flex-col gap-4 border border-border p-4 text-sm">
      <h2 className="font-medium">{t('auth:tasksStartTitle')}</h2>
      {takes.map((each) => (
        <div key={each.name} className="flex max-w-sm flex-col gap-1.5">
          <Label htmlFor={`${id}-${each.name}`} className="font-mono text-xs">
            {each.name}
          </Label>
          <Input
            id={`${id}-${each.name}`}
            required={each.required}
            value={typed[each.name] ?? ''}
            onChange={(event) => setTyped({ ...typed, [each.name]: event.target.value })}
          />
        </div>
      ))}
      {takes.length > 0 && <p className="text-xs text-muted-foreground">{t('auth:tasksInputHint')}</p>}
      <Button type="submit" className="w-fit" disabled={isSubmitting || missing}>
        {t('auth:tasksStart')}
      </Button>
    </form>
  )
}

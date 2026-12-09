'use client'

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/base/dialog'

import { useClientTranslation } from '@/i18n/client'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

/** A task's title in its row, opening what it does, the name beat and the logs know it by, and the error its last
 *  run ended in. A task with nothing more to say than its name shows just that. */
export function ScheduledTaskAbout({ task }: { task: ApiType<'ScheduledTask'> }) {
  const { t } = useClientTranslation(['auth'])
  if (!task.title && !task.description && !task.last_error) return <span className="font-medium">{task.name}</span>

  return (
    <Dialog>
      <DialogTrigger className="cursor-pointer text-left font-medium underline-offset-4 hover:underline">
        {task.title ?? task.name}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{task.title ?? task.name}</DialogTitle>
          {task.description && <DialogDescription>{task.description}</DialogDescription>}
        </DialogHeader>
        <dl className="flex flex-col gap-1 text-sm">
          <dt className="text-muted-foreground">{t('auth:scheduledTasksRunsAs')}</dt>
          <dd className="font-mono text-xs break-all">{task.name}</dd>
          {task.last_error && (
            <>
              <dt className="mt-2 text-muted-foreground">{t('auth:scheduledTasksLastError')}</dt>
              <dd>
                <pre className="max-h-48 overflow-auto border border-border bg-muted p-2 font-mono text-xs whitespace-pre-wrap">
                  {task.last_error}
                </pre>
              </dd>
            </>
          )}
        </dl>
      </DialogContent>
    </Dialog>
  )
}

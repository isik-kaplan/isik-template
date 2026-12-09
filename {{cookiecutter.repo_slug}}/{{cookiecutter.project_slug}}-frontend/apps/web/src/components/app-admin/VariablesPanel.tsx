'use client'

import { type RichTextVariable, variableShown, variableToken } from '@/components/app/VariableChip'
import { Badge } from '@/components/base/badge'
import { Button } from '@/components/base/button'

import { useClientTranslation } from '@/i18n/client'

/** What a document may name: each variable's label, name, whether it freezes, and its value or where it comes from.
 *  With `onInsert`, each can be put in at the cursor of the text being written. */
export function VariablesPanel({
  variables,
  onInsert,
}: {
  variables: RichTextVariable[]
  onInsert?: (name: string) => void
}) {
  const { t, i18n } = useClientTranslation(['auth'])
  const when = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium', timeStyle: 'short' })
  return (
    <section aria-labelledby="variables-panel" className="flex flex-col border border-border bg-card">
      <div className="flex flex-col gap-1 border-b border-border px-4 py-3">
        <h2 id="variables-panel" className="font-heading text-sm font-semibold">
          {t('auth:documentsVariablesPanel')}
        </h2>
        <p className="text-xs text-muted-foreground">{t('auth:documentsVariablesHint')}</p>
      </div>
      <ul className="flex flex-col divide-y divide-border">
        {variables.map((each) => (
          <li key={each.name} className="flex flex-col gap-1 px-4 py-3 text-sm">
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium">{each.label}</span>
              <Badge variant={each.snapshot ? 'secondary' : 'outline'}>
                {each.snapshot ? t('auth:documentsVariableSnapshot') : t('auth:documentsVariableLive')}
              </Badge>
            </div>
            <span className="font-mono text-xs text-muted-foreground">{variableToken(each.name)}</span>
            <span className="break-all">{variableShown(each.name, each)}</span>
            {each.frozen_at && (
              <span className="text-xs text-muted-foreground">
                {t('auth:documentsVariableFrozen', { when: when.format(new Date(each.frozen_at)) })}
              </span>
            )}
            {onInsert && (
              <Button variant="outline" size="sm" className="self-start" onClick={() => onInsert(each.name)}>
                {t('auth:documentsVariableInsert')}
              </Button>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}

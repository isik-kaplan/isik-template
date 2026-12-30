'use client'

import { type ReactNode, useState } from 'react'

import { Check, Copy, Eye, EyeOff } from 'lucide-react'

import { Button } from '@/components/base/button'

import { useClientTranslation } from '@/i18n/client'
import { cn } from '@/lib/utils'

import { hiddenSecret } from '@{{ cookiecutter.repo_slug }}/api'

import { toast } from 'sonner'

/** Something shown this once, hidden until asked for: a click on it copies it either way, and so does the button.
 *  `children` stand beside that. */
export function OneTimeSecret({ value, label, children }: { value: string; label?: string; children?: ReactNode }) {
  const { t } = useClientTranslation(['auth'])
  const [copied, setCopied] = useState(false)
  const [shown, setShown] = useState(false)

  async function copy() {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
    } catch {
      // Refused, or a page not served over https, which has no clipboard: it can still be selected.
      setShown(true)
      toast.error(t('auth:copyFailed'))
    }
  }

  return (
    <div className="flex flex-col gap-3">
      {/* A shortcut for the mouse: the button below does the same for everybody. */}
      <code
        aria-label={label}
        className={cn(
          'cursor-pointer border border-dashed p-4 font-mono break-all transition-colors',
          shown ? 'select-all' : 'select-none',
          copied ? 'border-foreground bg-muted' : 'border-muted-foreground bg-background hover:border-foreground'
        )}
        onClick={copy}
      >
        {shown ? value : hiddenSecret(value)}
      </code>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={copy}>
          {copied ? <Check /> : <Copy />}
          <span aria-live="polite">{copied ? t('auth:copied') : t('auth:copy')}</span>
        </Button>
        <Button variant="outline" size="sm" onClick={() => setShown(!shown)}>
          {shown ? <EyeOff /> : <Eye />}
          {shown ? t('auth:hideSecret') : t('auth:showSecret')}
        </Button>
        {children}
      </div>
    </div>
  )
}

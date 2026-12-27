'use client'

import { type ReactNode, useId, useRef } from 'react'

import { ChevronDown } from 'lucide-react'

import { Button } from '@/components/base/button'

import { useClientTranslation } from '@/i18n/client'
import { cn } from '@/lib/utils'

/** A button and the short form it unfolds, full width under the heading or row the button sits in: PageTitle,
 *  TablePanel, SettingsPanel and SettingsRow make room for it. A window is only for confirming or picking. */
export function Unfold({
  label,
  title,
  description,
  open,
  onOpenChange,
  submit,
  variant = 'outline',
  children,
}: {
  label: ReactNode
  title: ReactNode
  description?: ReactNode
  open: boolean
  onOpenChange: (open: boolean) => void
  /** The button that sends it. Cancel stands beside it. */
  submit: ReactNode
  variant?: 'default' | 'outline'
  children?: ReactNode
}) {
  const { t } = useClientTranslation(['auth'])
  const id = useId()
  const opener = useRef<HTMLButtonElement>(null)
  const cancel = () => {
    onOpenChange(false)
    opener.current!.focus()
  }

  return (
    <>
      <Button
        ref={opener}
        variant={variant}
        size="sm"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => onOpenChange(!open)}
      >
        {label}
        <ChevronDown aria-hidden className={cn('size-4', open && 'rotate-180')} />
      </Button>
      {open && (
        <section
          id={id}
          aria-labelledby={`${id}-title`}
          data-unfolded
          className="order-last flex basis-full flex-col gap-4 border border-border bg-muted/30 p-4 text-left"
        >
          <div className="flex flex-col gap-1">
            <h3 id={`${id}-title`} className="text-sm font-semibold">
              {title}
            </h3>
            {description && <p className="text-sm text-muted-foreground">{description}</p>}
          </div>
          {children}
          <div className="flex flex-wrap gap-2">
            {submit}
            <Button variant="outline" onClick={cancel}>
              {t('auth:unfoldCancel')}
            </Button>
          </div>
        </section>
      )}
    </>
  )
}

'use client'

import { MoonIcon, SunIcon } from 'lucide-react'

import { Button } from '@/components/base/button'

import { useClientTranslation } from '@/i18n/client'
import { mayKeep } from '@/lib/storageChoices'

import { useTheme } from 'next-themes'

export function ThemeToggle() {
  const { t } = useClientTranslation(['themeToggle'])
  const { resolvedTheme, setTheme } = useTheme()

  function flip() {
    setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')
    // next-themes always stores it: for this visit only, where the visitor said not to keep it.
    if (!mayKeep('theme')) window.localStorage.removeItem('theme')
  }

  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={resolvedTheme === 'dark' ? t('themeToggle:switchToLight') : t('themeToggle:switchToDark')}
      onClick={flip}
    >
      <SunIcon className="size-4 scale-100 rotate-0 dark:scale-0 dark:-rotate-90" />
      <MoonIcon className="absolute size-4 scale-0 rotate-90 dark:scale-100 dark:rotate-0" />
    </Button>
  )
}

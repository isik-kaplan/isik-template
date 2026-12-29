'use client'

import { BellIcon } from 'lucide-react'

import { LatestNotifications } from '@/components/app-auth/LatestNotifications'
import { buttonVariants } from '@/components/base/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/base/popover'

import { useClientTranslation } from '@/i18n/client'
import { useUnread } from '@/lib/useUnread'
import { cn } from '@/lib/utils'

// Past this the exact number stops meaning anything; the inbox says it properly.
const MOST_SHOWN = 99

/** How many notifications are unread, and the latest of them in a panel under it. */
export function NotificationBell() {
  const { t } = useClientTranslation(['auth'])
  const unread = useUnread()

  return (
    <Popover>
      <PopoverTrigger
        className={cn(buttonVariants({ variant: 'ghost', size: 'icon' }), 'relative')}
        aria-label={unread > 0 ? t('auth:notificationBellUnread', { count: unread }) : t('auth:notificationBellLabel')}
      >
        <BellIcon className="size-4" />
        {unread > 0 && (
          <span
            aria-hidden="true"
            className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[0.625rem] leading-none font-semibold text-primary-foreground"
          >
            {unread > MOST_SHOWN ? `${MOST_SHOWN}+` : unread}
          </span>
        )}
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(25rem,calc(100vw-2rem))] gap-0 p-0 text-sm">
        <LatestNotifications unread={unread} />
      </PopoverContent>
    </Popover>
  )
}

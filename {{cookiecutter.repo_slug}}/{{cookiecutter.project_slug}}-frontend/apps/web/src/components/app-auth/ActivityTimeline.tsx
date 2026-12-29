'use client'

import {
{%- if cookiecutter.oauth_provider != "excluded" %}
  Blocks,
{%- endif %}
  Circle,
  // The circle is for a part without an icon of its own.
{%- if cookiecutter.impersonation != "excluded" %}
  Headset,
{%- endif %}
{%- if cookiecutter.social_login != "excluded" %}
  Link2,
{%- endif %}
  type LucideIcon,
  Mail,
  MonitorSmartphone,
  ShieldCheck,
{%- if cookiecutter.personal_access_tokens != "excluded" %}
  Terminal,
{%- endif %}
  User,
} from 'lucide-react'

import { IconTile } from '@/components/app/IconTile'

import { useClientTranslation } from '@/i18n/client'
import { type Activity, type ActivityPart, activityDetail, activityTitle } from '@/lib/activity'
import { useDays } from '@/lib/useDays'

const ICONS: Record<ActivityPart, LucideIcon> = {
  user: User,
  email: Mail,
  second_factor: ShieldCheck,
{%- if cookiecutter.social_login != "excluded" %}
  connection: Link2,
{%- endif %}
  session: MonitorSmartphone,
{%- if cookiecutter.personal_access_tokens != "excluded" %}
  token: Terminal,
{%- endif %}
{%- if cookiecutter.oauth_provider != "excluded" %}
  application: Blocks,
{%- endif %}
{%- if cookiecutter.impersonation != "excluded" %}
  support_session: Headset,
{%- endif %}
}

/** A page of the activity log down a line, by day. */
export function ActivityTimeline({ events }: { events: Activity[] }) {
  const { t } = useClientTranslation(['auth'])
  const { days, time } = useDays(events, (event) => event.event_created_at)

  return days.map(({ day, heading, rows }) => (
    <section key={day} aria-label={heading} className="flex flex-col gap-3">
      <h2 className="font-heading text-sm font-semibold">{heading}</h2>
      <ol className="flex flex-col">
        {rows.map((event) => {
          const detail = activityDetail(event, t)
          return (
            // Two parts may each have a row numbered the same.
            <li key={`${event.part}-${event.event_id}`} className="group flex gap-3">
              <div aria-hidden="true" className="flex flex-col items-center">
                <IconTile icon={ICONS[event.part as ActivityPart] ?? Circle} />
                <span className="w-px grow bg-border group-last:hidden" />
              </div>
              <div className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-4 pt-1.5 pb-5">
                <div className="flex min-w-0 flex-1 basis-40 flex-col gap-0.5">
                  <span className="text-sm font-medium">{activityTitle(event, t)}</span>
                  {detail && <span className="text-sm break-words text-muted-foreground">{detail}</span>}
{%- if cookiecutter.impersonation != "excluded" %}
                  {event.support_by && (
                    <span className="text-sm text-muted-foreground">
                      {t('auth:profileHistoryBySupport', { name: event.support_by })}
                    </span>
                  )}
{%- endif %}
                </div>
                <time dateTime={event.event_created_at} className="text-sm text-muted-foreground tabular-nums">
                  {time(event.event_created_at)}
                </time>
              </div>
            </li>
          )
        })}
      </ol>
    </section>
  ))
}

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

import { DayCards, EventRow } from '@/components/app/DayCards'

import { useClientTranslation } from '@/i18n/client'
import {
  type Activity,
  type ActivityPart,
  activityChanges,
  activityDetail,
  activityTitle,
  isAboutSecurity,
} from '@/lib/activity'
import { useWhen } from '@/lib/useDays'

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

/** A page of the activity log, by day. */
export function ActivityTimeline({ events }: { events: Activity[] }) {
  const { t } = useClientTranslation(['auth'])
  const { moment } = useWhen()

  return (
    <DayCards rows={events} at={(event) => event.event_created_at}>
      {(event, time) => {
        const changes = activityChanges(event, t, moment)
        const detail = activityDetail(event, t)
        return (
          <EventRow
            // Two parts may each have a row numbered the same.
            key={`${event.part}-${event.event_id}`}
            icon={ICONS[event.part as ActivityPart] ?? Circle}
            lit={isAboutSecurity(event)}
            title={activityTitle(event, t)}
            at={event.event_created_at}
            when={time}
          >
            {changes.length === 0 && detail && <span className="text-muted-foreground">{detail}</span>}
            {changes.map(({ field, label, old, new: now }) => (
              <span key={field} className="text-muted-foreground">
                {label}
                {old && (
                  <>
                    {' '}
                    <del>{old}</del>
                  </>
                )}
                {old && now && ` ${t('auth:activityChangedTo')}`}
                {now && (
                  <>
                    {' '}
                    <ins className="text-foreground no-underline">{now}</ins>
                  </>
                )}
              </span>
            ))}
{%- if cookiecutter.impersonation != "excluded" %}
            {event.support_by && (
              <span className="text-muted-foreground">
                {t('auth:profileHistoryBySupport', { name: event.support_by })}
              </span>
            )}
{%- endif %}
          </EventRow>
        )
      }}
    </DayCards>
  )
}

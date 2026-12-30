{% if cookiecutter.offline != "excluded" -%}
import { deviceTimeZone } from '@/lib/age'

import { dayIn } from '@{{ cookiecutter.repo_slug }}/api'

{% endif -%}
/** Both ends included; neither is any day, and the same twice is that day alone. */
export type Days = { from: string; until: string }
export const ANY_DAY: Days = { from: '', until: '' }

/** As a listing's address asks for them. */
export function daysAsked({ from, until }: Days) {
  return { ...(from && { happened_from: from }), ...(until && { happened_until: until }) }
}
{%- if cookiecutter.offline != "excluded" %}

/** Whether a moment is on one of them, here. */
export function onThese({ from, until }: Days, at: string): boolean {
  const day = dayIn(deviceTimeZone(), new Date(at))
  return day >= from && (until === '' || day <= until)
}
{%- endif %}

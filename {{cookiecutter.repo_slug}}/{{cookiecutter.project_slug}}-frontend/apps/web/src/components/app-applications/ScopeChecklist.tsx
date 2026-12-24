'use client'

import { Switch } from '@/components/base/switch'

import { useClientTranslation } from '@/i18n/client'

export type Scope = { name: string; label: string }

/** What a permission is about: the part of its name before the first colon, users:manage:user's users; none for a
 *  name without one. */
function areaOf(name: string): string {
  const colon = name.indexOf(':')
  return colon === -1 ? '' : name.slice(0, colon)
}

/** A switch per scope, each worded and named - the name is what an application's code asks for - grouped by what
 *  they're about once there is more than one thing. */
export function ScopeChecklist({
  legend,
  scopes,
  value,
  onChange,
  'aria-describedby': describedBy,
}: {
  legend: string
  scopes: Scope[]
  value: string[]
  onChange: (value: string[]) => void
  /** The error the choice was refused for. */
  'aria-describedby'?: string
}) {
  const { t } = useClientTranslation(['auth'])
  if (scopes.length === 0) return null

  // Spelled out because i18next-parser only finds a literal key; an area not named here reads as its own name.
  const areaNames: Record<string, string> = {
    '': t('auth:scopeAreaOther'),
    attachments: t('auth:scopeAreaAttachments'),
    documents: t('auth:scopeAreaDocuments'),
    features: t('auth:scopeAreaFeatures'),
{%- if cookiecutter.invitations != "excluded" %}
    invitations: t('auth:scopeAreaInvitations'),
{%- endif %}
    notifications: t('auth:scopeAreaNotifications'),
    scheduling: t('auth:scopeAreaScheduling'),
    users: t('auth:scopeAreaUsers'),
  }
  const areas = new Map<string, Scope[]>()
  for (const scope of scopes) areas.set(areaOf(scope.name), [...(areas.get(areaOf(scope.name)) ?? []), scope])
  const grouped = areas.size > 1

  const switches = (members: Scope[]) => (
    <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
      {members.map((scope) => (
        <label key={scope.name} className="flex items-start gap-3 text-sm">
          <Switch
            className="mt-0.5"
            checked={value.includes(scope.name)}
            onChange={(event) =>
              onChange(
                event.target.checked ? [...value, scope.name].sort() : value.filter((name) => name !== scope.name)
              )
            }
          />
          <span className="flex flex-col">
            <span>{scope.label}</span>
            <span className="font-mono text-xs text-muted-foreground">{scope.name}</span>
          </span>
        </label>
      ))}
    </div>
  )

  return (
    <fieldset className="flex flex-col gap-3" aria-describedby={describedBy}>
      <legend className="mb-1 text-sm font-medium">{legend}</legend>
      {grouped
        ? [...areas].map(([area, members]) => (
            <fieldset key={area} className="border border-border p-3">
              <legend className="px-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                {areaNames[area] ?? area}
              </legend>
              {switches(members)}
            </fieldset>
          ))
        : switches(scopes)}
    </fieldset>
  )
}

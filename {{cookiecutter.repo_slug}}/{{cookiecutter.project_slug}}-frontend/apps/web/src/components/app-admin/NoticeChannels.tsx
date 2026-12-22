import { Badge } from '@/components/base/badge'

import type { Translate } from '@/i18n/config'

import type { components } from '@{{ cookiecutter.repo_slug }}/api'

export type NoticeKind = components['schemas']['NoticeKindPolicy']

/** Who gets a kind on a channel, in words. Spelled out per policy: i18next-parser only finds a literal key. */
export function policyLabel(policy: string, t: Translate): string {
  if (policy === 'mandatory') return t('auth:noticePolicyMandatory')
  if (policy === 'default_on') return t('auth:noticePolicyDefaultOn')
  if (policy === 'default_off') return t('auth:noticePolicyDefaultOff')
  return t('auth:noticePolicyNever')
}

/** A kind's channels as tags: who gets it on each. */
export function ChannelTags({ kind, t }: { kind: NoticeKind; t: Translate }) {
  return (
    <div className="flex flex-wrap gap-1">
      {Object.entries(kind.channels as Record<string, string>).map(([channel, policy]) => (
        <Badge key={channel} variant={policy === 'mandatory' ? 'secondary' : 'outline'}>
          {channel}: {policyLabel(policy, t)}
        </Badge>
      ))}
    </div>
  )
}

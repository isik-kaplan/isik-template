import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

import {
  mayReviewApplications,
  maySeeDocuments,
  maySeePeople,
  maySeeScheduledTasks,
  maySeeSiteSettings,
} from './access'
import { LEGAL_DOCUMENTS } from './legalDocuments'

type Me = ApiType<'User'>

export type AdminSection = {
  href: string
  labelKey:
    | 'auth:adminPeople'
    | 'auth:adminGroups'
    | 'auth:adminApplications'
    | 'auth:adminSettings'
    | 'auth:adminScheduledTasks'
    | 'auth:adminDocuments'
}

/** The parts of the admin `me` may see, in the order its navigation lists them. Paths are admin.<domain>'s. */
export function adminSections(me: Me): AdminSection[] {
  return [
    ...(maySeePeople(me)
      ? [
          { href: '/people', labelKey: 'auth:adminPeople' as const },
          { href: '/groups', labelKey: 'auth:adminGroups' as const },
        ]
      : []),
    ...(mayReviewApplications(me) ? [{ href: '/app-approvals', labelKey: 'auth:adminApplications' as const }] : []),
    ...(maySeeSiteSettings(me) ? [{ href: '/settings', labelKey: 'auth:adminSettings' as const }] : []),
    ...(maySeeScheduledTasks(me) ? [{ href: '/scheduled-tasks', labelKey: 'auth:adminScheduledTasks' as const }] : []),
    // Only where the bake chose documents: with none there is nothing to write.
    ...(maySeeDocuments(me) && LEGAL_DOCUMENTS.length > 0
      ? [{ href: '/documents', labelKey: 'auth:adminDocuments' as const }]
      : []),
  ]
}

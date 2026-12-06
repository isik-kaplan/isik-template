import { CONFIG } from '@/config/public'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

type Me = ApiType<'User'>

/** Whether there are applications here at all - the backend's OAUTH_PROVIDER__MODE. */
export function applicationsAreOn(): boolean {
  return CONFIG.OAUTH_PROVIDER.MODE !== 'off'
}

/** Who reads everybody's account - the backend's `may_see_every_account`, for a person in a session. */
export function maySeePeople(me: Me): boolean {
  return me.is_staff || me.permissions.includes('users:manage:user')
}

/** Superusers, while there are applications - the backend's MayReviewApplications. */
export function mayReviewApplications(me: Me): boolean {
  return me.is_superuser && applicationsAreOn()
}

/** Holders of `users:manage:site_settings` - the backend's MayManageSiteSettings, for a change. */
export function mayChangeSiteSettings(me: Me): boolean {
  return me.is_superuser || me.permissions.includes('users:manage:site_settings')
}

/** Staff keep the read they had without the permission to change anything. */
export function maySeeSiteSettings(me: Me): boolean {
  return me.is_staff || mayChangeSiteSettings(me)
}

/** Holders of `scheduling:manage:scheduled_task` - the backend's MayManageScheduledTasks, for an act. */
export function mayRunScheduledTasks(me: Me): boolean {
  return me.is_superuser || me.permissions.includes('scheduling:manage:scheduled_task')
}

/** Staff see the tasks without the permission to act on them. */
export function maySeeScheduledTasks(me: Me): boolean {
  return me.is_staff || mayRunScheduledTasks(me)
}

/** Holders of `documents:manage:legal` - the backend's MayManageDocuments, for a change. */
export function mayManageDocuments(me: Me): boolean {
  return me.is_superuser || me.permissions.includes('documents:manage:legal')
}

/** Staff read every version, drafts included, without the permission to change one. */
export function maySeeDocuments(me: Me): boolean {
  return me.is_staff || mayManageDocuments(me)
}

/** Changing a group is a grant to everybody in it - the backend's may_grant. */
export function mayChangeGroups(me: Me): boolean {
  return me.is_superuser || (me.is_staff && me.permissions.includes('users:grant:rights'))
}

/** Whoever has any part of the admin to see. */
export function mayEnterAdmin(me: Me): boolean {
  return (
    maySeePeople(me) ||
    mayReviewApplications(me) ||
    maySeeSiteSettings(me) ||
    maySeeScheduledTasks(me) ||
    maySeeDocuments(me)
  )
}
{%- if cookiecutter.webhooks == "staff" %}

/** Holders of `notifications:manage:webhook_endpoint` - the backend's MayManageEndpoints, for a change. */
export function mayChangeWebhooks(me: Me): boolean {
  return me.is_superuser || me.permissions.includes('notifications:manage:webhook_endpoint')
}

/** Staff see the deployment's endpoints, which receive everybody's notices, without the permission to change them. */
export function maySeeWebhooks(me: Me): boolean {
  return me.is_staff || mayChangeWebhooks(me)
}
{%- elif cookiecutter.webhooks == "users" %}

/** Anybody signed in: each person's endpoints receive only their own notices. */
export function mayChangeWebhooks(_me: Me): boolean {
  return true
}

export function maySeeWebhooks(_me: Me): boolean {
  return true
}
{%- endif %}

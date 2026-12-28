import { type Asked, type FilterSpec, filtersFor, queryFrom } from '@/components/app/Filters/filterSpec'

{% if cookiecutter.phone != "excluded" -%}
import { phoneRequirement } from '@/config/phone'
{% endif -%}
import { type Language, type Translate, languages } from '@/i18n/config'

import type { ApiQuery } from '@{{ cookiecutter.repo_slug }}/api'

import { languageName } from './languageName'
import type { serverApi } from './serverApi'

export type PeopleQuery = NonNullable<ApiQuery<'/v0/users/'>>

/** Who a one-off notice is for: these filters, each with its values. */
export type Audience = Record<string, string[]>

// With more labels or groups than this, a filter offers the first of them by name.
const OFFERED = 100

/** What people can be narrowed by: the People page's filters, and who a one-off notice is for. Those on labels, groups
 *  and languages show only where there is something to choose. */
export async function peopleFilters(
  api: Awaited<ReturnType<typeof serverApi>>,
  t: Translate,
  spoken: readonly Language[] = languages
): Promise<FilterSpec<PeopleQuery>[]> {
  const [{ data: labelled }, { data: grouped }] = await Promise.all([
    api.labels({ page_size: OFFERED }),
    api.groups({ page_size: OFFERED }),
  ])
  const labels = labelled?.results ?? []
  const groups = grouped?.results ?? []
  const filters = filtersFor<PeopleQuery>()
  const anyLabel = t('auth:peopleFilterAny')
  return [
{%- if cookiecutter.phone != "excluded" %}
    filters.search({
      name: 'search',
      label: t('auth:adminSearch'),
      placeholder:
        phoneRequirement() === 'none' ? t('auth:peopleSearchPlaceholder') : t('auth:peopleSearchPlaceholderPhone'),
    }),
{%- else %}
    filters.search({ name: 'search', label: t('auth:adminSearch'), placeholder: t('auth:peopleSearchPlaceholder') }),
{%- endif %}
    filters.boolean({
      name: 'is_active',
      label: t('auth:peopleActiveFilter'),
      anyLabel,
      yes: t('auth:peopleActive'),
      no: t('auth:peopleInactive'),
    }),
    filters.boolean({
      name: 'is_staff',
      label: t('auth:peopleStaffFilter'),
      anyLabel,
      yes: t('auth:peopleStaff'),
      no: t('auth:peopleNotStaff'),
    }),
    ...(labels.length > 0
      ? [
          filters.many({
            name: 'labels',
            match: 'labels_match',
            presence: 'labelled',
            label: t('auth:adminLabels'),
            anyLabel: t('auth:peopleLabelsEveryone'),
            words: {
              none: t('auth:peopleLabelsNone'),
              some: t('auth:peopleLabelsSome'),
              these: t('auth:peopleLabelsThese'),
            },
            options: labels.map((label) => ({ value: label.slug, label: label.name })),
          }),
        ]
      : []),
    ...(groups.length > 0
      ? [
          filters.many({
            name: 'groups',
            match: 'groups_match',
            label: t('auth:adminGroups'),
            anyLabel: t('auth:peopleLabelsEveryone'),
            words: { these: t('auth:peopleGroupsThese') },
            options: groups.map((group) => ({ value: group.id, label: group.name })),
          }),
        ]
      : []),
    ...(spoken.length > 1
      ? [
          filters.one({
            name: 'language',
            label: t('auth:peopleLanguageFilter'),
            anyLabel,
            options: spoken.map((code) => ({ value: code, label: languageName(code) })),
          }),
        ]
      : []),
    filters.boolean({
      name: 'second_factor',
      label: t('auth:peopleSecondFactorFilter'),
      anyLabel,
      yes: t('auth:peopleSecondFactorOn'),
      no: t('auth:peopleSecondFactorOff'),
    }),
    filters.boolean({
      name: 'email_confirmed',
      label: t('auth:peopleEmailFilter'),
      anyLabel,
      yes: t('auth:peopleEmailConfirmed'),
      no: t('auth:peopleEmailNotConfirmed'),
    }),
    filters.boolean({
      name: 'email_refused',
      label: t('auth:peopleRefusedFilter'),
      anyLabel,
      yes: t('auth:peopleEmailComesBack'),
      no: t('auth:peopleEmailArrives'),
    }),
    filters.date({ name: 'joined_from', label: t('auth:peopleJoinedFrom') }),
    filters.date({ name: 'joined_until', label: t('auth:peopleJoinedUntil') }),
    filters.date({ name: 'used_from', label: t('auth:peopleUsedFrom') }),
    filters.date({ name: 'used_until', label: t('auth:peopleUsedUntil') }),
  ]
}

/** The people the address bar's filters find, as a notice keeps them. */
export function audienceFrom(specs: FilterSpec<PeopleQuery>[], asked: Asked): Audience {
  const query = queryFrom(
    specs.filter((spec) => spec.kind !== 'ordering'),
    asked
  ) as Record<string, unknown>
  return Object.fromEntries(Object.entries(query).map(([name, held]) => [name, [held].flat().map(String)]))
}

/** An audience in one spelling, to tell whether two are the same whatever order they were kept in. */
export function audienceKey(audience: Audience): string {
  return JSON.stringify(
    Object.entries(audience)
      .map(([name, held]) => [name, [...held].sort()])
      .sort()
  )
}

/** Whether the filters can show an audience whole. One naming a label since deleted they can't, and what they'd show
 *  instead is more people. */
export function shows(specs: FilterSpec<PeopleQuery>[], audience: Audience): boolean {
  const asked = Object.fromEntries(
    Object.entries(audience).map(([name, held]) => [name, held.length === 1 ? held[0] : held])
  )
  return audienceKey(audienceFrom(specs, asked)) === audienceKey(audience)
}

/** An audience as an address's query. */
export function audienceQuery(audience: Audience): URLSearchParams {
  return new URLSearchParams(Object.entries(audience).flatMap(([name, held]) => held.map((value) => [name, value])))
}

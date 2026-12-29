// Generated from packages/api/src/schema.ts by scripts/generate-query-grammar.mjs; a test fails until they match.

/** What a resource may be narrowed by, and the values a field accepts where it names a few. */
export type QueryField = { values?: readonly string[] }

export const QUERY_GRAMMAR: Readonly<Record<string, Readonly<Record<string, QueryField>>>> = {
  users: {
    email_confirmed: {},
    email_refused: {},
    groups: {},
    groups_match: { values: ['all', 'any'] },
    is_active: {},
    is_staff: {},
    is_superuser: {},
    joined_from: {},
    joined_until: {},
    labelled: {},
    labels: {},
    labels_match: { values: ['all', 'any'] },
    language: {% if ',' in cookiecutter.languages %}{ values: ['{{ cookiecutter.languages.split(',') | map('trim') | join("', '") }}'] }{% else %}{}{% endif %},
    second_factor: {},
    used_from: {},
    used_until: {},
  },
{%- if cookiecutter.oauth_provider != "excluded" %}
  applications: {},
  applicationReviews: {
    approval: { values: ['approved', 'disabled', 'pending', 'withdrawn'] },
  },
{%- endif %}
  notifications: {
    kind: {},
    unread: {},
  },
{%- if cookiecutter.webhooks != "excluded" %}
  webhooks: {},
{%- endif %}
}

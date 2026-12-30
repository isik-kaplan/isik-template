import { languages } from '@/i18n/config'

import { type Drawn } from './arbitraries'
import fc from 'fast-check'
import { vi } from 'vitest'

// A text as a person reads it: no leading, trailing or doubled space, since an accessible name is
// normalized and a query by the drawn string would miss its own row.
export const text = fc
  .stringMatching(/^[A-Za-z][A-Za-z0-9]{0,11}( [A-Za-z0-9]{1,8}){0,2}$/)
  .filter((value) => value.length > 0)

const when = fc
  .date({ min: new Date('2020-01-01T00:00:00Z'), max: new Date('2030-01-01T00:00:00Z'), noInvalidDate: true })
  .map((date) => date.toISOString())

// A legal document version's label, numbered or semantic.
const versionLabel = fc.oneof(fc.integer({ min: 1, max: 99 }).map(String), fc.constantFrom('1.0.0', '2.1.0-rc.1'))

const SCOPES = ['users.view_user', 'users.manage_user', 'oauth.review_application', 'notifications.manage_endpoint']

const scope = fc.record({ name: fc.constantFrom(...SCOPES), label: text })

const person = fc.record({
  id: fc.uuid(),
  username: fc.option(fc.stringMatching(/^[a-z][a-z0-9_]{1,11}$/), { nil: null }),
  email: fc.emailAddress(),
  email_confirmed: fc.boolean(),
  email_refused_at: fc.option(when, { nil: null }),
  email_refused_reason: fc.constantFrom('No such user', null),
{%- if cookiecutter.phone != "excluded" %}
  phone: fc.option(fc.stringMatching(/^\+1415555[0-9]{4}$/), { nil: null }),
  phone_verified: fc.boolean(),
{%- endif %}
  first_name: fc.oneof(fc.constant(''), text),
  last_name: fc.oneof(fc.constant(''), text),
  is_active: fc.boolean(),
  is_staff: fc.boolean(),
  is_superuser: fc.boolean(),
  // Account permissions, named as the backend names them, not as scopes.
  permissions: fc.subarray([
    'users:view:user',
    'users:manage:user',
    'oauth:review:application',
    'users:impersonate:user',
    'users:delete:user',
  ]),
  language: fc.constantFrom(...languages),
  last_login: fc.option(when, { nil: null }),
  last_used_on: when.map((time) => time.slice(0, 10)),
  age_checked_on: fc.constantFrom('2026-01-02', null),
  age_checked_against: fc.integer({ min: 13, max: 21 }),
  age_asked_from: fc.constantFrom('2026-03-04', null),
  self_deletion: fc.boolean(),
{%- if cookiecutter.oauth_provider != "excluded" %}
  // On, so the pages behind it are read; the unit tests take the server turning them off.
  applications_on: fc.constant(true),
{%- endif %}
{%- if cookiecutter.profile_photo != "excluded" %}
  // Where the API serves their photo, if they have one, and whether anybody may.
  photo: fc.option(fc.constant('/v0/users/u1/photo/?v=p1'), { nil: null }),
  photos_on: fc.boolean(),
{%- endif %}
  // Somebody from support, while they are signed in as this person.
  impersonated_by: fc.option(fc.record({ id: fc.uuid(), label: text }), { nil: null }),
  // Whether a second factor is required of them, why, from when (only while that is ahead), and whether they have one.
  second_factor: fc.record({
    required: fc.boolean(),
    required_from: fc.option(fc.constantFrom('2027-01-15', '2030-06-01'), { nil: null }),
    reason: fc.constantFrom('policy' as const, 'setting' as const, null),
    has: fc.boolean(),
  }),
  // The documents agreed to, a slug the web app titles or one it no longer lists.
  acceptances: fc.array(
    fc.record({
      document: fc.constantFrom('terms-of-service', 'privacy-policy', 'retired-document'),
      label: versionLabel,
      language: fc.constantFrom(...languages),
      accepted_at: when,
    }),
    { maxLength: 3 }
  ),
  // What staff marked them with, by one of the staff or by code.
  labellings: fc.uniqueArray(
    fc.record({
      label: fc.uuid(),
      slug: fc.stringMatching(/^[a-z]{3,12}$/),
      name: text,
      reason: fc.oneof(fc.constant(''), text),
      added_by: fc.option(fc.emailAddress(), { nil: null }),
      created_at: when,
    }),
    { selector: (each) => each.label, maxLength: 2 }
  ),
  created_at: when,
  updated_at: when,
})

// Fields a request may leave out are optional in the API document, so each is drawn absent too.
const application = fc.record(
  {
    id: fc.integer({ min: 1, max: 9999 }),
    name: text,
    description: fc.oneof(fc.constant(''), text),
    client_id: fc.stringMatching(/^[A-Za-z0-9]{8,24}$/),
    client_type: fc.constantFrom('confidential', 'public'),
    authorization_grant_type: fc.constantFrom('authorization-code', 'urn:ietf:params:oauth:grant-type:device_code'),
    redirect_uris: fc.array(fc.webUrl(), { maxLength: 2 }),
    approval: fc.constantFrom('pending', 'approved', 'withdrawn', 'disabled'),
    requested_scopes: fc.subarray(SCOPES),
    approved_scopes: fc.subarray(SCOPES),
    client_secret: fc.constant(null),
    created: when,
    updated: when,
  },
  {
    requiredKeys: [
      'id',
      'name',
      'description',
      'client_id',
      'client_type',
      'redirect_uris',
      'approval',
      'approved_scopes',
      'client_secret',
      'created',
      'updated',
    ],
  }
)

// A review always carries what an application may leave out.
const reviewed = fc.tuple(application, person).map(([app, owner]) => ({
  ...app,
  requested_scopes: app.requested_scopes ?? [],
  authorization_grant_type: app.authorization_grant_type ?? 'authorization-code',
  owner: owner.email,
}))

const boolSetting = fc.record({
  name: fc.stringMatching(/^[a-z][a-z_]{2,15}$/),
  type: fc.constant('bool'),
  label: fc.option(text, { nil: null }),
  description: fc.option(text, { nil: null }),
  origin: fc.constantFrom('default', 'chosen', 'forced'),
  forced_reason: fc.option(text, { nil: null }),
  may_change: fc.boolean(),
  requires_feature: fc.constant(null),
  value: fc.boolean(),
  default: fc.boolean(),
  chosen: fc.option(fc.boolean(), { nil: null }),
})

const inboxItem = fc.record({
  id: fc.uuid(),
  kind: fc.stringMatching(/^[a-z][a-z_]{2,15}$/),
  variant: fc.constant(null),
  title: fc.option(text, { nil: null }),
  message: fc.option(text, { nil: null }),
  subject_label: fc.constant(null),
  subject_id: fc.constant(null),
  payload: fc.constant({}),
  read_at: fc.option(when, { nil: null }),
  created_at: when,
})

const token = fc.record({
  id: fc.uuid(),
  name: text,
  scopes: fc.subarray(SCOPES),
  expires_at: when,
  last_used_at: fc.option(when, { nil: null }),
  token: fc.constant(null),
  created_at: when,
  updated_at: when,
})

const endpoint = fc.record({
  id: fc.uuid(),
  url: fc.webUrl(),
  is_active: fc.boolean(),
  kinds: fc.constant([]),
  inert_kinds: fc.constant([]),
  consecutive_failures: fc.nat(10),
  parked_at: fc.option(when, { nil: null }),
  secret: fc.constant(null),
  updated_at: when,
})

const device = fc.record({
  id: fc.uuid(),
  platform: fc.constantFrom('apns', 'fcm'),
  token: fc.stringMatching(/^[a-f0-9]{16}$/),
  environment: fc.constantFrom('production', 'sandbox'),
  app_id: fc.constant(''),
  is_active: fc.boolean(),
  last_seen_at: fc.option(when, { nil: null }),
})

const authorizedApplication = fc.record({
  id: fc.integer({ min: 1, max: 9999 }),
  name: text,
  scopes: fc.subarray(SCOPES),
  granted_at: when,
})

// Unique versions, among them the bundle's own 0.1.0 and newer ones, newest first as the backend serves them.
const releaseNotes = fc
  .uniqueArray(fc.constantFrom('1.0.0', '0.2.0', '0.1.0', '0.0.9'), { maxLength: 3 })
  .chain((versions) =>
    fc.tuple(
      ...[...versions]
        .sort((a, b) => b.localeCompare(a, 'en', { numeric: true }))
        .map((version) =>
          fc.record({
            version: fc.constant(version),
            date: fc.constantFrom('2026-01-02', '2026-12-21'),
            notes: fc.array(text, { minLength: 1, maxLength: 2 }),
          })
        )
    )
  )

const rows = <T>(row: fc.Arbitrary<T>) => fc.array(row, { maxLength: 3 })

const historyEvent = fc.record({
  event_id: fc.uuid(),
  // `yours` stands for one a project added.
  part: fc.constantFrom('user', 'email', 'session', 'yours'),
  about: fc.option(text, { nil: null }),
  action: fc.constantFrom('insert', 'update'),
  event_created_at: when,
  // Who from support made it, where somebody signed in as the person did.
  support_by: fc.option(text, { nil: null }),
  changes: fc.option(
    fc.dictionary(fc.constantFrom('email', 'username', 'is_staff', 'retired_field'), fc.constant([0, 1]), {
      maxKeys: 2,
    }),
    { nil: null }
  ),
})

const deviceAuthorization = fc.record({
  application_name: text,
  application_description: fc.oneof(fc.constant(''), text),
  scopes: fc.subarray(SCOPES),
  user_code: fc.stringMatching(/^[A-Z]{4}-[A-Z]{4}$/),
})

const authenticator = fc.oneof(
  fc.record({
    id: fc.integer({ min: 1, max: 99 }),
    type: fc.constant('webauthn'),
    name: text,
    created_at: fc.integer({ min: 1_600_000_000, max: 1_900_000_000 }),
  }),
  fc.record({
    type: fc.constant('recovery_codes'),
    unused_code_count: fc.nat(10),
    total_code_count: fc.constant(10),
    created_at: fc.constant(1_700_000_000),
  })
)

// Said once to the people it is for: one being written and one sent.
export const ONE_OFF_DRAFT = {
  id: '00000000-0000-1000-8000-0000000000a1',
  title: 'Down on Sunday',
  body: 'From 8 to 9.',
  audience: { is_staff: ['true'] } as Record<string, string[]> | undefined,
  channels: ['inbox', 'email'],
  forced: false,
  marketing: false,
  status: 'draft',
  sent_by_label: null as string | null,
  sending_from: null as string | null,
  reached: 0,
  created_at: '2026-01-02T00:00:00Z',
  updated_at: '2026-01-02T00:00:00Z',
}
export const ONE_OFF_SENT = {
  ...ONE_OFF_DRAFT,
  id: '00000000-0000-1000-8000-0000000000a2',
  title: 'Welcome back',
  status: 'sent',
  sent_by_label: 'Ada',
  sending_from: '2026-01-03T00:00:00Z',
  reached: 41,
}

// What a group gives may be left out of an answer, as the API document allows.
const emailDomainList = fc.record({
  id: fc.uuid(),
  name: text,
  effect: fc.constantFrom('refuse' as const, 'allow' as const),
  url: fc.constantFrom('', 'https://lists.example.test/all.txt'),
  text: fc.constantFrom('', 'a.test'),
  domain_count: fc.nat(100_000),
  fetched_at: fc.option(when, { nil: null }),
  problem: fc.constantFrom('', 'It answered 404.'),
  created_at: when,
  updated_at: when,
})
const label = fc.record(
  {
    id: fc.uuid(),
    slug: fc.stringMatching(/^[a-z]{3,12}$/),
    name: text,
    reason: text,
    created_at: when,
    updated_at: when,
  },
  { requiredKeys: ['id', 'slug', 'name', 'created_at', 'updated_at'] }
)
const group = fc.record(
  {
    id: fc.uuid(),
    name: text,
    permissions: fc.subarray(['users:manage:user', 'users:grant:rights']),
    created_at: when,
    updated_at: when,
  },
  { requiredKeys: ['id', 'name', 'created_at', 'updated_at'] }
)

// The default, and any of the rest shipped, in the catalog's order.
const offeredLanguages = fc
  .subarray(languages.filter((code) => code !== 'en'))
  .map((rest) => languages.filter((code) => code === 'en' || rest.includes(code)))

const siteSettings = fc.record(
  {
    login_policy: fc.constantFrom('everyone', 'staff', 'superusers'),
    signup_policy: fc.constantFrom({% if cookiecutter.invitations != "excluded" %}'open', 'invitations', 'closed'{% else %}'open', 'closed'{% endif %}),
    signed_out: fc.constant(null),
    mfa_required: fc.constantFrom('off', 'superusers', 'staff', 'everyone'),
    mfa_required_from: fc.option(fc.constant('2027-01-15'), { nil: null }),
    mfa_pause_tokens: fc.boolean(),
    self_deletion: fc.boolean(),
    deletion_after_days: fc.integer({ min: 1, max: 365 }),
{%- if cookiecutter.oauth_provider != "excluded" %}
    oauth_provider_mode: fc.constantFrom('off', 'approval', 'auto'),
{%- endif %}
    app_session_days: fc.integer({ min: 0, max: 3650 }),
    // None picked, or some with the default among them.
    offered_languages: fc.option(offeredLanguages, { nil: null }),
    languages: fc.constant([...languages]),
{%- if cookiecutter.profile_photo != "excluded" %}
    profile_photo: fc.boolean(),
{%- endif %}
    delete_inactive: fc.boolean(),
    inactive_after_days: fc.integer({ min: 90, max: 3650 }),
    inactive_warning_days: fc.integer({ min: 7, max: 89 }),
    minimum_age: fc.integer({ min: 0, max: 25 }),
    store_age_check: fc.boolean(),
    refuse_temporary_emails: fc.boolean(),
    unclear_bounces: fc.integer({ min: 1, max: 20 }),
{%- if cookiecutter.data_export != "excluded" %}
    data_export: fc.boolean(),
    data_export_every_days: fc.integer({ min: 0, max: 365 }),
    data_export_keep_days: fc.integer({ min: 1, max: 90 }),
{%- endif %}
{%- if cookiecutter.people_export != "excluded" %}
    people_export: fc.boolean(),
{%- endif %}
{%- if cookiecutter.offline != "excluded" %}
    offline: fc.boolean(),
    offline_days: fc.integer({ min: 1, max: 90 }),
{%- endif %}
    // What the server configuration fixes, each left to the site or not.
    fixed: fc.record({
      mfa_required: fc.option(fc.constantFrom('off', 'staff'), { nil: null }),
      mfa_required_from: fc.constant(null),
      mfa_pause_tokens: fc.option(fc.boolean(), { nil: null }),
      self_deletion: fc.option(fc.boolean(), { nil: null }),
      deletion_after_days: fc.option(fc.integer({ min: 1, max: 365 }), { nil: null }),
{%- if cookiecutter.oauth_provider != "excluded" %}
      oauth_provider_mode: fc.option(fc.constantFrom('off', 'auto'), { nil: null }),
{%- endif %}
      app_session_days: fc.option(fc.integer({ min: 0, max: 3650 }), { nil: null }),
      offered_languages: fc.option(offeredLanguages, { nil: null }),
{%- if cookiecutter.profile_photo != "excluded" %}
      profile_photo: fc.option(fc.boolean(), { nil: null }),
{%- endif %}
      delete_inactive: fc.option(fc.boolean(), { nil: null }),
      inactive_after_days: fc.option(fc.integer({ min: 90, max: 3650 }), { nil: null }),
      inactive_warning_days: fc.option(fc.integer({ min: 7, max: 89 }), { nil: null }),
      minimum_age: fc.option(fc.integer({ min: 0, max: 25 }), { nil: null }),
      store_age_check: fc.option(fc.boolean(), { nil: null }),
      refuse_temporary_emails: fc.option(fc.boolean(), { nil: null }),
      unclear_bounces: fc.option(fc.integer({ min: 1, max: 20 }), { nil: null }),
{%- if cookiecutter.data_export != "excluded" %}
      data_export: fc.option(fc.boolean(), { nil: null }),
      data_export_every_days: fc.option(fc.integer({ min: 0, max: 365 }), { nil: null }),
      data_export_keep_days: fc.option(fc.integer({ min: 1, max: 90 }), { nil: null }),
{%- endif %}
{%- if cookiecutter.people_export != "excluded" %}
      people_export: fc.option(fc.boolean(), { nil: null }),
{%- endif %}
{%- if cookiecutter.offline != "excluded" %}
      offline: fc.option(fc.boolean(), { nil: null }),
      offline_days: fc.option(fc.integer({ min: 1, max: 90 }), { nil: null }),
{%- endif %}
    }),
    created_at: when,
    updated_at: when,
  },
  {
    requiredKeys: [
      'signed_out',
      'mfa_required',
      'mfa_required_from',
      'mfa_pause_tokens',
      'self_deletion',
      'deletion_after_days',
{%- if cookiecutter.oauth_provider != "excluded" %}
      'oauth_provider_mode',
{%- endif %}
      'app_session_days',
      'offered_languages',
      'languages',
{%- if cookiecutter.profile_photo != "excluded" %}
      'profile_photo',
{%- endif %}
      'delete_inactive',
      'inactive_after_days',
      'inactive_warning_days',
      'minimum_age',
      'store_age_check',
      'refuse_temporary_emails',
      'unclear_bounces',
{%- if cookiecutter.data_export != "excluded" %}
      'data_export',
      'data_export_every_days',
      'data_export_keep_days',
{%- endif %}
{%- if cookiecutter.people_export != "excluded" %}
      'people_export',
{%- endif %}
{%- if cookiecutter.offline != "excluded" %}
      'offline',
      'offline_days',
{%- endif %}
      'fixed',
      'created_at',
      'updated_at',
    ],
  }
)

// Every so often, or at a crontab: never both, as the backend's constraint has it.
const schedule = fc.oneof(
  fc.record({
    // Whole seconds, minutes, hours or days, so each way of wording one is drawn.
    every: fc.tuple(fc.constantFrom(1, 60, 3600, 86400), fc.integer({ min: 1, max: 90 })).map(([unit, n]) => unit * n),
    crontab: fc.constant(null),
  }),
  fc.record({ every: fc.constant(null), crontab: fc.constantFrom('30 4 * * *', '*/5 * * * *') })
)
const taskState = fc.record({ schedule, paused: fc.boolean() }).map(({ schedule, paused }) => ({
  ...schedule,
  paused,
  on_restart: null,
}))
const scheduledTask = fc
  .record({
    name: fc.constantFrom('clear_expired_tokens', 'isik.features.sweep', 'remove_unverified_accounts'),
    task: text,
    code: taskState,
    saved: taskState,
    effective: taskState,
    may: fc.subarray(['view', 'pause', 'run_now', 'reschedule']),
    run_by_hand_at: fc.option(when, { nil: null }),
    last_run_at: fc.option(when, { nil: null }),
    // How the last run went on the worker: none yet, still going (or its worker died), or over after some seconds.
    run: fc.option(
      fc.record({
        started: when,
        seconds: fc.option(fc.double({ min: 0, max: 8000, noNaN: true }), { nil: null }),
        outcome: fc.constantFrom('succeeded', 'failed', 'retried', 'ignored', 'rejected'),
        error: fc.option(text, { nil: null }),
      }),
      { nil: null }
    ),
  })
  .map(({ run, ...task }) => ({
    ...task,
    last_started_at: run?.started ?? null,
    last_finished_at:
      run && run.seconds !== null ? new Date(Date.parse(run.started) + run.seconds * 1000).toISOString() : null,
    last_outcome: run && run.seconds !== null ? run.outcome : null,
    last_error: run?.error ?? null,
  }))

// The account's signed-in sessions, as allauth lists them, numbered from 0.
const authSession = (id: number) =>
  fc.record({
    id: fc.constant(id),
    user_agent: fc.constantFrom('', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) Firefox/120.0'),
    ip: fc.ipV4(),
    created_at: fc.integer({ min: 1_600_000_000, max: 1_800_000_000 }),
    is_current: fc.constant(id === 0),
  })

// Times support signed in as the person, each in one of those sessions or one long gone.
const supportSession = fc.record({
  id: fc.uuid(),
  impersonator_label: text,
  session: fc.option(fc.nat(2), { nil: null }),
  created_at: when,
  ended_at: fc.option(when, { nil: null }),
})

const paragraph = fc.record({
  type: fc.constant('paragraph'),
  content: fc.array(fc.record({ type: fc.constant('text'), text: fc.stringMatching(/^[a-z]{1,8}$/) }), {
    maxLength: 2,
  }),
})
// A legal document's version, a slug the web app lists or one it no longer does, each text with its document.
const legalVersion = fc.record({
  id: fc.uuid(),
  document: fc.constantFrom('terms-of-service', 'privacy-policy', 'retired-document'),
  label: versionLabel,
  requires_reacceptance: fc.boolean(),
  note: fc.oneof(fc.constant(''), text),
  status: fc.constantFrom('draft', 'published'),
  effective_at: fc.option(when, { nil: null }),
  // None as often as some: a draft just started holds no text.
  texts: fc.oneof(
    fc.constant([]),
    fc.uniqueArray(fc.record({ id: fc.uuid(), language: fc.constantFrom(...languages) }), {
      selector: (one) => one.language,
      minLength: 1,
      maxLength: languages.length,
    })
  ),
  created_at: when,
  updated_at: when,
})
const legalText = fc.record({
  id: fc.uuid(),
  version: fc.uuid(),
  language: fc.constantFrom(...languages),
  body: fc.record({
    format: fc.constant('tiptap'),
    doc: fc.record({ type: fc.constant('doc'), content: fc.array(paragraph, { minLength: 1, maxLength: 2 }) }),
  }),
  created_at: when,
  updated_at: when,
})

/** One backend's whole state, drawn per example: every read answers from it. */
export const world = fc.record({
  me: person,
  people: rows(person),
  applications: rows(application),
  reviews: rows(reviewed),
  scopes: rows(scope),
  settings: rows(boolSetting),
  inbox: rows(inboxItem),
  tokens: rows(token),
  endpoints: rows(endpoint),
  devices: rows(device),
  authorized: rows(authorizedApplication),
  history: rows(historyEvent),
  authSessions: fc.nat(2).chain((count) => fc.tuple(...Array.from({ length: count + 1 }, (_, id) => authSession(id)))),
  // One going on and one over at least, every run: the list words each differently.
  supportSessions: fc.array(supportSession, { minLength: 2, maxLength: 3 }).map((sessions) =>
    sessions.map((session, index) => ({
      ...session,
      ended_at: index % 2 ? (session.ended_at ?? '2026-01-01T01:00:00Z') : null,
      // And one with no sign-in of theirs to mark, one with.
      session: index === 0 ? null : (session.session ?? 0),
    }))
  ),
  // How many pages the account's history spans: a second one brings the paginator.
  historyPages: fc.integer({ min: 1, max: 2 }),
  groups: rows(group),
  labels: rows(label),
  emailDomainLists: rows(emailDomainList),
  legalVersions: rows(legalVersion),
  legalText,
  siteSettings,
  releaseNotes,
  // Two at least, every other one with a title and a sentence: both ways a task can read, every run.
  scheduledTasks: fc
    .uniqueArray(scheduledTask, { selector: (task) => task.name, minLength: 2, maxLength: 3 })
    .map((tasks) =>
      tasks.map((task, index) => ({
        ...task,
        // The first never ran and the second did, whatever was drawn, so both kinds of row are always on the page.
        ...([
          { last_run_at: null, last_started_at: null, last_finished_at: null, last_outcome: null },
          { last_run_at: task.last_run_at ?? '2026-01-01T00:00:00Z' },
        ][index] ?? {}),
        title: index % 2 ? null : `Title ${index}`,
        description: index % 2 ? null : `Does ${index}`,
      }))
    ),
  // The code a device showed, or none the backend knows.
  device: fc.option(deviceAuthorization, { nil: null }),
  authenticators: fc.array(authenticator, { maxLength: 3 }),
  // Reads that fail on their own while the rest answer, by their place in the route table.
  // Any route may be down, the staff pages' own at the end of the list included.
  down: fc.uniqueArray(fc.nat(40), { maxLength: 4 }),
  totp: fc.constantFrom('active', 'unset', 'needs proof', 'refused'),
  // What allauth's /config says of signing up, or that it can't be reached at all.
  signup: fc.constantFrom('open', 'closed', 'unreachable'),
{%- if cookiecutter.phone != "excluded" %}
  textsToLog: fc.boolean(),
{%- endif %}
  // Whether a passkey may sign in on its own.
  passkeys: fc.boolean(),
  emails: fc.array(fc.record({ email: fc.emailAddress(), primary: fc.boolean(), verified: fc.boolean() }), {
    minLength: 1,
    maxLength: 3,
  }),
})
export type World = Drawn<typeof world>

// Every collection a world may leave empty or hold rows: the canonical worlds below fill or empty them all.
const COLLECTIONS = [
  'people',
  'applications',
  'reviews',
  'scopes',
  'settings',
  'inbox',
  'tokens',
  'endpoints',
  'devices',
  'authorized',
  'history',
  'groups',
  'legalVersions',
  'authenticators',
] as const

/** A world with something in every collection and nothing down, the same every run: pinned as an example, it reaches
 *  each page's full branches whatever the run's own draws. */
export const FULL_WORLD: World = (() => {
  const drawn = fc.sample(world, { seed: 20261208, numRuns: 500 })
  // And a sign-in of support's in one of the person's sessions, so the list marks it.
  const marked = (w: World) => w.supportSessions.some(({ session }) => w.authSessions.some(({ id }) => id === session))
  const full =
    drawn.find((w) => COLLECTIONS.every((name) => w[name].length > 0) && w.device !== null && marked(w)) ?? drawn[0]
  return { ...full, down: [] }
})()

/** The same world with every collection empty: each page's "nothing yet" branches, every run. */
export const EMPTY_WORLD: World = {
  ...FULL_WORLD,
  ...Object.fromEntries(COLLECTIONS.map((name) => [name, []])),
  device: null,
} as World

// The last two are signed out, partway through a login: a first social signup, or a second factor owed.
export type Visitor = 'anonymous' | 'member' | 'staff' | 'superuser' | 'finishing signup' | 'owing a factor'
/** The shape of what came back rather than its contents: a failed read, or one carrying no collections. */
export type Answers = 'everything' | 'no collections' | 'nothing at all'

const json = (status: number, body: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })

const page = <T>(results: T[], holding: boolean) => ({
  count: results.length,
  next: null,
  previous: null,
  ...(holding ? { results } : {}),
})
{%- if cookiecutter.data_export != "excluded" %}

const DATA_EXPORT = {
  id: 'e1',
  status: 'ready',
  by_staff: false,
  created_at: '2026-01-01T00:00:00Z',
  ready_at: '2026-01-01T00:05:00Z',
  expires_at: '2026-01-08T00:05:00Z',
}
{%- endif %}

const ATTACHMENT = {
  id: 'a1',
  name: 'logo.png',
  alt: 'The logo',
  content_type: 'image/png',
  size: 1536,
  url: 'https://storage.test/a1',
  libraries: ['legal'],
  unused_since: null,
  created_at: '2026-01-01T00:00:00Z',
  uses: [{ model: 'documents.DocumentText', id: 't1', field: 'body' }],
}
const ATTACHMENT_LIBRARY = {
  key: 'legal',
  label: 'Legal documents',
  add_permission: 'attachments:manage:attachment',
  content_types: ['image/png'],
  max_size: 10485760,
  sweep_after: 86400,
  files: 1,
  size: 1536,
}

const STAFF_WORLD = {
  declared: [{ name: 'webhooks', label: 'Webhooks', description: 'Your own URLs.', holders: 1 }],
  grants: [
    {
      id: 'g1',
      holder: 'u2',
      holder_email: 'b@b.bb',
      feature: 'webhooks',
      source: 'staff',
      reference: '',
      starts_at: '2026-01-01T00:00:00Z',
      expires_at: '2027-01-01T00:00:00Z',
      status: 'active',
      created_at: '2026-01-01T00:00:00Z',
    },
    {
      id: 'g2',
      holder: 'u3',
      holder_email: 'c@c.cc',
      feature: 'retired',
      source: 'trial',
      reference: '',
      starts_at: '2026-01-01T00:00:00Z',
      expires_at: null,
      status: 'revoked',
      created_at: '2026-01-01T00:00:00Z',
    },
  ],
  settings: [
    {
      name: 'two_factor_required',
      label: 'Keep two-factor',
      description: 'x',
      value: true,
      origin: 'forced',
      source: 'staff',
      reason: 'Billing.',
    },
    {
      name: 'token_lifetime_days',
      label: 'Token lifetime',
      description: 'y',
      value: 30,
      origin: 'default',
      source: null,
      reason: null,
    },
  ],
  // A column of each kind, one set and the rest inherited.
  changes: {
    feature: 'webhooks',
    offered: false,
    adds: false,
    effects: [
      {
        key: 'notifications.webhooklimits',
        label: 'webhook limits',
        columns: [
          { name: 'endpoints', label: 'webhook endpoints', kind: 'integer', combine: 'max', baseline: 5 },
          { name: 'priority', label: 'priority', kind: 'boolean', combine: 'any', baseline: false },
          { name: 'formats', label: 'formats', kind: 'list', combine: 'union', baseline: ['json'] },
        ],
        sets: { endpoints: 20 },
      },
    ],
  },
  policies: [
    {
      name: 'account_changed',
      label: 'Account',
      description: 'z',
      channels: { inbox: 'mandatory', email: 'default_on' },
      changeable: [
        { channel: 'email', policy: 'default_on', declared: 'default_off', allowed: ['default_on', 'default_off'] },
      ],
      source: 'trigger',
      status: 'active',
    },
    {
      name: 'bare',
      label: 'bare',
      description: '',
      channels: { webhook: 'default_off', push: 'never' },
      changeable: [],
      source: 'trigger',
      status: 'active',
    },
    // A sign-in mail, only recorded: named by its template, with no channels.
    {
      name: 'account/email/password_reset',
      label: 'Password reset',
      description: 'account/email/password_reset',
      channels: {},
      changeable: [],
      source: 'recorded',
      status: 'active',
    },
  ],
  tokens: [
    {
      id: 't1',
      user: 'u2',
      owner: 'b@b.bb',
      name: 'ci',
      scopes: ['users:manage:user'],
      expires_at: '2027-01-01T00:00:00Z',
      last_used_at: '2026-06-01T00:00:00Z',
      created_at: '2026-01-01T00:00:00Z',
    },
    {
      id: 't2',
      user: 'u3',
      owner: 'c@c.cc',
      name: 'cli',
      scopes: [],
      expires_at: null,
      last_used_at: null,
      created_at: '2026-01-01T00:00:00Z',
    },
  ],
  supportSessions: [
    {
      id: 's1',
      user: 'u2',
      person: 'b@b.bb',
      impersonator: 'u1',
      impersonator_label: 'Sam',
      created_at: '2026-01-01T00:00:00Z',
      ended_at: '2026-01-01T01:00:00Z',
    },
    {
      id: 's2',
      user: 'u3',
      person: 'c@c.cc',
      impersonator: 'u1',
      impersonator_label: 'Sam',
      created_at: '2026-01-02T00:00:00Z',
      ended_at: null,
    },
  ],
{%- if cookiecutter.webhooks != "excluded" %}
  // One endpoint answering, one parked; a delivery sent and one given up on, so each way a row reads is reached.
  webhookEndpoints: [
    {
      id: 'e1',
      url: 'https://a.test/hook',
      is_active: true,
      kinds: [],
      inert_kinds: [],
      consecutive_failures: 0,
      webhook_version: 1,
      parked_at: null,
      updated_at: '2026-12-01T10:00:00Z',
      owner: 'u2',
      owner_email: 'b@b.bb',
      standing: 'active',
      last_delivery_at: '2026-12-01T10:00:00Z',
      created_at: '2026-11-01T10:00:00Z',
    },
    {
      id: 'e2',
      url: 'https://b.test/hook',
      is_active: true,
      kinds: [],
      inert_kinds: [],
      consecutive_failures: 5,
      webhook_version: 1,
      parked_at: '2026-12-02T10:00:00Z',
      updated_at: '2026-12-02T10:00:00Z',
      owner: 'u3',
      owner_email: 'c@c.cc',
      standing: 'parked',
      last_delivery_at: null,
      created_at: '2026-11-02T10:00:00Z',
    },
  ],
  webhookDeliveries: [
    {
      id: 'd1',
      kind: 'token_created',
      variant: '',
      channel: 'webhook',
      target_key: 'e1',
      state: 'sent',
      attempt_count: 1,
      next_attempt_at: '2026-12-01T10:00:00Z',
      sent_at: '2026-12-01T10:00:01Z',
      created_at: '2026-12-01T10:00:00Z',
      attempts: [
        {
          attempt_no: 1,
          status_code: 200,
          succeeded: true,
          error: '',
          response: null,
          started_at: '2026-12-01T10:00:00Z',
          duration_ms: 120,
          triggered_by: 'worker',
        },
      ],
      endpoint: 'e1',
    },
    {
      id: 'd2',
      kind: 'token_created',
      variant: '',
      channel: 'webhook',
      target_key: 'e2',
      state: 'abandoned',
      attempt_count: 5,
      next_attempt_at: '2026-12-02T10:00:00Z',
      sent_at: null,
      created_at: '2026-12-02T09:00:00Z',
      attempts: [
        {
          attempt_no: 1,
          status_code: null,
          succeeded: false,
          error: 'timed out',
          response: null,
          started_at: '2026-12-02T09:00:00Z',
          duration_ms: 30000,
          triggered_by: 'worker',
        },
      ],
      endpoint: 'e2',
    },
  ],
{%- endif %}
{%- if cookiecutter.billing != "excluded" %}
  // One that failed about somebody, and one still waiting about nobody known.
  storeEvents: [
    {
      id: 's1',
      source: 'revenuecat',
      event_type: 'RENEWAL',
      event_type_label: 'Renewal',
      outcome: 'failed',
      person: 'u2',
      person_label: 'Bea',
      received_at: '2026-12-01T10:00:00Z',
      event_id: 'e-1',
      attempt_count: 2,
      next_attempt_at: '2026-12-01T10:05:00Z',
      processed_at: '2026-12-01T11:00:00Z',
      last_error: 'No such product.',
      payload: { event: { purchase_token: '[redacted]' } },
    },
    {
      id: 's2',
      source: 'revenuecat',
      event_type: '',
      event_type_label: '',
      outcome: 'waiting',
      person: null,
      person_label: null,
      received_at: '2026-12-01T10:00:00Z',
      event_id: null,
      attempt_count: 2,
      next_attempt_at: '2026-12-01T10:05:00Z',
      processed_at: null,
      last_error: '',
      payload: { event: { purchase_token: '[redacted]' } },
    },
  ],
{%- endif %}
{%- if cookiecutter.invitations != "excluded" %}
  // One invitation giving a group the staff reader can't see, and one expired giving nothing, as the world holds groups.
  invitations: [
    {
      id: 'i1',
      email: 'new@x.xx',
      status: 'pending',
      expired: false,
      expires_at: '2027-01-01T00:00:00Z',
      strict_to_email: true,
      grants_is_staff: true,
      grants_is_superuser: false,
      grants_permissions: ['users:manage:user'],
      grants_groups: ['g-hidden'],
      issued_by: 'u1',
      issued_by_name: 'Sam',
      accepted_by: null,
      accepted_by_name: null,
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    },
    {
      id: 'i2',
      email: 'came@x.xx',
      status: 'pending',
      // Past its date unanswered, so it reads as expired whatever its status says.
      expired: true,
      expires_at: null,
      strict_to_email: false,
      grants_is_staff: false,
      grants_is_superuser: true,
      grants_permissions: [],
      grants_groups: [],
      issued_by: null,
      issued_by_name: null,
      accepted_by: 'u2',
      accepted_by_name: 'Bea',
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    },
  ],
  joinLinks: [
    {
      id: 'l1',
      label: 'Onboarding',
      token: 'tok1abcd',
      is_revoked: false,
      max_uses: 5,
      redemption_count: 0,
      names_issuer: true,
      expires_at: '2027-01-01T00:00:00Z',
      issued_by: 'u1',
      issued_by_name: 'Sam',
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    },
    {
      id: 'l2',
      label: 'Event',
      token: 'tok2abcd',
      is_revoked: true,
      max_uses: null,
      redemption_count: 3,
      names_issuer: false,
      expires_at: null,
      issued_by: null,
      issued_by_name: null,
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    },
  ],
{%- endif %}
}

const DOWN = Symbol('down')
const RETIRED_ACTION = {
  event_id: 'retired',
  action: 'retired',
  event_created_at: '2026-01-01T00:00:00Z',
  changes: null,
}

const FOREVER = { effective: 'forever', code: 'forever', least: null, most: null, forever_allowed: true }
export const PING = {
  name: 'ping',
  title: 'Check the workers',
  description: 'Answers.',
  declared: true,
  may_start: true,
  may_configure: true,
  locked: false,
  files: true,
  one_at_a_time: null,
  takes: [],
  log: { effective: 'always', code: 'always', choices: ['always', 'when_useful'] },
  keep_runs_for: FOREVER,
  keep_files_for: { ...FOREVER, effective: 604800, code: 604800 },
}
export const PINGED = {
  id: 'r1',
  task_name: 'ping',
  task_id: 't1',
  parent_task_id: null,
  parent_id: null,
  may: ['cancel', 'run_again', 'download'],
  state: 'running',
  via: 'admin',
  schedule: null,
  person_id: 'u1',
  person_name: 'Ada Lovelace',
  impersonator_id: null,
  impersonator_name: '',
  input: {},
  input_hidden: false,
  result: null,
  error: '',
  attempts: 1,
  progress_done: 1,
  progress_total: 2,
  progress_note: '',
  cancel_asked_at: null,
  has_file: true,
  file_expires_at: null,
  queued_at: '2026-12-01T10:00:00Z',
  started_at: '2026-12-01T10:00:01Z',
  finished_at: null,
}

function routesFor(w: World, visitor: Visitor, holding: boolean): [RegExp, () => unknown][] {
  const me = {
    ...w.me,
    is_staff: visitor === 'staff' || visitor === 'superuser',
    is_superuser: visitor === 'superuser',
  }
  const list = <T>(items: T[]) => (holding ? items : undefined)
  const counted = (names: string[]) => ({
    total: names.length,
    counts: Object.fromEntries([...new Set(names)].map((name) => [name, names.filter((each) => each === name).length])),
  })
  return [
    [/^\/v0\/users\/me\/reauthentication\/$/, () => list([{ id: 'reauthenticate' }])],
    [/^\/v0\/users\/me\/support-sessions\/$/, () => list(w.supportSessions)],
    [
      /^\/v0\/users\/me\/deletion\/$/,
      () => (holding ? { deletion_mode: 'erase', after_days: 14, self_deletion: true } : undefined),
    ],
{%- if cookiecutter.data_export != "excluded" %}
    [
      /^\/v0\/users\/me\/data-export\/$/,
      () =>
        holding
          ? { enabled: w.people.length > 0, keep_days: 7, next_at: null, exports: w.tokens.length ? [DATA_EXPORT] : [] }
          : undefined,
    ],
    [
      /^\/v0\/users\/[^/]+\/data-export\/$/,
      () => (holding ? { latest: w.tokens.length ? DATA_EXPORT : null, next_at: null } : undefined),
    ],
{%- endif %}
    [/^\/v0\/users\/me\/$/, () => me],
    [
      /^\/v0\/users\/permissions\/$/,
      () => list(SCOPES.map((name) => ({ name, label: name, delegatable: true, requires: [] }))),
    ],
    [/^\/v0\/users\/[^/]+\/history\/$/, () => ({ ...page(w.history, holding), total_pages: w.historyPages })],
    [/^\/v0\/device-authorizations\/[^/]+\/$/, () => w.device],
    [/^\/v0\/consent-applications\/[^/]+\/$/, () => ({ name: 'Acme', description: w.device ? 'Notes' : '' })],
    [/^\/v0\/users\/[^/]+\/$/, () => w.people[0] ?? me],
    [/^\/v0\/users\/$/, () => page(w.people, holding)],
    [/^\/v0\/oauth-applications\/delegatable-scopes\/$/, () => list(w.scopes)],
    [/^\/v0\/oauth-applications\/[^/]+\/$/, () => w.applications[0] ?? fc.sample(application, 1)[0]],
    [/^\/v0\/oauth-applications\/$/, () => page(w.applications, holding)],
    [/^\/v0\/oauth-application-reviews\/[^/]+\/$/, () => w.reviews[0] ?? fc.sample(reviewed, 1)[0]],
    [/^\/v0\/oauth-application-reviews\/$/, () => page(w.reviews, holding)],
    [/^\/v0\/authorized-applications\/$/, () => list(w.authorized)],
    [/^\/v0\/personal-access-tokens\/scopes\/$/, () => list(w.scopes)],
    [/^\/v0\/personal-access-tokens\/$/, () => page(w.tokens, holding)],
    [/^\/v0\/settings\/$/, () => list(w.settings)],
    [/^\/v0\/features\/$/, () => list([])],
    [/^\/v0\/notifications\/kinds\/$/, () => list([])],
    [/^\/v0\/users\/[^/]+\/history\/counts\/$/, () => counted(w.history.map(({ part }) => part))],
    [
      /^\/v0\/notifications\/inbox\/counts\/$/,
      () => ({ ...counted(w.inbox.map(() => 'other')), unread: w.inbox.filter(({ read_at }) => !read_at).length }),
    ],
    [/\/(history|inbox)\/days\/$/, () => ({ days: [] })],
    [/^\/v0\/notifications\/inbox\/$/, () => page(w.inbox, holding)],
    [/^\/v0\/notifications\/endpoints\/$/, () => page(w.endpoints, holding)],
    [/^\/v0\/notifications\/devices\/$/, () => page(w.devices, holding)],
    [/^\/v0\/groups\/[^/]+\/$/, () => w.groups[0] ?? fc.sample(group, 1)[0]],
    [/^\/v0\/groups\/$/, () => page(w.groups, holding)],
    [/^\/v0\/labels\/[^/]+\/$/, () => w.labels[0] ?? fc.sample(label, 1)[0]],
    [/^\/v0\/email-domain-lists\/[^/]+\/$/, () => w.emailDomainLists[0] ?? fc.sample(emailDomainList, 1)[0]],
    [/^\/v0\/email-domain-lists\/$/, () => page(w.emailDomainLists, holding)],
    [/^\/v0\/labels\/$/, () => page(w.labels, holding)],
    [/^\/v0\/one-off-notices\/$/, () => page([ONE_OFF_DRAFT, ONE_OFF_SENT], holding)],
    [
      /^\/v0\/one-off-notices\/reach\/$/,
      () => (holding ? { people: w.people.length, channels: ['inbox', 'email'] } : undefined),
    ],
    [/^\/v0\/one-off-notices\/[^/]+\/$/, () => (w.people.length ? ONE_OFF_DRAFT : ONE_OFF_SENT)],
    [/^\/v0\/site-settings\/$/, () => w.siteSettings],
    [/^\/v0\/release-notes\/$/, () => list(w.releaseNotes)],
    [/^\/v0\/languages\/$/, () => ({ offered: w.siteSettings.offered_languages ?? [...languages], default: 'en' })],
    [/^\/v0\/tasks\/$/, () => list([PING])],
    [/^\/v0\/tasks\/[^/]+\/$/, () => PING],
    [/^\/v0\/task-runs\/$/, () => page([PINGED], holding)],
    [/^\/v0\/task-runs\/[^/]+\/$/, () => PINGED],
{%- if cookiecutter.people_export != "excluded" %}
    [/^\/v0\/users\/columns\/$/, () => ({ name: 'people', title: 'People', groups: [] })],
{%- endif %}
    // The titled one or the untitled one, as the world holds groups or not.
    [/^\/v0\/scheduled-tasks\/[^/]+\/$/, () => w.scheduledTasks[w.groups.length ? 0 : 1]],
    [/^\/v0\/scheduled-tasks\/$/, () => page(w.scheduledTasks, holding)],
    // Typed in for every other count of versions, so both ways a new draft starts are reached.
    [
      /^\/v0\/document-versions\/next-label\/$/,
      () => ({ document: 'terms-of-service', next_label: w.legalVersions.length % 2 ? null : '2' }),
    ],
    [
      /^\/v0\/document-versions\/[^/]+\/named-in\/$/,
      () =>
        w.legalVersions.map(({ id, label, status }) => ({
          version: id,
          title: 'Privacy Policy',
          label,
          language: 'en',
          status,
        })),
    ],
    [/^\/v0\/document-versions\/[^/]+\/$/, () => w.legalVersions[0] ?? fc.sample(legalVersion, 1)[0]],
    [/^\/v0\/document-versions\/$/, () => page(w.legalVersions, holding)],
    [/^\/v0\/document-texts\/[^/]+\/$/, () => w.legalText],
    [/^\/v0\/attachments\/[^/]+\/history\/$/, () => page([], holding)],
    [/^\/v0\/attachments\/[^/]+\/$/, () => ATTACHMENT],
    [/^\/v0\/attachments\/$/, () => page([ATTACHMENT], holding)],
    [/^\/v0\/attachment-libraries\/$/, () => list([ATTACHMENT_LIBRARY])],
    // The staff pages' own reads: fixed rows covering each way a row can read, since their contents aren't drawn.
    [/^\/v0\/feature-grants\/declared\/$/, () => list(STAFF_WORLD.declared)],
    [/^\/v0\/feature-grants\/$/, () => page(STAFF_WORLD.grants, holding)],
    [/^\/v0\/feature-settings\/$/, () => list(STAFF_WORLD.settings)],
    // No effects while the world holds no groups, so the baseline's panel is both shown and left out.
    [
      /^\/v0\/feature-changes\/$/,
      () => ({ ...STAFF_WORLD.changes, effects: w.groups.length ? STAFF_WORLD.changes.effects : [] }),
    ],
    [/^\/v0\/notifications\/policies\/$/, () => list(STAFF_WORLD.policies)],
    // One with scopes and one without, as the world holds tokens of its own or not.
    [/^\/v0\/staff-personal-access-tokens\/[^/]+\/$/, () => STAFF_WORLD.tokens[w.tokens.length ? 0 : 1]],
    [/^\/v0\/staff-personal-access-tokens\/$/, () => page(STAFF_WORLD.tokens, holding)],
    [/^\/v0\/support-sessions\/$/, () => page(STAFF_WORLD.supportSessions, holding)],
{%- if cookiecutter.invitations != "excluded" %}
    // A group the reader can see beside the one they can't, whenever there are groups to see.
    [
      /^\/v0\/invitations\/[^/]+\/$/,
      () =>
        w.groups.length
          ? { ...STAFF_WORLD.invitations[0], grants_groups: ['g-hidden', w.groups[0].id] }
          : STAFF_WORLD.invitations[1],
    ],
    [/^\/v0\/join-links\/[^/]+\/$/, () => STAFF_WORLD.joinLinks[w.groups.length ? 0 : 1]],
{%- endif %}
    // Last, so every route above keeps the place `down` names it by.
    [/^\/v0\/users\/[^/]+\/second-factor\/$/, () => (w.people[0] ?? me).second_factor],
{%- if cookiecutter.webhooks != "excluded" %}
    // The parked one while the world holds endpoints of its own, so a full and an empty world read both.
    [/^\/v0\/staff-webhook-endpoints\/[^/]+\/$/, () => STAFF_WORLD.webhookEndpoints[w.endpoints.length ? 1 : 0]],
    [/^\/v0\/staff-webhook-endpoints\/$/, () => page(STAFF_WORLD.webhookEndpoints, holding)],
    [/^\/v0\/staff-webhook-deliveries\/$/, () => page(STAFF_WORLD.webhookDeliveries, holding)],
{%- endif %}
    // A kind's history comes as a plain list; a task's and a support session's come a page at a time. Each detail is
    // the one kind of row or the other as the world holds groups or not, so a full and an empty world read both.
    [/^\/v0\/notifications\/policies\/[^/]+\/history\/$/, () => list(w.history)],
    [/^\/v0\/notifications\/policies\/[^/]+\/$/, () => STAFF_WORLD.policies[w.groups.length ? 0 : 2]],
    // With an action no label names, which shows as the API spells it.
    [/^\/v0\/scheduled-tasks\/[^/]+\/history\/$/, () => page([...w.history, RETIRED_ACTION], holding)],
    [/^\/v0\/support-sessions\/[^/]+\/history\/$/, () => page(w.history, holding)],
    [/^\/v0\/support-sessions\/[^/]+\/$/, () => STAFF_WORLD.supportSessions[w.groups.length ? 0 : 1]],
{%- if cookiecutter.billing != "excluded" %}
    [/^\/v0\/store-events\/types\/$/, () => [{ name: 'RENEWAL', label: 'Renewal' }]],
    [/^\/v0\/store-events\/[^/]+\/$/, () => STAFF_WORLD.storeEvents[w.groups.length ? 0 : 1]],
    [/^\/v0\/store-events\/$/, () => page(STAFF_WORLD.storeEvents, holding)],
{%- endif %}
{%- if cookiecutter.legal_documents != "excluded" %}
    [/^\/v0\/document-agreements\/$/, () => list([])],
{%- endif %}
  ]
}

/** Where the API read at `path` sits among the routes, as `down` names it. */
export function placeOf(path: string): number {
  return routesFor(FULL_WORLD, 'member', true).findIndex(([pattern]) => pattern.test(path))
}

/** Every route's place but those of `paths`: a backend with nothing else up. */
export function allDownBut(...paths: string[]): number[] {
  const up = paths.map(placeOf)
  return [...routesFor(FULL_WORLD, 'member', true).keys()].filter((place) => !up.includes(place))
}

function apiBody(path: string, w: World, visitor: Visitor, holding: boolean): unknown {
  const routes = routesFor(w, visitor, holding)
  const found = routes.findIndex(([pattern]) => pattern.test(path))
  if (found >= 0 && w.down.includes(found)) return DOWN
  return found >= 0 ? routes[found][1]() : {}
}

function authBody(path: string, w: World, visitor: Visitor, holding: boolean): [number, unknown] {
  const user = {
    id: w.me.id,
    username: w.me.username ?? undefined,
    email: w.me.email,
    display: w.me.email,
    language: w.me.language,
  }
  const signedIn = !['anonymous', 'finishing signup', 'owing a factor'].includes(visitor)
  if (path.endsWith('/auth/session')) {
    const pending =
      {
        'finishing signup': [{ id: 'provider_signup', is_pending: true }],
        'owing a factor': [{ id: 'mfa_authenticate', is_pending: true, types: ['totp'] }],
      }[visitor as string] ?? []
    return signedIn
      ? [200, { status: 200, data: { user, methods: [] }, meta: { is_authenticated: true } }]
      : [401, { status: 401, data: { flows: [{ id: 'login' }, ...pending] }, meta: { is_authenticated: false } }]
  }
  if (path.endsWith('/auth/provider/signup')) {
    return visitor === 'finishing signup'
      ? [
          200,
          { status: 200, data: { user: { email: w.me.email, username: w.me.username ?? '' }, account: {}, email: [] } },
        ]
      : [409, { status: 409 }]
  }
  if (path.endsWith('/account/authenticators')) return [200, { status: 200, data: holding ? w.authenticators : [] }]
  if (path.endsWith('/account/authenticators/totp')) {
    const answers: Record<string, [number, unknown]> = {
      active: [200, { status: 200, data: { type: 'totp', created_at: 1_700_000_000, last_used_at: null } }],
      unset: [404, { status: 404, meta: { secret: 'JBSWY3DP', totp_url: 'otpauth://totp/x' } }],
      'needs proof': [401, { status: 401, data: { flows: [{ id: 'reauthenticate' }] } }],
      refused: [409, { status: 409, errors: [{ message: 'Verify your address first.', code: 'unverified_email' }] }],
    }
    return answers[w.totp]
  }
  if (path.endsWith('/auth/sessions')) return [200, { status: 200, data: holding ? w.authSessions : [] }]
  if (path.endsWith('/account/email')) return [200, { status: 200, data: holding ? w.emails : [] }]
  if (path.endsWith('/config'))
    return [
      200,
      {
        status: 200,
        data: {
          account: {
            is_open_for_signup: w.signup !== 'closed',
            password_min_length: 12,
            minimum_age: 0,
{%- if cookiecutter.phone != "excluded" %}
            texts_go_to_log: w.textsToLog,
{%- endif %}
          },
          mfa: { supported_types: ['totp', 'recovery_codes', 'webauthn'], passkey_login_enabled: w.passkeys },
        },
      },
    ]
  return [200, { status: 200, data: holding ? [] : [] }]
}

/** Serves `w` to every fetch, as the backend would to `visitor`. */
export function backend(w: World, visitor: Visitor, answering: Answers) {
  return vi.fn(async (input: RequestInfo | URL) => {
    const url = new URL(input instanceof Request ? input.url : String(input))
    if (answering === 'nothing at all' && !url.pathname.endsWith('/auth/session')) return json(503, {})
    const holding = answering === 'everything'
    if (url.hostname.startsWith('auth.')) {
      if (url.pathname.endsWith('/config') && w.signup === 'unreachable') throw new TypeError('fetch failed')
      const [status, body] = authBody(url.pathname, w, visitor, holding)
      const response = json(status, body)
      if (url.pathname.endsWith('/authenticators/totp') && w.totp === 'needs proof')
        response.headers.set('X-Reauthentication-Required', '1')
      return response
    }
    if (!['member', 'staff', 'superuser'].includes(visitor))
      return json(403, { detail: 'Authentication credentials were not provided.' })
    if (url.pathname.startsWith('/v0/device-authorizations/') && !w.device) return json(404, { detail: 'Not found.' })
    const body = apiBody(url.pathname, w, visitor, holding)
    return body === DOWN ? json(503, { detail: 'Unavailable.' }) : json(200, body)
  })
}

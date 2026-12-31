#!/usr/bin/env node
/**
 * Which source files each mutation shard mutates, by folder, and lib/ by what a file is for: a new file is in one
 * already. Every shard runs the whole suite, since a mutant dies to any test.
 *
 *     npx stryker run --mutate "$(node scripts/mutation-shards.mjs lib)"
 */
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

const ROOT = join(import.meta.dirname, '..')

// `--mutate` replaces the config's list rather than narrowing it, so its exclusions are carried over.
const EXCLUDED = JSON.parse(readFileSync(join(ROOT, 'stryker.config.json'), 'utf8')).mutate.filter((pattern) =>
  pattern.startsWith('!')
)

const PROFILE = 'app/(authenticated)/profile/'

function sources(folder) {
  return readdirSync(join(ROOT, folder), { withFileTypes: true }).flatMap((entry) => {
    const file = `${folder}/${entry.name}`
    if (entry.isDirectory()) return entry.name === '__tests__' ? [] : sources(file)
    return /(?<!\.d)\.tsx?$/.test(entry.name) ? [file] : []
  })
}

const screens = sources('app')

// lib/ is too much for one shard. A file none of these name is in `lib`.
const LIB = {
  sign_in: [
{%- if cookiecutter.social_login != "excluded" %}
    'nativeSignIn',
    'socialProviders',
    'useCompleteSignup',
{%- endif %}
    'passkeys',
    'secondFactor',
    'useAuthenticated',
    'useForgotPassword',
    'useLogin',
    'usePasskeys',
    'usePasswordMinLength',
    'useProve',
    'useProveWithSecondFactor',
    'useResetPassword',
    'useTotpSetup',
    'useTwoFactorChallenge',
    'useTwoFactorSettings',
  ],
  // The questions of the way in: a name, an age, an agreement.
  sign_up: [
    'age',
    'ageGate',
{%- if cookiecutter.invitations != "excluded" %}
    'invitation',
    'useAddressCode',
    'useInvitation',
    'useInvitedAs',
{%- endif %}
    'nameRequirement',
    'names',
    'phoneOption',
{%- if cookiecutter.phone != "excluded" %}
    'useVerifyPhone',
{%- endif %}
    'storeAge',
    'useAgeAnswer',
{%- if cookiecutter.legal_documents != "excluded" %}
    'legalDocuments',
    'useAgreements',
{%- endif %}
    'useSignup',
    'useSignupAge',
    'useSignupOpen',
  ],
  account: [
    // Its past and its end, and what is a person's own.
    'formatUserAgent',
    'history',
    'useAccountDeletion',
    'useDeletionScheduled',
    'useHistory',
{%- if cookiecutter.oauth_provider != "excluded" %}
    'applications',
    'useAuthorizedApplications',
    'useDeviceAnswer',
    'useRegisterApplication',
    'useRegisteredApplication',
    'useRegisteredApplications',
{%- endif %}
{%- if cookiecutter.personal_access_tokens != "excluded" %}
    'personalAccessTokens',
    'usePersonalAccessTokens',
{%- endif %}
{%- if cookiecutter.oauth_provider != "excluded" or cookiecutter.personal_access_tokens != "excluded" %}
    'scopes',
{%- endif %}
{%- if cookiecutter.billing != "excluded" %}
    'billing',
    'purchases',
    'useMembership',
{%- endif %}
{%- if cookiecutter.data_export != "excluded" %}
    'saveDataExport',
    'useDataExport',
{%- endif %}
  ],
  // What the profile's screens do.
  settings: [
    'useChangePassword',
{%- if cookiecutter.social_login != "excluded" %}
    'useConnections',
{%- endif %}
    'useEmails',
    'useInbox',
    'useNotificationSettings',
{%- if cookiecutter.phone != "excluded" %}
    'usePhoneNumber',
{%- endif %}
    'useProfileDetails',
{%- if cookiecutter.profile_photo != "excluded" %}
    'useProfilePhoto',
{%- endif %}
    'useSessions',
    'useSettings',
  ],
}

const inLib = (names) => names.map((name) => `lib/${name}.ts`)
const named = inLib(Object.values(LIB).flat())

export const SHARDS = {
  profile: screens.filter((file) => file.startsWith(PROFILE)),
  // Signing in and up, and everything else that is a screen.
  screens: screens.filter((file) => !file.startsWith(PROFILE)),
  // What the screens share, and the theme they are drawn in.
  components: [...sources('components'), ...sources('theme')],
  sign_in: inLib(LIB.sign_in),
  sign_up: inLib(LIB.sign_up),
  account: inLib(LIB.account),
  settings: inLib(LIB.settings),
  // The session, languages, settings, the copy on the device, and whatever is new.
  lib: sources('lib').filter((file) => !named.includes(file)),
}

// `(authenticated)` and `[id]` mean something else in a glob; `?` stands for any one character.
export const mutateFor = (shard) =>
  [...SHARDS[shard].map((file) => file.replace(/[()[\]]/g, '?')), ...EXCLUDED].join(',')

// Only when run as a command: the shard test imports SHARDS.
if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  const shard = process.argv[2] ?? ''
  if (shard === '--json') {
    // CI builds its matrix from this, so a new shard needs no CI change.
    console.log(JSON.stringify(Object.keys(SHARDS)))
  } else if (Object.hasOwn(SHARDS, shard)) {
    console.log(mutateFor(shard))
  } else {
    console.error(`unknown shard ${JSON.stringify(shard)}. one of: ${Object.keys(SHARDS).join(', ')}`)
    process.exit(2)
  }
}

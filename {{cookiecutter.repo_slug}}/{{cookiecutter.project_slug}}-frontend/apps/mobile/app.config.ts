import brand from '@{{ cookiecutter.repo_slug }}/brand/brand.json'

import app from './package.json'
import type { ExpoConfig } from 'expo/config'
{%- if cookiecutter.social_login != "excluded" %}

// Google's picker returns to an iOS app through its iOS client's id, reversed.
const googleIos = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID?.replace(/\.apps\.googleusercontent\.com$/, '')
{%- endif %}

// Here, not in lib/: Expo compiles this file alone, so a TypeScript file it imported would not load.
// The emailed links the app opens in place of the website. The website's /.well-known files name the same paths.
export const LINKED_PATHS = ['/auth/password-reset', '/auth/verify-email'{% if cookiecutter.invitations != "excluded" %}, '/auth/invitation'{% endif %}]

/**
 * What Apple wants of an app that asks for an age range. The app's id needs the capability too, in Apple's developer
 * portal, or no build signs: so only a build whose ACCOUNTS__STORE_AGE_CHECK isn't off claims it.
 */
export function storeAgeEntitlements(check: string): Pick<Platforms['ios'], 'entitlements'> {
  return check === 'off' ? {} : { entitlements: { 'com.apple.developer.declared-age-range': true } }
}

type Platforms = { ios: NonNullable<ExpoConfig['ios']>; android: NonNullable<ExpoConfig['android']> }

/**
 * The website's links this build claims, for each platform whose proof the website serves: iOS once
 * APP_LINKS__APPLE_TEAM_ID is set, Android once APP_LINKS__ANDROID_CERT_SHA256 is. Unset, the link opens the website.
 */
export function withAppLinks(
  { ios, android }: Platforms,
  env: { authOrigin?: string; appleTeamId?: string; androidCertSha256?: string }
): Platforms {
  if (!env.authOrigin) return { ios, android }
  // The website is the auth origin without its subdomain, as lib/config's webOrigin.
  const site = new URL(env.authOrigin).hostname.replace(/^auth\./, '')
  return {
    // webcredentials lets the app use the website's passkeys, whose relying party is the same domain.
    ios: env.appleTeamId ? { ...ios, associatedDomains: [`applinks:${site}`, `webcredentials:${site}`] } : ios,
    android: env.androidCertSha256
      ? {
          ...android,
          intentFilters: [
            {
              action: 'VIEW',
              autoVerify: true,
              data: LINKED_PATHS.map((pathPrefix) => ({ scheme: 'https', host: site, pathPrefix })),
              category: ['BROWSABLE', 'DEFAULT'],
            },
          ],
        }
      : android,
  }
}

const storeAgeCheck = process.env.{{ cookiecutter.config_prefix }}__ACCOUNTS__STORE_AGE_CHECK ?? '{{ cookiecutter.store_age_check }}'

const platforms = withAppLinks(
  {
    ios: {
      // The cookiecutter app_id answer: permanent once the app is in a store.
      bundleIdentifier: '{{ cookiecutter.app_id }}',
      // Raise it, and android.versionCode, for every store upload: a store refuses a number it already has.
      buildNumber: '1',
      supportsTablet: true,
      ...storeAgeEntitlements(storeAgeCheck),
      infoPlist: {
        // HTTPS only, which is exempt: without this, every upload stops on Apple's export-compliance question.
        ITSAppUsesNonExemptEncryption: false,
      },
    },
    android: {
      package: '{{ cookiecutter.app_id }}',
      versionCode: 1,
      // Firebase's google-services.json, which an Android build needs for a push token.
      googleServicesFile: process.env.GOOGLE_SERVICES_FILE,
    },
  },
  {
    authOrigin: process.env.EXPO_PUBLIC_AUTH_ORIGIN,
    appleTeamId: process.env.{{ cookiecutter.config_prefix }}__APP_LINKS__APPLE_TEAM_ID,
    androidCertSha256: process.env.{{ cookiecutter.config_prefix }}__APP_LINKS__ANDROID_CERT_SHA256,
  }
)

const config: ExpoConfig = {
  name: brand.name,
  slug: '{{ cookiecutter.project_slug }}',
  scheme: '{{ cookiecutter.project_slug }}',
  // The project's one version, which scripts/versions.py keeps every package.json at.
  version: app.version,
  // The same source image the web app draws its icons from; Expo makes every size it needs.
  icon: '../../packages/brand/icon.png',
  orientation: 'portrait',
  userInterfaceStyle: 'automatic',
  ...platforms,
  plugins: [
    'expo-router',
    'expo-secure-store',
{%- if cookiecutter.social_login != "excluded" %}
    'expo-apple-authentication',
{%- endif %}
    'expo-notifications',
{%- if cookiecutter.profile_photo != "excluded" %}
    // The library alone: no camera or microphone is ever asked for.
    [
      'expo-image-picker',
      {
        photosPermission: 'Lets you pick a photo for your profile.',
        cameraPermission: false,
        microphonePermission: false,
      },
    ],
{%- endif %}
{%- if cookiecutter.social_login != "excluded" %}
    googleIos
      ? ['@react-native-google-signin/google-signin', { iosUrlScheme: `com.googleusercontent.apps.${googleIos}` }]
      : '@react-native-google-signin/google-signin',
{%- endif %}
    // iOS 27 stops at launch any app that hasn't adopted the scene life cycle; Expo's own prebuild doesn't yet.
    './plugins/withSceneLifecycle',
    ['./plugins/withPlainHttp', { origins: [process.env.EXPO_PUBLIC_API_ORIGIN, process.env.EXPO_PUBLIC_AUTH_ORIGIN] }],
  ],
}

export default config

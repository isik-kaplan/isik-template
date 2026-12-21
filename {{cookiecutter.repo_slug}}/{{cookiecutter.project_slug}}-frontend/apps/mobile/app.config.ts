import brand from '@{{ cookiecutter.repo_slug }}/brand/brand.json'

import app from './package.json'
import type { ExpoConfig } from 'expo/config'
{%- if cookiecutter.social_login != "excluded" %}

// Google's picker returns to an iOS app through its iOS client's id, reversed.
const googleIos = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID?.replace(/\.apps\.googleusercontent\.com$/, '')
{%- endif %}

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
  ios: {
    // The cookiecutter app_id answer: permanent once the app is in a store.
    bundleIdentifier: '{{ cookiecutter.app_id }}',
    // Raise it, and android.versionCode, for every store upload: a store refuses a number it already has.
    buildNumber: '1',
    supportsTablet: true,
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
  plugins: [
    'expo-router',
    'expo-secure-store',
{%- if cookiecutter.social_login != "excluded" %}
    'expo-apple-authentication',
{%- endif %}
    'expo-notifications',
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

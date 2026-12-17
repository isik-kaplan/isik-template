import brand from '@{{ cookiecutter.repo_slug }}/brand/brand.json'

import type { ExpoConfig } from 'expo/config'
{%- if cookiecutter.social_login != "excluded" %}

// Google's picker returns to an iOS app through its iOS client's id, reversed.
const googleIos = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID?.replace(/\.apps\.googleusercontent\.com$/, '')
{%- endif %}

const config: ExpoConfig = {
  name: brand.name,
  slug: '{{ cookiecutter.project_slug }}',
  scheme: '{{ cookiecutter.project_slug }}',
  version: '0.1.0',
  // The same source image the web app draws its icons from; Expo makes every size it needs.
  icon: '../../packages/brand/icon.png',
  orientation: 'portrait',
  userInterfaceStyle: 'automatic',
  ios: {
    // Reverse-DNS: {{ cookiecutter.domain }} becomes {{ cookiecutter.domain.split('.') | reverse | join('.') }}.
    bundleIdentifier: '{{ cookiecutter.domain.split(".") | reverse | join(".") }}.mobile',
    supportsTablet: true,
  },
  android: {
    package: '{{ cookiecutter.domain.split(".") | reverse | join(".") }}.mobile',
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

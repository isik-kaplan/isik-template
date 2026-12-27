import { defineConfig } from 'i18next-cli'
import path from 'path'
import { fileURLToPath } from 'url'

// Absolute, so a run from anywhere checks this app's catalogs.
const here = path.dirname(fileURLToPath(import.meta.url))

// English only: whether a key is used, not whether it is translated (scripts/translations.mjs says that).
export default defineConfig({
  locales: ['en'],
  extract: {
    input: path.join(here, 'src/**/*.{ts,tsx}'),
    ignore: [path.join(here, 'src/**/__tests__/**')],
    output: path.join(here, 'src/locales/{% raw %}{{language}}/{{namespace}}{% endraw %}.json'),
    sort: false,
    indentation: 2,
    // Handed to `t` later as a value, which no static read sees.
    preservePatterns: [
      'auth:adminAnnouncements',
      'auth:adminApplications',
      'auth:adminAttachments',
      'auth:adminDocuments',
      'auth:adminEmailDomains',
      'auth:adminFeatures',
      'auth:adminGroups',
      'auth:adminLabels',
      'auth:adminInvitations',
      'auth:adminJoinLinks',
      'auth:adminLibraries',
      'auth:adminNotifications',
      'auth:adminPeople',
      'auth:adminScheduledTasks',
      'auth:adminSettings',
      'auth:adminStoreEvents',
      'auth:adminSupportSessions',
      'auth:adminTaskRuns',
      'auth:adminTasks',
      'auth:adminTokens',
      'auth:adminWebhooks',
      'auth:scheduledTasksUnit*',
    ],
  },
})

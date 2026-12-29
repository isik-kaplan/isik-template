import { defineConfig } from 'i18next-cli'
import path from 'path'
import { fileURLToPath } from 'url'

// Absolute, so a run from anywhere checks this app's catalog.
const here = path.dirname(fileURLToPath(import.meta.url))

// English only: whether a key is used, not whether it is translated.
export default defineConfig({
  locales: ['en'],
  extract: {
    input: path.join(here, '{app,components,lib}/**/*.{ts,tsx}'),
    output: path.join(here, 'lib/locales/{% raw %}{{language}}{% endraw %}.json'),
    defaultNS: 'translation',
    // One namespace in one file: without this, every key is filed under `translation.`.
    nsSeparator: false,
    sort: false,
    indentation: 2,
    // Handed to `t` as values, which no static read sees: the profile links, and where else a plan was bought.
    preservePatterns: ['profile*LinkLabel'{% if cookiecutter.billing != "excluded" %}, 'membershipIn*Store'{% endif %}],
  },
})

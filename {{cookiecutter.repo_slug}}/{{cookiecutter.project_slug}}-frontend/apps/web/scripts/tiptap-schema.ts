/**
 * Writes the schema the backend checks rich text against, from the editor's own extensions:
 *
 *   node scripts/tiptap-schema.ts [--check]
 *
 * --check writes nothing and fails when the committed file is stale.
 */
import { richTextExtensions } from '../src/lib/richTextExtensions.ts'
import { writeProseMirrorSchema } from '@isikk/core/node'
import { exportTiptapSchema } from '@isikk/core/richtext'
import path from 'node:path'

const SCHEMA = path.join(import.meta.dirname, '../../../../{{ cookiecutter.project_slug }}/richtext/tiptap-schema.json')

await writeProseMirrorSchema(await exportTiptapSchema(richTextExtensions), SCHEMA, {
  check: process.argv.includes('--check'),
})

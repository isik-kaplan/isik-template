#!/usr/bin/env node
// Fails unless src/gated.json says what the API document (argv[2]) marks x-reauthentication. An operation the list
// names that this project doesn't serve - a feature it left out - is fine; one it serves must be gated as listed.
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const LIST = path.join(path.dirname(fileURLToPath(import.meta.url)), 'src/gated.json')
const listed = JSON.parse(readFileSync(LIST, 'utf8'))
const document = JSON.parse(readFileSync(process.argv[2], 'utf8'))

const served = new Map()
for (const [route, operations] of Object.entries(document.paths))
  for (const [method, operation] of Object.entries(operations))
    if (operation && typeof operation === 'object') served.set(`${method.toUpperCase()} ${route}`, operation)

const problems = []
for (const [name, operation] of served) {
  const gate = operation['x-reauthentication']
  if (gate === undefined) {
    if (Object.hasOwn(listed, name)) problems.push(`${name} is listed as gated, but the backend no longer gates it.`)
    continue
  }
  const expected = gate === true ? null : gate
  if (!Object.hasOwn(listed, name)) problems.push(`${name} is gated by the backend, but not listed.`)
  else if (JSON.stringify(listed[name]) !== JSON.stringify(expected))
    problems.push(`${name} is gated on ${JSON.stringify(expected)}, but listed as ${JSON.stringify(listed[name])}.`)
}
// An empty document would pass anything.
if (served.size === 0) problems.push('the document serves no operation, so nothing was checked.')

for (const problem of problems) console.error(`openapi-check: ${problem}`)
if (problems.length) {
  console.error(`               Bring ${LIST} in line with the backend's reauthentication_acts.`)
  process.exitCode = 1
}

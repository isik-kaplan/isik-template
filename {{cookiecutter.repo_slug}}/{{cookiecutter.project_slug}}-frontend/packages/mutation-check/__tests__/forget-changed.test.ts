import { forgetChanged } from '../forget-changed.mjs'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const SOURCES: Record<string, string> = { 'a.test.ts': 'a', 'b.test.ts': 'b' }

const mutant = (id: string, status: string, coveredBy?: string[], killedBy?: string[]) => ({
  id,
  status,
  coveredBy,
  killedBy,
})

const report = {
  files: {
    'lib/one.ts': {
      source: 'one',
      mutants: [
        mutant('killed by a', 'Killed', ['1', '2'], ['1']),
        mutant('killed by b', 'Killed', ['1', '2'], ['2']),
        mutant('survived both', 'Survived', ['1', '2']),
        mutant('survived b', 'Survived', ['2']),
        mutant('reached by none', 'NoCoverage'),
      ],
    },
  },
  testFiles: {
    'a.test.ts': { source: 'a', tests: [{ id: '1' }] },
    'b.test.ts': { source: 'b', tests: [{ id: '2' }] },
  },
}

const left = (now: Record<string, string>, given: Parameters<typeof forgetChanged>[0] = report) => {
  const { report: kept, forgotten } = forgetChanged(given, (file: string) => now[file] ?? null)
  return { ids: kept.files['lib/one.ts'].mutants.map(({ id }: { id: string }) => id), forgotten }
}

describe('forgetChanged', () => {
  it('keeps everything while no test file changed, or none is known', () => {
    expect(left(SOURCES).forgotten).toBe(0)
    expect(left({}, { files: report.files }).ids).toHaveLength(5)
  })

  it.each([
    ['changed', { ...SOURCES, 'a.test.ts': 'a, one row of its table changed' }],
    ['gone', { 'b.test.ts': 'b' }],
  ])('drops what a %s test file killed, and what survived it', (_, now) => {
    expect(left(now)).toEqual({ ids: ['killed by b', 'survived b', 'reached by none'], forgotten: 2 })
  })

  it('drops a timeout whatever changed, so a slow run is not held against the next', () => {
    const mutants = [mutant('timed out', 'Timeout', ['1']), mutant('killed by a', 'Killed', ['1'], ['1'])]

    expect(left(SOURCES, { ...report, files: { 'lib/one.ts': { source: 'one', mutants } } })).toEqual({
      ids: ['killed by a'],
      forgotten: 1,
    })
  })

  it('rewrites the saved file, and says so where there is none', () => {
    const folder = mkdtempSync(path.join(tmpdir(), 'forget-'))
    const run = () =>
      execFileSync(process.execPath, [path.resolve(__dirname, '../forget-changed.mjs'), 'saved.json'], {
        cwd: folder,
        encoding: 'utf8',
      })
    expect(run()).toContain('nothing saved')

    writeFileSync(path.join(folder, 'saved.json'), JSON.stringify(report))
    writeFileSync(path.join(folder, 'a.test.ts'), 'a')
    expect(run()).toContain('3 saved verdict(s)')
    const saved = JSON.parse(readFileSync(path.join(folder, 'saved.json'), 'utf8'))
    expect(saved.files['lib/one.ts'].mutants.map(({ id }: { id: string }) => id)).toEqual([
      'killed by a',
      'reached by none',
    ])
  })
})

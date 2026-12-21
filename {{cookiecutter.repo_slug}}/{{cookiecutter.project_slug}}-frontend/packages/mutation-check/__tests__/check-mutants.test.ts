import { fingerprint } from '../judge-mutants.mjs'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

// Run as a process: its contract is the exit code and output.
const SCRIPT = join(import.meta.dirname, '../check-mutants.mjs')
const SOURCE = ['export const a = 1 + 2', 'export const b = 3 - 4']

let app: string

function mutant(line: number, status: string) {
  return {
    mutatorName: 'ArithmeticOperator',
    status,
    replacement: '?',
    location: { start: { line, column: 18 }, end: { line, column: 23 } },
  }
}

function entry(line: number) {
  return {
    mutator: 'ArithmeticOperator',
    fingerprint: fingerprint(SOURCE, mutant(line, '').location),
    reason: ['equivalent mutant: both sides of this sum are constants nothing reads.'],
  }
}

function arrange(mutants: ReturnType<typeof mutant>[] | null, catalog?: object) {
  if (mutants) {
    mkdirSync(join(app, 'reports/mutation'), { recursive: true })
    writeFileSync(join(app, 'reports/mutation/mutation.json'), JSON.stringify({ files: { 'src/a.ts': { mutants } } }))
  }
  if (catalog) writeFileSync(join(app, 'mutation-exemptions.json'), JSON.stringify(catalog))
}

function check(...flags: string[]) {
  return run(app, ...flags)
}

function run(...args: string[]) {
  try {
    return { out: execFileSync('node', [SCRIPT, ...args], { encoding: 'utf8', stdio: 'pipe' }), code: 0 }
  } catch (error) {
    const failure = error as { stdout: string; stderr: string; status: number }
    return { out: failure.stdout + failure.stderr, code: failure.status }
  }
}

describe('check-mutants', () => {
  beforeEach(() => {
    app = mkdtempSync(join(tmpdir(), 'check-mutants-'))
    mkdirSync(join(app, 'src'))
    writeFileSync(join(app, 'src/a.ts'), SOURCE.join('\n'))
  })

  afterEach(() => {
    rmSync(app, { recursive: true, force: true })
  })

  it('fails when Stryker left no report to check', () => {
    const { out, code } = check()

    expect(code).toBe(1)
    expect(out).toContain('did "stryker run" produce a JSON report?')
  })

  it('passes every mutant killed or exempt, with no catalog file at all', () => {
    arrange([mutant(1, 'Killed')])

    expect(check()).toEqual({
      out:
        'no unexplained survivors or stale exemptions (1 mutants total, 0 alive and all exempt)\n' +
        'over the 1 file(s) this run mutated only - not a sweep; CI checks with --shard\n',
      code: 0,
    })
  })

  it('passes a survivor the catalog excuses', () => {
    arrange([mutant(1, 'Killed'), mutant(2, 'Survived')], { 'src/a.ts': [entry(2)] })

    expect(check()).toMatchObject({ code: 0, out: expect.stringContaining('2 mutants total, 1 alive') })
  })

  it('fails a survivor nothing excuses, naming where it is', () => {
    arrange([mutant(2, 'Survived')])

    const { out, code } = check()

    expect(code).toBe(1)
    expect(out).toContain('1 mutant(s) survived with no exemption on record')
    expect(out).toContain(`src/a.ts:2:18  ArithmeticOperator  (fingerprint ${entry(2).fingerprint})`)
  })

  it('fails an exemption whose mutant now dies, saying to remove it', () => {
    arrange([mutant(1, 'Killed'), mutant(2, 'Survived')], { 'src/a.ts': [entry(1), entry(2)] })

    const { out, code } = check()

    expect(code).toBe(1)
    expect(out).toContain('1 exemption(s) excuse no surviving mutant any more')
    expect(out).toContain(`src/a.ts  ArithmeticOperator  (fingerprint ${entry(1).fingerprint})`)
    expect(out).toContain('Remove the entry from mutation-exemptions.json')
    expect(out).not.toContain('survived with no exemption')
  })

  it('fails a catalog that names a file no longer on disk', () => {
    arrange([mutant(1, 'Killed')], { 'src/gone.ts': [entry(1)] })

    const { out, code } = check()

    expect(code).toBe(1)
    expect(out).toContain('names 1 file(s) that no longer exist')
    expect(out).toContain('  src/gone.ts\n')
  })

  it('passes an exemption excusing two mutants of one line, but says so', () => {
    arrange([mutant(1, 'Survived'), mutant(1, 'Survived')], { 'src/a.ts': [entry(1)] })

    const { out, code } = check()

    expect(code).toBe(0)
    expect(out).toContain('1 exemption(s) match more mutants than they have entries')
    expect(out).toContain(`src/a.ts  ArithmeticOperator  (fingerprint ${entry(1).fingerprint})  2 mutants`)
  })

  it('fails a mutant that never ran, saying the run measured less than it reports', () => {
    arrange([mutant(1, 'Killed'), mutant(2, 'RuntimeError')])

    const { out, code } = check()

    expect(code).toBe(1)
    expect(out).toContain('1 mutant(s) neither ran nor died - the run measured less than it reports')
    expect(out).toContain('src/a.ts:2:18  ArithmeticOperator  status: RuntimeError')
  })

  it('fails an exemption whose reason is no reason', () => {
    arrange([mutant(2, 'Survived')], { 'src/a.ts': [{ ...entry(2), reason: ['not worth testing'] }] })

    const { out, code } = check()

    expect(code).toBe(1)
    expect(out).toContain('1 exemption(s) give no reason no test can kill them')
    expect(out).toContain(`src/a.ts  ArithmeticOperator  (fingerprint ${entry(2).fingerprint})`)
  })

  it('fails an inline directive in a file the run mutated', () => {
    writeFileSync(join(app, 'src/a.ts'), [...SOURCE, '// Stryker disable all'].join('\n'))
    arrange([mutant(1, 'Killed')])

    const { out, code } = check()

    expect(code).toBe(1)
    expect(out).toContain('1 inline Stryker directive(s) - exemptions belong in mutation-exemptions.json')
    expect(out).toContain('  src/a.ts:3\n')
  })

  it('judges a scoped run by the files it mutated alone, and says it is not a sweep', () => {
    // src/b.ts's exemption is for a run that mutates it; this one did not.
    writeFileSync(join(app, 'src/b.ts'), SOURCE.join('\n'))
    arrange([mutant(1, 'Killed'), mutant(2, 'Survived')], { 'src/a.ts': [entry(2)], 'src/b.ts': [entry(2)] })

    const { out, code } = check()

    expect(code).toBe(0)
    expect(out).toContain('over the 1 file(s) this run mutated only - not a sweep')
  })

  describe('--shard', () => {
    // src/a.ts is the auth shard's, src/b.ts the ui shard's; both carry an exemption.
    beforeEach(() => {
      mkdirSync(join(app, 'scripts'))
      writeFileSync(
        join(app, 'scripts/mutation-shards.mjs'),
        "export const SHARDS = { auth: ['src/a.ts', 'src/quiet.ts'], ui: ['src/b.ts'] }\n"
      )
      writeFileSync(join(app, 'src/b.ts'), SOURCE.join('\n'))
    })

    it('fails a report missing a file the shard owes an answer for, naming it', () => {
      arrange([mutant(1, 'Killed')], { 'src/b.ts': [entry(2)] })
      writeFileSync(
        join(app, 'scripts/mutation-shards.mjs'),
        "export const SHARDS = { auth: ['src/a.ts', 'src/b.ts'] }\n"
      )

      const { out, code } = check('--shard', 'auth')

      expect(code).toBe(1)
      expect(out).toContain('1 file(s) the auth shard owes an answer for are not in the report:\n\n  src/b.ts\n')
      expect(out).not.toContain('excuse no surviving mutant')
    })

    it("passes a report holding every file the shard's exemptions name, whatever other shards owe", () => {
      arrange([mutant(1, 'Killed'), mutant(2, 'Survived')], { 'src/a.ts': [entry(2)], 'src/b.ts': [entry(2)] })

      const { out, code } = check('--shard', 'auth')

      expect(code).toBe(0)
      expect(out).toContain('2 mutants total')
      expect(out).not.toContain('not a sweep')
    })

    it('owes every exempted file for the whole tree, without reading the shards', () => {
      rmSync(join(app, 'scripts'), { recursive: true })
      arrange([mutant(1, 'Killed'), mutant(2, 'Survived')], { 'src/a.ts': [entry(2)], 'src/b.ts': [entry(2)] })

      const { out, code } = check('--shard', 'all')

      expect(code).toBe(1)
      expect(out).toContain('1 file(s) the whole tree owes an answer for are not in the report:\n\n  src/b.ts\n')
    })

    it('fails a shard it does not know, naming the ones it does', () => {
      arrange([mutant(1, 'Killed')])

      const { out, code } = check('--shard', 'nope')

      expect(code).toBe(1)
      expect(out).toContain('unknown shard "nope". one of: all, auth, ui')
    })

    it('knows no shard at all in an app with no shard list', () => {
      rmSync(join(app, 'scripts'), { recursive: true })
      arrange([mutant(1, 'Killed')])

      expect(check('--shard', 'auth')).toMatchObject({ code: 1, out: 'unknown shard "auth". one of: all, \n' })
    })

    it('reads the app from before the flag as well as after it', () => {
      arrange([mutant(1, 'Killed')])

      expect(run('--shard', 'all', app)).toMatchObject({ code: 0 })
    })
  })
})

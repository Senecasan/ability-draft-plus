import { execFileSync } from 'node:child_process'
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const generator = resolve(process.cwd(), 'scripts/generate-ability-damage-profiles.mjs')

async function fixture() {
  const root = await mkdtemp(join(tmpdir(), 'adp-damage-generator-'))
  const sourceRoot = join(root, 'dotaconstants')
  const buildDir = join(sourceRoot, 'build')
  await mkdir(buildDir, { recursive: true })

  const tagsPath = join(root, 'ability_tags.json')
  const sourcePath = join(buildDir, 'abilities.json')
  const overridesPath = join(root, 'overrides.json')

  await writeFile(tagsPath, JSON.stringify({
    abilities: {
      fireball: { tags: ['nuke'] },
      blink: { tags: ['mobility'] },
    },
  }, null, 2) + '\n')
  await writeFile(sourcePath, JSON.stringify({ fireball: { id: 1 }, blink: { id: 2 } }))
  execFileSync('git', ['init', '-q', sourceRoot])
  execFileSync('git', ['-C', sourceRoot, 'config', 'user.email', 'tests@example.invalid'])
  execFileSync('git', ['-C', sourceRoot, 'config', 'user.name', 'Generator Tests'])
  execFileSync('git', ['-C', sourceRoot, 'add', 'build/abilities.json'])
  execFileSync('git', ['-C', sourceRoot, 'commit', '-qm', 'Fixture source'])
  const revision = execFileSync('git', ['-C', sourceRoot, 'rev-parse', 'HEAD'], {
    encoding: 'utf8',
  }).trim()

  const profile = {
    components: [{ type: 'magical', mechanism: 'direct', damageAttribution: 'ability_owner' }],
    verified: true,
    source: 'manual_review',
    sourcePatch: '7.42a',
    evidence: 'Reviewed against the ability description and in-game behavior.',
  }
  const writeOverrides = async (overrides: Record<string, unknown>) => {
    await writeFile(overridesPath, JSON.stringify({
      sourceRepository: 'odota/dotaconstants',
      sourceRevision: revision,
      abilities: overrides,
    }, null, 2) + '\n')
  }
  const run = (...args: string[]) => {
    try {
      return execFileSync(process.execPath, [
        generator,
        '--tags', tagsPath,
        '--source', sourcePath,
        '--overrides', overridesPath,
        ...args,
      ], { encoding: 'utf8' })
    } catch (error) {
      const details = error instanceof Error && 'stderr' in error
        ? String(error.stderr)
        : String(error)
      throw new Error(details)
    }
  }

  return {
    root, tagsPath, sourcePath, overridesPath, revision, profile, writeOverrides, run,
    cleanup: () => rm(root, { recursive: true, force: true }),
  }
}

describe('generate-ability-damage-profiles', () => {
  it(
    'checks an empty manifest without requiring a sibling dotaconstants checkout',
    async () => {
      const f = await fixture()
      try {
        await f.writeOverrides({})
        await rm(join(f.root, 'dotaconstants'), { recursive: true, force: true })
        expect(f.run('--check')).toContain('0 verified profiles')
      } finally {
        await f.cleanup()
      }
    },
    15_000,
  )

  it('check mode ignores JSON indentation and trailing-newline differences', async () => {
    const f = await fixture()
    try {
      await f.writeOverrides({ fireball: f.profile })
      f.run()
      const generated = JSON.parse(await readFile(f.tagsPath, 'utf8'))
      await writeFile(f.tagsPath, JSON.stringify(generated, null, 1))
      expect(f.run('--check')).toContain('1 verified profiles')
    } finally {
      await f.cleanup()
    }
  })

  it('emits only explicitly reviewed profiles and check accepts current output', async () => {
    const f = await fixture()
    try {
      await f.writeOverrides({ fireball: f.profile })
      f.run()
      const generated = JSON.parse(await readFile(f.tagsPath, 'utf8'))
      expect(generated.abilities.fireball.damage).toMatchObject({
        components: [{ type: 'magical', mechanism: 'direct', damageAttribution: 'ability_owner' }],
        verified: true,
        source: 'manual_review',
      })
      expect(generated.abilities.blink.damage).toBeUndefined()
      expect(f.run('--check')).toContain('1 verified profiles')
    } finally {
      await f.cleanup()
    }
  })

  it('rejects a manifest that declares a different source repository', async () => {
    const f = await fixture()
    try {
      await f.writeOverrides({ fireball: f.profile })
      const manifest = JSON.parse(await readFile(f.overridesPath, 'utf8'))
      manifest.sourceRepository = 'untrusted/fork'
      await writeFile(f.overridesPath, JSON.stringify(manifest))
      expect(() => f.run()).toThrow(/sourceRepository/)
    } finally {
      await f.cleanup()
    }
  })

  it('rejects a manifest pinned to a different source revision', async () => {
    const f = await fixture()
    try {
      await f.writeOverrides({ fireball: f.profile })
      const manifest = JSON.parse(await readFile(f.overridesPath, 'utf8'))
      manifest.sourceRevision = '0'.repeat(40)
      await writeFile(f.overridesPath, JSON.stringify(manifest))
      expect(() => f.run()).toThrow(/revision mismatch/)
    } finally {
      await f.cleanup()
    }
  })

  it('rejects a locally modified source snapshot', async () => {
    const f = await fixture()
    try {
      await f.writeOverrides({ fireball: f.profile })
      await writeFile(f.sourcePath, JSON.stringify({ fireball: { id: 99 }, blink: { id: 2 } }))
      expect(() => f.run()).toThrow(/local changes/)
    } finally {
      await f.cleanup()
    }
  })

  it('verifies source bytes even when Git is told to assume the file is unchanged', async () => {
    const f = await fixture()
    try {
      await f.writeOverrides({ fireball: f.profile })
      execFileSync('git', ['-C', join(f.root, 'dotaconstants'), 'update-index', '--assume-unchanged', 'build/abilities.json'])
      await writeFile(f.sourcePath, JSON.stringify({ fireball: { id: 99 }, blink: { id: 2 } }))
      expect(() => f.run()).toThrow(/does not match the pinned commit content/)
    } finally {
      await f.cleanup()
    }
  })

  it('rejects malformed tag entries and unknown command-line options', async () => {
    const f = await fixture()
    try {
      await f.writeOverrides({ fireball: f.profile })
      const tags = JSON.parse(await readFile(f.tagsPath, 'utf8'))
      tags.abilities.fireball = null
      await writeFile(f.tagsPath, JSON.stringify(tags))
      expect(() => f.run()).toThrow(/must be an object/)
      expect(() => f.run('--typo')).toThrow(/Unknown option/)
    } finally {
      await f.cleanup()
    }
  })

  it('rejects unverified or malformed profiles', async () => {
    const f = await fixture()
    try {
      await f.writeOverrides({
        fireball: { ...f.profile, verified: false },
      })
      expect(() => f.run()).toThrow(/explicitly verified/)
      await f.writeOverrides({
        fireball: {
          ...f.profile,
          components: [
            { type: 'magical', mechanism: 'direct' },
            { type: 'magical', mechanism: 'direct' },
          ],
        },
      })
      expect(() => f.run()).toThrow(/Duplicate damage component/)
      await f.writeOverrides({
        fireball: {
          ...f.profile,
          components: [{ type: 'lightning', mechanism: 'direct' }],
        },
      })
      expect(() => f.run()).toThrow(/Invalid damage component/)
      await f.writeOverrides({
        fireball: {
          ...f.profile,
          components: [{ type: 'magical', mechanism: 'direct', damageAttribution: 'other' }],
        },
      })
      expect(() => f.run()).toThrow(/Invalid damage attribution/)
      await f.writeOverrides({
        missing_ability: f.profile,
      })
      expect(() => f.run()).toThrow(/absent from ability_tags/)
    } finally {
      await f.cleanup()
    }
  })

  it('fails check mode when generated metadata is stale', async () => {
    const f = await fixture()
    try {
      await f.writeOverrides({ fireball: f.profile })
      f.run()
      await writeFile(f.tagsPath, JSON.stringify({
        abilities: { fireball: { tags: ['nuke'] }, blink: { tags: ['mobility'] } },
      }, null, 2) + '\n')
      expect(() => f.run('--check')).toThrow()
    } finally {
      await f.cleanup()
    }
  })
})

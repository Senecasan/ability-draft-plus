import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { getInnateAbilityMechanics } from '@core/domain/innate-ability-mechanics'
import { HERO_MODEL_MECHANIC_FACTS } from '@core/domain/hero-model-mechanic-facts'
import { adaptLegacyAbilityMechanics } from '@core/domain/legacy-mechanic-adapter'
import { MECHANIC_FACT_SCHEMA_VERSION } from '@core/domain/mechanic-fact-model'
import { createMechanicFactsService } from '../../../../src/main/services/mechanic-facts-service'

vi.mock('electron', () => ({
  app: {
    isPackaged: false,
    getAppPath: () => process.cwd(),
  },
}))

vi.mock('electron-log/main', () => ({
  default: {
    scope: () => ({
      info: vi.fn(),
      warn: vi.fn(),
    }),
  },
}))

describe('createMechanicFactsService', () => {
  const directories: string[] = []

  afterEach(async () => {
    await Promise.all(
      directories.splice(0).map((directory) => rm(directory, { recursive: true, force: true })),
    )
  })

  async function createDataDirectory() {
    const directory = await mkdtemp(join(tmpdir(), 'ability-draft-mechanics-'))
    directories.push(directory)

    const facts = [
      ...adaptLegacyAbilityMechanics('bane_nightmare', getInnateAbilityMechanics('bane_nightmare')),
      ...adaptLegacyAbilityMechanics('tinker_rearm', getInnateAbilityMechanics('tinker_rearm')),
      ...HERO_MODEL_MECHANIC_FACTS,
    ].map((fact) => ({
      ...fact,
      patch: { ...fact.patch, verifiedThrough: fact.patch.verifiedFrom },
    }))
    const dataset = {
      schemaVersion: MECHANIC_FACT_SCHEMA_VERSION,
      facts,
    }
    const manifest = {
      schemaVersion: 1,
      datasetFile: 'mechanic_facts.json',
      generatedFrom:
        'src/core/domain/innate-ability-mechanics.ts + src/core/domain/hero-model-mechanic-facts.ts',
      abilityCount: 2,
      abilityDraftAbilityCount: 2,
      factCount: facts.length,
      heroModelFactsIncluded: true,
      heroModelFactCount: HERO_MODEL_MECHANIC_FACTS.length,
      heroModelCount: new Set(HERO_MODEL_MECHANIC_FACTS.map((fact) => fact.source.heroName)).size,
      verifiedPatches: [...new Set(facts.map((fact) => fact.patch.verifiedFrom))],
      patchValidityPolicy: 'single_verified_patch_snapshot',
      baselinePatchSource: {
        provider: 'Valve Dota 2 official gameplay patch notes',
        url: 'https://www.dota2.com/newsentry/689774670193362169',
        title: '7.42a Gameplay Patch',
        publishedAt: '2026-11-24',
      },
      notes: 'Fixture dataset with a small reviewed hero-model fact subset.',
    }

    await writeFile(join(directory, 'mechanic_facts.json'), JSON.stringify(dataset), 'utf8')
    await writeFile(
      join(directory, 'mechanic_facts.manifest.json'),
      JSON.stringify(manifest),
      'utf8',
    )
    return directory
  }

  it('loads the validated ability dataset and refreshes the current patch independently', async () => {
    const directory = await createDataDirectory()
    const service = createMechanicFactsService({
      dataDirectory: directory,
      fetchedAt: () => '2026-12-17T11:00:00.000Z',
      fetcher: async (url, signal) => {
        expect(signal).toBeInstanceOf(AbortSignal)
        const request = new URL(url)
        expect(request.searchParams.get('appid')).toBe('570')
        return {
          ok: true,
          status: 200,
          json: async () => ({
            appnews: {
              newsitems: [
                {
                  title: 'Dota 2 Update - 12/7/2026',
                  url: 'https://store.steampowered.com/news/app/570/view/bugfix',
                  date: 1796688000,
                },
                {
                  title: '7.42a Gameplay Patch',
                  url: 'https://www.dota2.com/newsentry/689774670193362169',
                  date: 1795478400,
                },
              ],
            },
          }),
        }
      },
    })

    expect(service).toBeDefined()
    if (!service) throw new Error('Expected the valid mechanic dataset to load.')
    expect(service.getManifest()).toMatchObject({
      abilityCount: 2,
      abilityDraftAbilityCount: 2,
      factCount: service.dataset.factCount,
      heroModelFactsIncluded: true,
      heroModelFactCount: HERO_MODEL_MECHANIC_FACTS.length,
      heroModelCount: 9,
    })
    expect(service.lookup.getAbilityFacts?.('bane_nightmare')).toHaveLength(1)
    const tinkerFacts = service.lookup.getAbilityFacts?.('tinker_rearm') ?? []
    expect(tinkerFacts).toHaveLength(2)
    expect(tinkerFacts.map((fact) => fact.id)).toEqual([
      'tinker_rearm:0:ability_grant',
      'tinker_rearm:1:resource_interaction',
    ])
    expect(tinkerFacts[0]).toMatchObject({
      source: {
        kind: 'ability_grant',
        name: 'tinker_rearm',
        variantId: 'tinker_keen_conveyance',
      },
      effects: [
        { kind: 'ability_grant' },
        { kind: 'ability_grant', abilityName: 'tinker_keen_conveyance' },
      ],
    })
    expect(tinkerFacts[1]).toMatchObject({
      source: { kind: 'ability', name: 'tinker_rearm' },
      trigger: { event: 'channel_completed' },
      effects: [
        {
          kind: 'resource_change',
          resourceName: 'charge',
          resourceOperation: 'restores',
        },
      ],
    })
    expect(service.lookup.getAbilityFacts?.('not_in_dataset')).toBeUndefined()
    expect(service.lookup.getHeroModelFacts?.('phantomlancer')).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: 'phantomlancer:illusory-armaments:caster-or-ally-created',
        }),
      ]),
    )
    expect(service.lookup.getHeroModelFacts?.('deathprophet')).toEqual([
      expect.objectContaining({ id: 'deathprophet:witchcraft:attack-ghost' }),
    ])
    expect(service.lookup.getHeroModelFacts?.('earthshaker')).toEqual([
      expect.objectContaining({ id: 'earthshaker:slugger:death-projectile' }),
    ])
    expect(service.lookup.getHeroModelFacts?.('skywrathmage')).toEqual([
      expect.objectContaining({ id: 'skywrathmage:shield-of-the-scion:damage-stack' }),
    ])
    expect(service.lookup.getHeroModelFacts?.('chen')).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 'chen:zealot:controlled-unit-bonuses' }),
        expect.objectContaining({ id: 'chen:zealot:anointed-zealot' }),
      ]),
    )
    expect(service.lookup.getHeroModelFacts?.('visage')).toEqual([
      expect.objectContaining({ id: 'visage:silent-as-the-grave:flying-movement' }),
    ])
    expect(service.lookup.getHeroModelFacts?.('unknown_hero')).toBeUndefined()
    expect(service.dataset).toMatchObject({
      heroModelFactsAvailable: true,
      heroModelFactCount: HERO_MODEL_MECHANIC_FACTS.length,
      heroModelCount: 8,
    })
    expect(service.lookup.getCurrentPatch?.()).toBeNull()

    const patch = await service.refreshCurrentPatch()
    expect(patch).toMatchObject({ state: 'known', version: '7.42a' })
    expect(service.lookup.getCurrentPatch?.()).toBe('7.42a')
  })

  it('refuses a dataset whose manifest counts do not match the shipped facts', async () => {
    const directory = await createDataDirectory()
    const manifestPath = join(directory, 'mechanic_facts.manifest.json')
    await writeFile(
      manifestPath,
      JSON.stringify({
        schemaVersion: 1,
        datasetFile: 'mechanic_facts.json',
        generatedFrom: 'src/core/domain/innate-ability-mechanics.ts',
        abilityCount: 2,
        abilityDraftAbilityCount: 2,
        factCount: 999,
        verifiedPatches: ['7.42a'],
        patchValidityPolicy: 'single_verified_patch_snapshot',
        baselinePatchSource: {
          provider: 'Valve Dota 2 official gameplay patch notes',
          url: 'https://www.dota2.com/newsentry/689774670193362169',
          title: '7.42a Gameplay Patch',
          publishedAt: '2026-11-24',
        },
        heroModelFactsIncluded: false,
        notes: 'Invalid count fixture.',
      }),
      'utf8',
    )

    expect(createMechanicFactsService({ dataDirectory: directory })).toBeUndefined()
  })

  it('keeps patch context unknown when the authoritative source is unavailable', async () => {
    const directory = await createDataDirectory()
    const service = createMechanicFactsService({
      dataDirectory: directory,
      fetchedAt: () => '2026-12-17T11:00:00.000Z',
      fetcher: async () => ({
        ok: false,
        status: 503,
        json: async () => ({}),
      }),
    })
    if (!service) throw new Error('Expected the valid mechanic dataset to load.')

    await service.refreshCurrentPatch()
    expect(service.getCurrentPatchSnapshot()).toMatchObject({ state: 'unknown' })
    expect(service.lookup.getCurrentPatch?.()).toBeNull()
  })
})

import { describe, expect, it } from 'vitest'
import { HERO_MODEL_MECHANIC_FACTS } from '@core/domain/hero-model-mechanic-facts'
import { getInnateAbilityMechanics } from '@core/domain/innate-ability-mechanics'
import { adaptLegacyAbilityMechanics } from '@core/domain/legacy-mechanic-adapter'
import { createMechanicFactDatasetLookup } from '@core/domain/mechanic-fact-dataset-provider'
import {
  MECHANIC_FACT_SCHEMA_VERSION,
  type MechanicFactDataset,
} from '@core/domain/mechanic-fact-model'
import type { CurrentDotaPatchSnapshot } from '@core/domain/current-dota-patch'

const unknownPatch: CurrentDotaPatchSnapshot = {
  state: 'unknown',
  reason: 'Steam News unavailable',
  fetchedAt: '2026-12-17T11:00:00.000Z',
  source: 'steam-news',
}

describe('createMechanicFactDatasetLookup', () => {
  const abilityFacts = [
    ...adaptLegacyAbilityMechanics('bane_nightmare', getInnateAbilityMechanics('bane_nightmare')),
    ...adaptLegacyAbilityMechanics('tinker_rearm', getInnateAbilityMechanics('tinker_rearm')),
  ]

  it('indexes ability facts and keeps model lookup unavailable for an ability-only dataset', () => {
    const dataset: MechanicFactDataset = {
      schemaVersion: MECHANIC_FACT_SCHEMA_VERSION,
      facts: abilityFacts,
    }
    const patch: CurrentDotaPatchSnapshot = {
      state: 'known',
      version: '7.42a',
      title: '7.42a Gameplay Patch',
      publishedAt: '2026-11-24T00:00:00.000Z',
      sourceUrl: 'https://www.dota2.com/newsentry/689774670193362169',
      fetchedAt: '2026-12-17T11:00:00.000Z',
      source: 'steam-news',
    }
    const result = createMechanicFactDatasetLookup(dataset, () => patch)

    expect(result).toMatchObject({
      abilityCount: 2,
      factCount: abilityFacts.length,
      heroModelFactCount: 0,
      heroModelCount: 0,
      heroModelFactsAvailable: false,
    })
    expect(result.lookup.getAbilityFacts?.('bane_nightmare')).toEqual(
      abilityFacts.filter((fact) => fact.source.name === 'bane_nightmare'),
    )
    expect(result.lookup.getAbilityFacts?.('tinker_rearm')).toEqual(
      abilityFacts.filter((fact) => fact.source.name === 'tinker_rearm'),
    )
    expect(result.lookup.getAbilityFacts?.('missing_ability')).toBeUndefined()
    expect(result.lookup.getHeroModelFacts).toBeUndefined()
    expect(result.lookup.getCurrentPatch?.()).toBe('7.42a')
  })

  it('indexes hero innates by selected model without mixing them into ability facts', () => {
    const dataset: MechanicFactDataset = {
      schemaVersion: MECHANIC_FACT_SCHEMA_VERSION,
      facts: [...abilityFacts, ...HERO_MODEL_MECHANIC_FACTS],
    }
    const result = createMechanicFactDatasetLookup(dataset, () => unknownPatch)

    expect(result).toMatchObject({
      abilityCount: 2,
      factCount: abilityFacts.length + HERO_MODEL_MECHANIC_FACTS.length,
      heroModelFactCount: 11,
      heroModelCount: 9,
      heroModelFactsAvailable: true,
    })
    const phantomLancerFacts = result.lookup.getHeroModelFacts?.('phantomlancer')
    expect(phantomLancerFacts).toHaveLength(2)
    expect(phantomLancerFacts).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: 'phantomlancer:illusory-armaments:caster-or-ally-created',
          source: {
            kind: 'hero_innate',
            name: 'phantomlancer_illusory_armaments',
            heroName: 'phantomlancer',
          },
        }),
        expect.objectContaining({
          id: 'phantomlancer:illusory-armaments:target-copy',
          conditions: expect.arrayContaining([
            { kind: 'target_hero_model', heroName: 'phantomlancer', state: 'required' },
          ]),
        }),
      ]),
    )
    expect(result.lookup.getHeroModelFacts?.('terrorblade')).toEqual([
      expect.objectContaining({ id: 'terrorblade:dark-unity:created-illusions' }),
    ])
    expect(result.lookup.getHeroModelFacts?.('beastmaster')).toEqual([
      expect.objectContaining({ id: 'beastmaster:inner-beast:attack-speed-aura' }),
    ])
    expect(result.lookup.getHeroModelFacts?.('deathprophet')).toEqual([
      expect.objectContaining({ id: 'deathprophet:witchcraft:attack-ghost' }),
    ])
    expect(result.lookup.getHeroModelFacts?.('earthshaker')).toEqual([
      expect.objectContaining({ id: 'earthshaker:slugger:death-projectile' }),
    ])
    expect(result.lookup.getHeroModelFacts?.('skywrathmage')).toEqual([
      expect.objectContaining({ id: 'skywrathmage:shield-of-the-scion:damage-stack' }),
    ])
    expect(result.lookup.getHeroModelFacts?.('chen')).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 'chen:zealot:controlled-unit-bonuses' }),
        expect.objectContaining({ id: 'chen:zealot:anointed-zealot' }),
      ]),
    )
    expect(result.lookup.getHeroModelFacts?.('visage')).toEqual([
      expect.objectContaining({ id: 'visage:silent-as-the-grave:flying-movement' }),
    ])
    expect(result.lookup.getHeroModelFacts?.('bex')).toEqual([
      expect.objectContaining({
        id: 'bex:mouth-of-madness:enemy-spell-damage',
        evidence: { state: 'needs_reproduction', confidence: 'medium', sources: expect.any(Array) },
      }),
    ])
    expect(result.lookup.getHeroModelFacts?.('naga_siren')).toBeUndefined()
    expect(result.lookup.getAbilityFacts?.('phantomlancer_illusory_armaments')).toBeUndefined()
  })

  it('rejects invalid datasets instead of exposing partial or malformed lookup data', () => {
    expect(() =>
      createMechanicFactDatasetLookup(
        { schemaVersion: 999, facts: [] } as unknown as MechanicFactDataset,
        () => unknownPatch,
      ),
    ).toThrow('Cannot create mechanic lookup from an invalid dataset')
  })

  it('keeps current patch unknown until an authoritative snapshot is available', () => {
    let patch: CurrentDotaPatchSnapshot = unknownPatch
    const dataset: MechanicFactDataset = {
      schemaVersion: MECHANIC_FACT_SCHEMA_VERSION,
      facts: abilityFacts,
    }
    const result = createMechanicFactDatasetLookup(dataset, () => patch)
    expect(result.lookup.getCurrentPatch?.()).toBeNull()

    patch = {
      state: 'known',
      version: '7.42a',
      title: '7.42a Gameplay Patch',
      publishedAt: '2026-11-24T00:00:00.000Z',
      sourceUrl: 'https://www.dota2.com/newsentry/689774670193362169',
      fetchedAt: '2026-12-17T11:01:00.000Z',
      source: 'steam-news',
    }
    expect(result.lookup.getCurrentPatch?.()).toBe('7.42a')
  })
})

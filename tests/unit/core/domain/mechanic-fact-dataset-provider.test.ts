import { describe, expect, it } from 'vitest'
import { getInnateAbilityMechanics } from '@core/domain/innate-ability-mechanics'
import { adaptLegacyAbilityMechanics } from '@core/domain/legacy-mechanic-adapter'
import { createMechanicFactDatasetLookup } from '@core/domain/mechanic-fact-dataset-provider'
import { MECHANIC_FACT_SCHEMA_VERSION, type MechanicFactDataset } from '@core/domain/mechanic-fact-model'
import type { CurrentDotaPatchSnapshot } from '@core/domain/current-dota-patch'

describe('createMechanicFactDatasetLookup', () => {
  const facts = [
    ...adaptLegacyAbilityMechanics('bane_nightmare', getInnateAbilityMechanics('bane_nightmare')),
    ...adaptLegacyAbilityMechanics('tinker_rearm', getInnateAbilityMechanics('tinker_rearm')),
  ]
  const dataset: MechanicFactDataset = {
    schemaVersion: MECHANIC_FACT_SCHEMA_VERSION,
    facts,
  }

  it('indexes real ability and ability-grant facts without manufacturing model facts', () => {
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
      factCount: facts.length,
      heroModelFactsAvailable: false,
    })
    expect(result.lookup.getAbilityFacts?.('bane_nightmare')).toEqual(
      facts.filter((fact) => fact.source.name === 'bane_nightmare'),
    )
    expect(result.lookup.getAbilityFacts?.('tinker_rearm')).toEqual(
      facts.filter((fact) => fact.source.name === 'tinker_rearm'),
    )
    expect(result.lookup.getAbilityFacts?.('missing_ability')).toBeUndefined()
    expect(result.lookup.getHeroModelFacts).toBeUndefined()
    expect(result.lookup.getCurrentPatch?.()).toBe('7.42a')
  })

  it('keeps current patch unknown until an authoritative snapshot is available', () => {
    let patch: CurrentDotaPatchSnapshot = {
      state: 'unknown',
      reason: 'Steam News unavailable',
      fetchedAt: '2026-12-17T11:00:00.000Z',
      source: 'steam-news',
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

  it('rejects invalid datasets instead of exposing partial or malformed lookup data', () => {
    expect(() =>
      createMechanicFactDatasetLookup(
        { schemaVersion: 999, facts: [] } as unknown as MechanicFactDataset,
        () => ({
          state: 'unknown',
          reason: 'not loaded',
          fetchedAt: '2026-12-17T11:00:00.000Z',
          source: 'steam-news',
        }),
      ),
    ).toThrow('Cannot create mechanic lookup from an invalid dataset')
  })
})

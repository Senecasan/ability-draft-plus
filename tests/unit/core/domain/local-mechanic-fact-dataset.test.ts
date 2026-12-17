import { describe, expect, it } from 'vitest'
import {
  buildLocalMechanicFactDataset,
  createLocalMechanicFactsProvider,
  resolveOfficialDotaPatch,
  type OfficialDotaGameplayPatchManifest,
} from '@core/domain/local-mechanic-fact-dataset'

const patchManifest: OfficialDotaGameplayPatchManifest = {
  schemaVersion: 1,
  patch: '7.42a',
  checkedAt: '2026-12-17',
  staleAfterDays: 7,
  source: {
    provider: 'valve_official',
    url: 'https://www.dota2.com/news/updates/9016',
    publishedAt: '2026-11-24',
  },
}

describe('local mechanic fact dataset provider', () => {
  it('builds and validates the curated registry dataset and exposes ability facts', () => {
    const dataset = buildLocalMechanicFactDataset()
    const result = createLocalMechanicFactsProvider({
      patchManifest,
      today: '2026-12-17',
      dataset,
    })

    expect(result.validation.valid).toBe(true)
    expect(result.validation.issues).toEqual([])
    expect(result.dataset.schemaVersion).toBe(1)
    expect(result.coverage).toMatchObject({
      source: 'curated_legacy_registry_adapter',
      registryAbilityCount: 94,
      heroModelFacts: 'unavailable',
      currentPatch: 'known',
    })
    expect(result.coverage.canonicalFactCount).toBeGreaterThanOrEqual(107)
    expect(result.patch).toMatchObject({
      state: 'known',
      currentPatch: '7.42a',
      checkedAt: '2026-12-17',
      sourceUrl: 'https://www.dota2.com/news/updates/9016',
      ageDays: 0,
    })
    expect(result.lookup?.getCurrentPatch?.()).toBe('7.42a')
    expect(result.lookup?.getHeroModelFacts).toBeUndefined()

    const nightmare = result.lookup?.getAbilityFacts?.('bane_nightmare')
    expect(nightmare).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          source: expect.objectContaining({ kind: 'ability', name: 'bane_nightmare' }),
          effects: expect.arrayContaining([
            expect.objectContaining({
              kind: 'status',
              status: expect.objectContaining({ id: 'nightmare_sleep', type: 'sleep' }),
            }),
          ]),
        }),
      ]),
    )
    expect(result.lookup?.getAbilityFacts?.('ability_without_a_curated_fact')).toBeUndefined()
  })

  it('keeps canonical facts available but marks the current patch unknown after expiry', () => {
    const result = createLocalMechanicFactsProvider({
      patchManifest,
      today: '2026-12-25',
    })

    expect(result.validation.valid).toBe(true)
    expect(result.patch).toMatchObject({
      state: 'stale',
      currentPatch: null,
      checkedAt: '2026-12-17',
      ageDays: 8,
    })
    expect(result.lookup?.getCurrentPatch?.()).toBeNull()
    expect(result.lookup?.getAbilityFacts?.('bane_nightmare')).toHaveLength(1)
    expect(result.coverage.currentPatch).toBe('unknown')
  })

  it('returns unknown patch state when the manifest is missing or malformed', () => {
    expect(resolveOfficialDotaPatch(undefined, '2026-12-17')).toMatchObject({
      state: 'missing',
      currentPatch: null,
    })
    expect(
      resolveOfficialDotaPatch(
        { ...patchManifest, source: { ...patchManifest.source, url: 'https://example.com/patch' } },
        '2026-12-17',
      ),
    ).toMatchObject({
      state: 'invalid',
      currentPatch: null,
    })
    expect(
      resolveOfficialDotaPatch(
        { ...patchManifest, checkedAt: '2026-12-18' },
        '2026-12-17',
      ),
    ).toMatchObject({
      state: 'invalid',
      currentPatch: null,
      reason: 'Patch manifest checkedAt date is in the future.',
    })
  })

  it('does not inject an invalid fact dataset', () => {
    const result = createLocalMechanicFactsProvider({
      patchManifest,
      today: '2026-12-17',
      dataset: { schemaVersion: 999, facts: [] },
    })

    expect(result.validation.valid).toBe(false)
    expect(result.lookup).toBeUndefined()
    expect(result.coverage.currentPatch).toBe('unknown')
  })
})

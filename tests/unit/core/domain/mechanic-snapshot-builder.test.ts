import { describe, expect, it } from 'vitest'
import type { AbilityDetail, ScanResult, SlotCoordinate } from '@shared/types'
import type { MechanicalFact } from '@core/domain/mechanic-fact-model'
import {
  buildAbilityDraftMechanicSnapshot,
  type BuildAbilityDraftMechanicSnapshotInput,
} from '@core/domain/mechanic-snapshot-builder'
import { validateAbilityDraftMechanicSnapshot } from '@core/domain/mechanic-snapshot-contract'

const patch = {
  state: 'known' as const,
  version: '7.42a',
  title: '7.42a Gameplay Patch',
  publishedAt: '2026-11-24T00:00:00.000Z',
  sourceUrl: 'https://www.dota2.com/newsentry/patch',
  fetchedAt: '2026-12-19T02:00:00.000Z',
  source: 'steam-news' as const,
}

const modelFact: MechanicalFact = {
  id: 'phantom-lancer-innate',
  source: { kind: 'hero_innate', name: 'phantom_rush', heroName: 'phantom_lancer' },
  patch: { verifiedFrom: '7.42a', verifiedThrough: '7.42a' },
  abilityDraftAvailability: 'available',
  trigger: { event: 'ability_cast' },
  effects: [],
  evidence: {
    state: 'verified',
    confidence: 'high',
    sources: [{ sourceType: 'official_game_data', url: 'https://www.dota2.com/data' }],
  },
}

const selectedModel = {
  heroOrder: 2,
  heroName: 'phantom_lancer',
  heroDisplayName: 'Phantom Lancer',
  dbHeroId: 9,
  winrate: 0.52,
  highSkillWinrate: 0.54,
  pickRate: 12,
  hsPickRate: 10,
  identificationConfidence: 0.97,
  identificationSource: 'hero_defining_ability' as const,
}

function coord(x: number): SlotCoordinate {
  return { x, y: 250, width: 60, height: 60, hero_order: 0 }
}

function scan(
  name: string | null,
  x: number,
  options: { boxStd?: number; rejected?: boolean } = {},
): ScanResult {
  return {
    name,
    confidence: name ? 0.98 : 0,
    hero_order: 0,
    ability_order: 0,
    is_ultimate: false,
    coord: coord(x),
    ...(options.boxStd === undefined ? {} : { boxStd: options.boxStd }),
    ...(options.rejected
      ? { rejectedMatch: { bestName: 'candidate_spell', secondName: 'other_spell', margin: 0.001 } }
      : {}),
  }
}

function createInput(
  selectedAbilities: readonly ScanResult[] = [
    scan('disruption', 100),
    scan('reflection', 200),
    scan('summon_razorback', 300),
    scan('firestorm', 400),
  ],
): BuildAbilityDraftMechanicSnapshotInput {
  const abilityOwners: Record<string, number> = {
    disruption: 21,
    reflection: 22,
    summon_razorback: 23,
    firestorm: 24,
  }
  const abilityDetails = new Map<string, AbilityDetail>(
    Object.keys(abilityOwners).map((name, index) => [
      name,
      {
        abilityId: 100 + index,
        name,
        displayName: name,
        heroId: abilityOwners[name],
        winrate: 0.5,
        highSkillWinrate: 0.5,
        pickRate: 1,
        hsPickRate: 1,
        isUltimate: false,
        abilityOrder: index,
      },
    ]),
  )

  return {
    selectedAbilities,
    selectedAbilitySlotCoords: [coord(100), coord(200), coord(300), coord(400)],
    identifiedHeroModels: [selectedModel],
    mySelectedSpotHeroOrder: 0,
    mySelectedModelDbHeroId: null,
    mySelectedModelHeroOrder: null,
    modelAssignments: [{ poolHeroOrder: 2, playerIndex: 0 }],
    heroes: {
      getByAbilityName: (name) =>
        abilityOwners[name] === undefined
          ? null
          : { heroId: abilityOwners[name], heroName: 'source_' + name, heroDisplayName: null },
    },
    abilityDetails,
    heroMetaLookup: {
      getHeroMeta: () => ({
        primaryAttr: 'agi',
        baseStr: 22,
        baseAgi: 26,
        baseInt: 20,
        strGain: 2,
        agiGain: 3,
        intGain: 1.8,
        baseArmor: 1,
        baseHealth: 120,
        baseMana: 75,
        baseAttackMin: 20,
        baseAttackMax: 28,
        attackRate: 1.7,
        projectileSpeed: 0,
        moveSpeed: 285,
        attackRange: 150,
        attackType: 'Melee',
      }),
      getHeroAttackType: () => 'Melee',
    },
    mechanicFacts: {
      getCurrentPatchSnapshot: () => patch,
      getHeroModelFacts: (heroName) => (heroName === 'phantom_lancer' ? [modelFact] : []),
    },
  }
}

describe('buildAbilityDraftMechanicSnapshot', () => {
  it('binds a selected model independently from four foreign ability owners', () => {
    const snapshot = buildAbilityDraftMechanicSnapshot(createInput())

    expect(snapshot.model.modelHeroId).toEqual({ state: 'known', value: 9 })
    expect(snapshot.model.heroName).toEqual({ state: 'known', value: 'phantom_lancer' })
    expect(snapshot.model.innate).toMatchObject({
      state: 'known',
      name: 'phantom_rush',
      verifiedPatch: '7.42a',
    })
    expect(snapshot.abilities.map((slot) => slot.sourceHeroId)).toEqual([
      { state: 'known', value: 21 },
      { state: 'known', value: 22 },
      { state: 'known', value: 23 },
      { state: 'known', value: 24 },
    ])
    expect(validateAbilityDraftMechanicSnapshot(snapshot)).toEqual({ valid: true, issues: [] })
  })

  it('distinguishes confirmed empty, unreadable and unscanned slots without widening quarantine', () => {
    const input = createInput([
      scan('disruption', 100),
      scan(null, 200, { rejected: true }),
      scan(null, 300, { boxStd: 10 }),
    ])
    const snapshot = buildAbilityDraftMechanicSnapshot(input)

    expect(snapshot.abilities.map((slot) => slot.state)).toEqual([
      'picked',
      'unknown',
      'empty_unselected',
      'not_scanned',
    ])
    expect(snapshot.quarantine).toEqual([
      expect.objectContaining({
        target: { scope: 'ability_slot', slotIndex: 1 },
        reasonCode: 'ocr_ambiguity',
      }),
    ])
    expect(validateAbilityDraftMechanicSnapshot(snapshot).valid).toBe(true)
  })

  it('does not turn a missing metadata number into zero', () => {
    const input = createInput()
    input.heroMetaLookup = {
      getHeroMeta: () => ({ projectileSpeed: 0 }),
      getHeroAttackType: () => undefined,
    }
    const snapshot = buildAbilityDraftMechanicSnapshot(input)

    expect(snapshot.model.baseStats.projectileSpeed).toEqual({ state: 'known', value: 0 })
    expect(snapshot.model.baseStats.agility.state).toBe('unknown')
    expect(snapshot.model.attack.attackType.state).toBe('unknown')
  })

  it('keeps the whole model unknown when there are conflicting assignments', () => {
    const input = createInput()
    input.modelAssignments = [
      { poolHeroOrder: 2, playerIndex: 0 },
      { poolHeroOrder: 3, playerIndex: 0 },
    ]
    const snapshot = buildAbilityDraftMechanicSnapshot(input)

    expect(snapshot.model.recognition.state).toBe('unknown')
    expect(snapshot.quarantine).toContainEqual(
      expect.objectContaining({
        target: { scope: 'model' },
        reasonCode: 'model_identity_conflict',
      }),
    )
    expect(validateAbilityDraftMechanicSnapshot(snapshot).valid).toBe(true)
  })
})

import { describe, expect, it } from 'vitest'
import type { ScanResult } from '@shared/types'
import type { IdentifiedHeroModel, MechanicFactsLookup } from '@core/domain/types'
import type { MechanicalFact } from '@core/domain/mechanic-fact-model'
import { buildRuntimeMechanicDraftContext } from '@core/domain/mechanic-draft-context-provider'

function scanSlot(
  heroOrder: number,
  abilityOrder: number,
  name: string | null = null,
  confidence = 0,
): ScanResult {
  return {
    name,
    confidence,
    hero_order: heroOrder,
    ability_order: abilityOrder,
    is_ultimate: false,
    coord: {
      x: heroOrder * 100 + abilityOrder * 10,
      y: 0,
      width: 64,
      height: 64,
      hero_order: heroOrder,
      ability_order: abilityOrder,
    },
  }
}

function seatScan(
  picks: Record<number, Record<number, string>> = {},
  options: {
    missingSlots?: Array<{ heroOrder: number; abilityOrder: number }>
    unreadableSlots?: Array<{ heroOrder: number; abilityOrder: number }>
  } = {},
): ScanResult[] {
  const slots: ScanResult[] = []
  for (let heroOrder = 0; heroOrder < 10; heroOrder += 1) {
    for (let abilityOrder = 0; abilityOrder < 4; abilityOrder += 1) {
      if (
        options.missingSlots?.some(
          (slot) => slot.heroOrder === heroOrder && slot.abilityOrder === abilityOrder,
        )
      ) {
        continue
      }
      const name = picks[heroOrder]?.[abilityOrder] ?? null
      const unreadable = options.unreadableSlots?.some(
        (slot) => slot.heroOrder === heroOrder && slot.abilityOrder === abilityOrder,
      )
      slots.push(scanSlot(heroOrder, abilityOrder, unreadable ? null : name, unreadable ? 0.8 : 0))
    }
  }
  return slots
}

function mechanicFact(
  id: string,
  abilityName: string,
  overrides: Partial<MechanicalFact> = {},
): MechanicalFact {
  return {
    id,
    source: { kind: 'ability', name: abilityName },
    patch: { verifiedFrom: '7.42a' },
    abilityDraftAvailability: 'available',
    trigger: { event: 'ability_cast' },
    effects: [],
    evidence: {
      state: 'verified',
      confidence: 'high',
      sources: [{ sourceType: 'official_game_data', url: 'https://www.dota2.com/' }],
    },
    ...overrides,
  }
}

function model(
  heroOrder = 2,
  heroName = 'phantomlancer',
  dbHeroId = 42,
): IdentifiedHeroModel {
  return {
    heroOrder,
    heroName,
    heroDisplayName: heroName === 'phantomlancer' ? 'Phantom Lancer' : 'Naga Siren',
    dbHeroId,
    winrate: null,
    highSkillWinrate: null,
    pickRate: null,
    hsPickRate: null,
    identificationConfidence: 0.99,
  }
}

function baseInput(overrides: {
  selectedAbilities?: ScanResult[]
  standard?: ScanResult[]
  ultimates?: ScanResult[]
  mySelectedSpotHeroOrder?: number | null
  mySelectedModelDbHeroId?: number | null
  mySelectedModelHeroOrder?: number | null
  identifiedHeroModels?: IdentifiedHeroModel[]
  modelAssignments?: Array<{ poolHeroOrder: number; playerIndex: number }>
  facts?: MechanicFactsLookup
} = {}) {
  return {
    selectedAbilities: overrides.selectedAbilities ?? seatScan(),
    candidatePool: {
      standard: overrides.standard ?? [scanSlot(0, 0, 'candidate_follow_up')],
      ultimates: overrides.ultimates ?? [],
    },
    identifiedHeroModels: overrides.identifiedHeroModels ?? [],
    mySelectedSpotHeroOrder:
      overrides.mySelectedSpotHeroOrder === undefined ? 0 : overrides.mySelectedSpotHeroOrder,
    mySelectedModelDbHeroId: overrides.mySelectedModelDbHeroId ?? null,
    mySelectedModelHeroOrder: overrides.mySelectedModelHeroOrder ?? null,
    modelAssignments: overrides.modelAssignments,
    facts: overrides.facts,
  }
}

describe('buildRuntimeMechanicDraftContext', () => {
  it('binds accepted picks to self, teammate, and opponent and composes against the pool', () => {
    const sourceFact = mechanicFact('source-status', 'picked_self', {
      effects: [
        {
          kind: 'status',
          status: {
            id: 'runtime_root',
            type: 'root',
            disposition: 'debuff',
            targetTeam: 'enemy',
            dispel: 'basic',
          },
        },
      ],
    })
    const followUpFact = mechanicFact('pool-follow-up', 'candidate_follow_up', {
      relationships: [
        {
          kind: 'requires',
          targetStatusId: 'runtime_root',
          targetStatusTeam: 'enemy',
        },
      ],
    })
    const factsByAbility: Record<string, MechanicalFact[]> = {
      picked_self: [sourceFact],
      picked_teammate: [mechanicFact('teammate-picked', 'picked_teammate')],
      picked_opponent: [mechanicFact('opponent-picked', 'picked_opponent')],
      candidate_follow_up: [followUpFact],
    }
    const facts: MechanicFactsLookup = {
      getAbilityFacts: (name) => factsByAbility[name] ?? [],
      getCurrentPatch: () => '7.42a',
    }
    const selectedAbilities = seatScan({
      0: { 0: 'picked_self' },
      1: { 0: 'picked_teammate' },
      5: { 0: 'picked_opponent' },
    })

    const result = buildRuntimeMechanicDraftContext(baseInput({ selectedAbilities, facts }))

    expect(result.context.draftedFacts.map((binding) => [
      binding.fact.source.name,
      binding.ownerSide,
      binding.ownerId,
      binding.ownerRole,
    ])).toEqual([
      ['picked_self', 'friendly', 'seat:0', 'self'],
      ['picked_teammate', 'friendly', 'seat:1', 'teammate'],
      ['picked_opponent', 'enemy', 'seat:5', 'opponent'],
    ])
    expect(result.context.candidateFacts).toEqual([
      expect.objectContaining({
        fact: followUpFact,
        ownerSide: 'friendly',
        ownerId: 'seat:0',
        ownerRole: 'candidate',
      }),
    ])
    expect(result.composition.plans.some((plan) => plan.direction === 'draft_to_pool')).toBe(true)
    expect(result.context.completeness).toMatchObject({
      patch: 'known',
      self: 'known',
      teammates: 'known',
      opponents: 'known',
      candidatePool: 'known',
    })
  })

  it('binds model facts only through the user's explicit selection or an OCR seat assignment', () => {
    const modelFact = mechanicFact('innate-fact', 'phantomlancer_innate', {
      source: {
        kind: 'hero_innate',
        name: 'phantomlancer_innate',
        heroName: 'phantomlancer',
      },
    })
    const teammateModelFact = mechanicFact('naga-innate-fact', 'naga_innate', {
      source: { kind: 'hero_innate', name: 'naga_innate', heroName: 'naga_siren' },
    })
    const facts: MechanicFactsLookup = {
      getAbilityFacts: () => [],
      getHeroModelFacts: (heroName) =>
        heroName === 'phantomlancer' ? [modelFact] : [teammateModelFact],
      getCurrentPatch: () => '7.42a',
    }
    const result = buildRuntimeMechanicDraftContext(
      baseInput({
        selectedAbilities: seatScan({ 1: { 0: 'picked_teammate' }, 5: { 0: 'picked_opponent' } }),
        identifiedHeroModels: [model(), model(3, 'naga_siren', 43)],
        mySelectedModelDbHeroId: 42,
        mySelectedModelHeroOrder: 2,
        modelAssignments: [{ poolHeroOrder: 3, playerIndex: 1 }],
        facts,
      }),
    )

    const self = result.context.self
    expect(self.state).toBe('known')
    if (self.state !== 'known') throw new Error('Expected the self actor to be known.')
    expect(self.value.modelName).toEqual({ state: 'known', value: 'phantomlancer' })
    expect(self.value.facts.map((fact) => fact.id)).toContain('seat:0:innate-fact')

    const teammate = result.context.teammates.items[0]
    const opponent = result.context.opponents.items[0]
    expect(teammate.modelName).toEqual({ state: 'known', value: 'naga_siren' })
    expect(opponent.modelName.state).toBe('unknown')
    expect(teammate.facts.map((fact) => fact.id)).toContain('seat:1:naga-innate-fact')
    expect(opponent.facts.some((fact) => fact.id.includes('innate-fact'))).toBe(false)
    expect(result.coverage).toMatchObject({
      heroModelFacts: 'injected',
      patch: 'known',
    })
  })

  it('preserves partial seat scans and unreadable pool slots', () => {
    const selectedAbilities = seatScan(
      { 0: { 0: 'picked_self' } },
      {
        missingSlots: [{ heroOrder: 1, abilityOrder: 3 }],
        unreadableSlots: [{ heroOrder: 5, abilityOrder: 2 }, { heroOrder: 0, abilityOrder: 3 }],
      },
    )
    const result = buildRuntimeMechanicDraftContext(
      baseInput({
        selectedAbilities,
        standard: [
          scanSlot(0, 0, 'candidate_known'),
          scanSlot(0, 1, null, 0.8),
        ],
        facts: { getAbilityFacts: () => [], getCurrentPatch: () => '7.42a' },
      }),
    )

    expect(result.context.completeness).toMatchObject({
      self: 'partial',
      teammates: 'partial',
      opponents: 'partial',
      candidatePool: 'partial',
    })
  })

  it('does not assign seat ownership or model identity when the drafter seat is unknown', () => {
    const result = buildRuntimeMechanicDraftContext(
      baseInput({
        mySelectedSpotHeroOrder: null,
        identifiedHeroModels: [model()],
        mySelectedModelDbHeroId: 42,
        mySelectedModelHeroOrder: 2,
        facts: {
          getAbilityFacts: (name) =>
            name === 'candidate_follow_up'
              ? [mechanicFact('candidate-fact', 'candidate_follow_up')]
              : [],
          getHeroModelFacts: () => [mechanicFact(
          'model-fact',
          'phantomlancer_innate',
          {
            source: {
              kind: 'hero_innate',
              name: 'phantomlancer_innate',
              heroName: 'phantomlancer',
            },
          },
        )],
        },
      }),
    )

    expect(result.context.completeness).toMatchObject({
      self: 'unknown',
      teammates: 'unknown',
      opponents: 'unknown',
    })
    expect(result.context.draftedFacts).toEqual([])
    expect(result.context.candidateFacts).toHaveLength(1)
  })

  it('does not treat an unpopulated candidate snapshot as a known empty pool', () => {
    const result = buildRuntimeMechanicDraftContext(
      baseInput({
        standard: [],
        ultimates: [],
        facts: { getAbilityFacts: () => [] },
      }),
    )

    expect(result.context.candidatePool).toMatchObject({
      state: 'unknown',
      items: [],
    })
    expect(result.context.completeness.candidatePool).toBe('unknown')
  })

  it('uses the curated legacy ability subset while leaving patch and hero facts unknown', () => {
    const result = buildRuntimeMechanicDraftContext(
      baseInput({
        selectedAbilities: seatScan(),
        standard: [scanSlot(0, 0, 'naga_siren_mirror_image')],
      }),
    )

    expect(result.context.candidateFacts.some(
      (binding) => binding.fact.source.name === 'naga_siren_mirror_image',
    )).toBe(true)
    expect(result.coverage).toEqual({
      abilityFacts: 'legacy_curated_subset',
      heroModelFacts: 'unavailable',
      patch: 'unknown',
    })
    expect(result.context.completeness.patch).toBe('unknown')
  })
})

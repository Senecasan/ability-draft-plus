import { describe, expect, it } from 'vitest'
import mechanicFactData from '../../../../resources/data/mechanic_facts.json'
import type { AbilityDetail, ScanResult, SlotCoordinate } from '@shared/types'
import type { IdentifiedHeroModel, MechanicFactsLookup } from '@core/domain/types'
import type { MechanicFactDataset, MechanicalFact } from '@core/domain/mechanic-fact-model'
import type { CurrentDotaPatchSnapshot } from '@core/domain/current-dota-patch'
import { createMechanicFactDatasetLookup } from '@core/domain/mechanic-fact-dataset-provider'
import { buildRuntimeMechanicDraftContext } from '@core/domain/mechanic-draft-context-provider'
import { buildAbilityDraftMechanicSnapshot } from '@core/domain/mechanic-snapshot-builder'
import { adaptAbilityInteractionRule } from '@core/domain/ability-interaction-fact-adapter'
import { ABILITY_INTERACTION_RULES } from '@core/domain/ability-interaction-rules'

const CURRENT_PATCH_SNAPSHOT: CurrentDotaPatchSnapshot = {
  state: 'known',
  version: '7.42a',
  title: '7.42a Gameplay Patch',
  publishedAt: '2026-11-24T00:00:00.000Z',
  sourceUrl: 'https://www.dota2.com/newsentry/689774670193362169',
  fetchedAt: '2026-12-19T00:00:00.000Z',
  source: 'steam-news',
}

const CANONICAL_MECHANIC_FACTS = createMechanicFactDatasetLookup(
  mechanicFactData as unknown as MechanicFactDataset,
  () => CURRENT_PATCH_SNAPSHOT,
).lookup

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

function model(heroOrder = 2, heroName = 'phantomlancer', dbHeroId = 42): IdentifiedHeroModel {
  return {
    heroOrder,
    heroName,
    heroDisplayName: heroName === 'phantomlancer' ? 'Phantom Lancer' : heroName,
    dbHeroId,
    winrate: null,
    highSkillWinrate: null,
    pickRate: null,
    hsPickRate: null,
    identificationConfidence: 0.99,
  }
}

function baseInput(
  overrides: {
    selectedAbilities?: ScanResult[]
    standard?: ScanResult[]
    ultimates?: ScanResult[]
    mySelectedSpotHeroOrder?: number | null
    mySelectedModelDbHeroId?: number | null
    mySelectedModelHeroOrder?: number | null
    identifiedHeroModels?: IdentifiedHeroModel[]
    modelAssignments?: Array<{ poolHeroOrder: number; playerIndex: number }>
    mechanicSnapshot?: ReturnType<typeof buildAbilityDraftMechanicSnapshot>
    facts?: MechanicFactsLookup
  } = {},
) {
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
    mechanicSnapshot: overrides.mechanicSnapshot,
    facts: overrides.facts,
  }
}

function buildTypedSnapshot(
  names: readonly (string | null)[],
  options: {
    ambiguousSlots?: readonly number[]
    withModel?: boolean
    patchKnown?: boolean
    modelHeroName?: string
    mechanicFacts?: MechanicFactsLookup
  } = {},
): ReturnType<typeof buildAbilityDraftMechanicSnapshot> {
  const selectedAbilitySlotCoords: SlotCoordinate[] = Array.from({ length: 4 }, (_, index) => ({
    x: index * 100 + 10,
    y: 120,
    width: 64,
    height: 64,
    hero_order: 0,
    ability_order: index,
  }))
  const selectedAbilities: ScanResult[] = names.map((name, index) => {
    const ambiguous = options.ambiguousSlots?.includes(index) === true
    return {
      name,
      confidence: name !== null ? 0.99 : ambiguous ? 0.8 : 0,
      hero_order: 0,
      ability_order: index,
      is_ultimate: false,
      coord: selectedAbilitySlotCoords[index],
      ...(ambiguous
        ? {
            rejectedMatch: {
              bestName: 'ambiguous_candidate',
              secondName: 'other_candidate',
              margin: 0.001,
            },
          }
        : name === null
          ? { boxStd: 10 }
          : {}),
    }
  })
  const abilityDetails = new Map<string, AbilityDetail>()
  names.forEach((name, index) => {
    if (name === null) return
    abilityDetails.set(name, {
      abilityId: 100 + index,
      name,
      displayName: name,
      heroId: 900,
      winrate: null,
      highSkillWinrate: null,
      pickRate: null,
      hsPickRate: null,
      isUltimate: false,
      abilityOrder: index,
    })
  })

  const currentPatch =
    options.patchKnown === false
      ? { state: 'unknown' as const, reason: 'Patch snapshot is intentionally unavailable.' }
      : {
          state: 'known' as const,
          version: '7.42a',
          title: '7.42a Gameplay Patch',
          publishedAt: '2026-12-19T00:00:00.000Z',
          sourceUrl: 'https://www.dota2.com/newsentry/patch',
          fetchedAt: '2026-12-19T00:01:00.000Z',
          source: 'steam-news' as const,
        }

  const withModel = options.withModel !== false
  return buildAbilityDraftMechanicSnapshot({
    selectedAbilities,
    selectedAbilitySlotCoords,
    identifiedHeroModels: withModel
      ? [model(2, options.modelHeroName ?? 'phantomlancer')]
      : [],
    mySelectedSpotHeroOrder: 0,
    mySelectedModelDbHeroId: withModel ? 42 : null,
    mySelectedModelHeroOrder: withModel ? 2 : null,
    modelAssignments: [],
    heroes: {
      getByAbilityName: (name) => ({
        heroId: 900,
        heroName: 'ability_source_' + name,
        heroDisplayName: 'Ability Source',
      }),
    },
    abilityDetails,
    mechanicFacts:
      options.mechanicFacts ?? {
        getCurrentPatchSnapshot: () => currentPatch,
        getHeroModelFacts: () => [],
      },
  })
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

    expect(
      result.context.draftedFacts.map((binding) => [
        binding.fact.source.name,
        binding.ownerSide,
        binding.ownerId,
        binding.ownerRole,
      ]),
    ).toEqual([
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

  it('keeps positively identified picked ability names when no mechanic facts are documented', () => {
    const selectedAbilities = seatScan({
      0: { 0: 'jakiro_macropyre', 1: 'jakiro_liquid_fire' },
    })
    const listenerFacts = adaptAbilityInteractionRule(
      ABILITY_INTERACTION_RULES.find(
        (rule) => rule.id === 'jakiro-liquid-frost-owner-damage-events',
      )!,
    )
    const sourceDamage = mechanicFact('torrent-damage', 'kunkka_torrent', {
      trigger: { event: 'damage_dealt' },
      effects: [
        {
          kind: 'damage',
          damage: {
            type: 'magical',
            mechanism: 'periodic',
            attribution: 'ability_owner',
            targetTeam: 'enemy',
            properties: {
              hp_removal: false,
              no_reflection: false,
              item_source: false,
            },
          },
        },
      ],
    })
    const facts: MechanicFactsLookup = {
      getAbilityFacts: (name) =>
        name === 'jakiro_macropyre'
          ? listenerFacts
          : name === 'kunkka_torrent'
            ? [sourceDamage]
            : [],
      getCurrentPatch: () => '7.42a',
    }

    const result = buildRuntimeMechanicDraftContext(
      baseInput({
        selectedAbilities,
        standard: [scanSlot(0, 0, 'kunkka_torrent')],
        facts,
      }),
    )

    expect(result.context.self.state).toBe('known')
    if (result.context.self.state !== 'known') throw new Error('Expected self context.')
    expect(result.context.self.value.pickedAbilityNames).toEqual([
      'jakiro_macropyre',
      'jakiro_liquid_fire',
    ])
    expect([...new Set(result.context.self.value.facts.map((fact) => fact.source.name))]).toEqual([
      'jakiro_macropyre',
    ])
    expect(result.context.self.value.facts).toHaveLength(4)
    expect(
      result.composition.plans.some((plan) =>
        plan.matches.some(
          (match) =>
            match.kind === 'event_reaction' &&
            match.sourceAbilityName === 'kunkka_torrent' &&
            match.candidateAbilityName === 'jakiro_macropyre',
        ),
      ),
    ).toBe(true)
  })

  it('does not let a teammate pick satisfy a required companion ability without facts', () => {
    const selectedAbilities = seatScan({
      0: { 0: 'jakiro_macropyre' },
      1: { 0: 'jakiro_liquid_fire' },
    })
    const listenerFacts = adaptAbilityInteractionRule(
      ABILITY_INTERACTION_RULES.find(
        (rule) => rule.id === 'jakiro-liquid-frost-owner-damage-events',
      )!,
    )
    const sourceDamage = mechanicFact('torrent-damage', 'kunkka_torrent', {
      effects: [
        {
          kind: 'damage',
          damage: {
            type: 'magical',
            mechanism: 'periodic',
            attribution: 'ability_owner',
            targetTeam: 'enemy',
            properties: {
              hp_removal: false,
              no_reflection: false,
              item_source: false,
            },
          },
        },
      ],
    })
    const facts: MechanicFactsLookup = {
      getAbilityFacts: (name) =>
        name === 'jakiro_macropyre'
          ? listenerFacts
          : name === 'kunkka_torrent'
            ? [sourceDamage]
            : [],
      getCurrentPatch: () => '7.42a',
    }

    const result = buildRuntimeMechanicDraftContext(
      baseInput({
        selectedAbilities,
        standard: [scanSlot(0, 0, 'kunkka_torrent')],
        facts,
      }),
    )

    expect(result.context.self.state).toBe('known')
    if (result.context.self.state !== 'known') throw new Error('Expected self context.')
    expect(result.context.self.value.pickedAbilityNames).toEqual(['jakiro_macropyre'])
    expect(
      result.composition.plans
        .flatMap((plan) => plan.matches)
        .filter(
          (match) =>
            match.kind === 'event_reaction' && match.candidateAbilityName === 'jakiro_macropyre',
        ),
    ).toEqual([])
  })

  it("binds model facts only through the user's explicit selection or an OCR seat assignment", () => {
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
        unreadableSlots: [
          { heroOrder: 5, abilityOrder: 2 },
          { heroOrder: 0, abilityOrder: 3 },
        ],
      },
    )
    const result = buildRuntimeMechanicDraftContext(
      baseInput({
        selectedAbilities,
        standard: [scanSlot(0, 0, 'candidate_known'), scanSlot(0, 1, null, 0.8)],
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
          getHeroModelFacts: () => [
            mechanicFact('model-fact', 'phantomlancer_innate', {
              source: {
                kind: 'hero_innate',
                name: 'phantomlancer_innate',
                heroName: 'phantomlancer',
              },
            }),
          ],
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

    expect(
      result.context.candidateFacts.some(
        (binding) => binding.fact.source.name === 'naga_siren_mirror_image',
      ),
    ).toBe(true)
    expect(result.coverage).toEqual({
      abilityFacts: 'legacy_curated_subset',
      heroModelFacts: 'unavailable',
      patch: 'unknown',
    })
    expect(result.context.completeness.patch).toBe('unknown')
  })

  it('uses the typed snapshot as the source for self picks, model, patch, and canonical plans', () => {
    const sourceFact = mechanicFact('typed-snapshot-source', 'snapshot_source', {
      effects: [
        {
          kind: 'status',
          status: {
            id: 'snapshot_root',
            type: 'root',
            disposition: 'debuff',
            targetTeam: 'enemy',
            dispel: 'basic',
          },
        },
      ],
    })
    const followUpFact = mechanicFact('typed-snapshot-follow-up', 'candidate_follow_up', {
      relationships: [
        {
          kind: 'requires',
          targetStatusId: 'snapshot_root',
          targetStatusTeam: 'enemy',
        },
      ],
    })
    const teammateFact = mechanicFact('typed-snapshot-teammate', 'picked_teammate')
    const facts: MechanicFactsLookup = {
      getAbilityFacts: (name) =>
        name === 'snapshot_source'
          ? [sourceFact]
          : name === 'candidate_follow_up'
            ? [followUpFact]
            : name === 'picked_teammate'
              ? [teammateFact]
              : [],
      getHeroModelFacts: () => [],
      getCurrentPatch: () => '7.41b',
    }
    const mechanicSnapshot = buildTypedSnapshot([
      'snapshot_source',
      'snapshot_other_one',
      'snapshot_other_two',
      'snapshot_other_three',
    ])
    const selectedAbilities = seatScan({
      0: { 0: 'raw_scan_conflict' },
      1: { 0: 'picked_teammate' },
    })
    const result = buildRuntimeMechanicDraftContext(
      baseInput({
        selectedAbilities,
        identifiedHeroModels: [],
        mySelectedModelDbHeroId: null,
        mySelectedModelHeroOrder: null,
        mechanicSnapshot,
        facts,
      }),
    )

    expect(result.context.patch).toEqual({ state: 'known', value: '7.42a' })
    expect(result.context.self).toMatchObject({
      state: 'known',
      value: {
        modelName: { state: 'known', value: 'phantomlancer' },
        pickedAbilityNames: [
          'snapshot_source',
          'snapshot_other_one',
          'snapshot_other_two',
          'snapshot_other_three',
        ],
      },
    })
    expect(result.context.draftedFacts.map((binding) => binding.fact.source.name)).toContain(
      'snapshot_source',
    )
    expect(result.context.draftedFacts.map((binding) => binding.fact.source.name)).toContain(
      'picked_teammate',
    )
    expect(result.context.draftedFacts.map((binding) => binding.fact.source.name)).not.toContain(
      'raw_scan_conflict',
    )
    expect(
      result.composition.plans.some((plan) =>
        plan.matches.some(
          (match) =>
            match.sourceAbilityName === 'snapshot_source' &&
            match.candidateAbilityName === 'candidate_follow_up',
        ),
      ),
    ).toBe(true)
  })

  it('keeps slot-local uncertainty and unaffected typed picks when composing self facts', () => {
    const mechanicSnapshot = buildTypedSnapshot(
      ['snapshot_pick_one', null, 'snapshot_pick_two', null],
      { ambiguousSlots: [1] },
    )
    const result = buildRuntimeMechanicDraftContext(
      baseInput({
        selectedAbilities: seatScan(),
        mechanicSnapshot,
        facts: {
          getAbilityFacts: () => [],
          getCurrentPatch: () => '7.41b',
        },
      }),
    )
    const self = result.context.self.state === 'known' ? result.context.self.value : undefined

    expect(self?.pickedAbilityNames).toEqual(['snapshot_pick_one', 'snapshot_pick_two'])
    expect(self?.factsState).toBe('partial')
    expect(result.context.completeness.self).toBe('partial')
    expect(self?.modelName).toEqual({ state: 'known', value: 'phantomlancer' })
    expect(mechanicSnapshot.quarantine).toContainEqual(
      expect.objectContaining({
        target: { scope: 'ability_slot', slotIndex: 1 },
        reasonCode: 'ocr_ambiguity',
      }),
    )
  })

  it('does not fall back to raw model or patch fields when the typed snapshot marks them unknown', () => {
    const mechanicSnapshot = buildTypedSnapshot(['snapshot_pick', null, null, null], {
      withModel: false,
      patchKnown: false,
    })
    const result = buildRuntimeMechanicDraftContext(
      baseInput({
        selectedAbilities: seatScan(),
        identifiedHeroModels: [model()],
        mySelectedModelDbHeroId: 42,
        mySelectedModelHeroOrder: 2,
        mechanicSnapshot,
        facts: {
          getAbilityFacts: () => [],
          getCurrentPatch: () => '7.42a',
        },
      }),
    )
    const self = result.context.self.state === 'known' ? result.context.self.value : undefined

    expect(result.context.patch.state).toBe('unknown')
    expect(self?.modelName.state).toBe('unknown')
    expect(self?.pickedAbilityNames).toEqual(['snapshot_pick'])
  })

  it('composes Phantom Lancer target-copy innates with Disruption, but not Reflection', () => {
    const compose = (abilityName: string) =>
      buildRuntimeMechanicDraftContext(
        baseInput({
          mechanicSnapshot: buildTypedSnapshot([null, null, null, null], {
            modelHeroName: 'phantomlancer',
            mechanicFacts: CANONICAL_MECHANIC_FACTS,
          }),
          selectedAbilities: seatScan(),
          standard: [scanSlot(0, 0, abilityName)],
          facts: CANONICAL_MECHANIC_FACTS,
        }),
      )

    const disruption = compose('shadow_demon_disruption')
    const disruptionMatch = disruption.composition.plans
      .flatMap((plan) => plan.matches)
      .find(
        (match) =>
          match.kind === 'unit_recipient' &&
          match.sourceAbilityName === 'shadow_demon_disruption' &&
          match.candidateAbilityName === 'phantomlancer_illusory_armaments',
      )
    expect(disruptionMatch?.confidence).toBe('possible')
    expect(disruptionMatch?.conditions).toContainEqual({
      kind: 'target_hero_model',
      heroName: 'phantomlancer',
      state: 'required',
    })

    const reflection = compose('terrorblade_reflection')
    expect(
      reflection.composition.plans.flatMap((plan) => plan.matches).some(
        (match) =>
          match.kind === 'unit_recipient' &&
          match.sourceAbilityName === 'terrorblade_reflection' &&
          match.candidateAbilityName === 'phantomlancer_illusory_armaments',
      ),
    ).toBe(false)
  })

  it('composes Terrorblade Reflection and Beastmaster controlled summons with their own model mechanics', () => {
    const compose = (modelHeroName: string, abilityName: string) =>
      buildRuntimeMechanicDraftContext(
        baseInput({
          mechanicSnapshot: buildTypedSnapshot([null, null, null, null], {
            modelHeroName,
            mechanicFacts: CANONICAL_MECHANIC_FACTS,
          }),
          selectedAbilities: seatScan(),
          standard: [scanSlot(0, 0, abilityName)],
          facts: CANONICAL_MECHANIC_FACTS,
        }),
      )

    const reflection = compose('terrorblade', 'terrorblade_reflection')
    expect(
      reflection.composition.plans.flatMap((plan) => plan.matches).some(
        (match) =>
          match.kind === 'unit_recipient' &&
          match.sourceAbilityName === 'terrorblade_reflection' &&
          match.candidateAbilityName === 'terrorblade_dark_unity' &&
          match.confidence === 'possible',
      ),
    ).toBe(true)

    const beastmaster = compose('beastmaster', 'beastmaster_summon_razorback')
    expect(
      beastmaster.composition.plans.flatMap((plan) => plan.matches).some(
        (match) =>
          match.kind === 'unit_recipient' &&
          match.sourceAbilityName === 'beastmaster_summon_razorback' &&
          match.candidateAbilityName === 'beastmaster_inner_beast' &&
          match.confidence === 'possible',
      ),
    ).toBe(true)
  })

  it('keeps independent dataset-backed ability dependencies paired with their exact drafted sources', () => {
    const pickedAbilities = ['batrider_sticky_napalm', 'legion_commander_press_the_attack']
    const result = buildRuntimeMechanicDraftContext(
      baseInput({
        mechanicSnapshot: buildTypedSnapshot(
          [...pickedAbilities, null, null],
          { withModel: false, mechanicFacts: CANONICAL_MECHANIC_FACTS },
        ),
        selectedAbilities: seatScan({
          0: {
            0: 'batrider_sticky_napalm',
            1: 'legion_commander_press_the_attack',
          },
        }),
        standard: [
          scanSlot(0, 0, 'batrider_flamebreak'),
          scanSlot(0, 1, 'legion_commander_duel'),
        ],
        facts: CANONICAL_MECHANIC_FACTS,
      }),
    )

    const dependencyMatches = result.composition.plans
      .filter((plan) => plan.direction === 'draft_to_pool')
      .flatMap((plan) => plan.matches)
      .filter((match) => match.kind === 'ability_dependency')
    const dependencyPairs = dependencyMatches
      .map((match) => [match.sourceAbilityName, match.candidateAbilityName])
      .sort((left, right) => left.join('::').localeCompare(right.join('::')))

    expect(dependencyPairs).toEqual([
      ['batrider_sticky_napalm', 'batrider_flamebreak'],
      ['legion_commander_press_the_attack', 'legion_commander_duel'],
    ])
    expect(
      dependencyMatches.every(
        (match) =>
          match.requiredAbilityName === match.sourceAbilityName &&
          match.numericBonusEligibility === 'explanatory_only' &&
          match.confidence === 'possible',
      ),
    ).toBe(true)
    expect(
      dependencyMatches.some(
        (match) =>
          match.sourceAbilityName === 'batrider_sticky_napalm' &&
          match.candidateAbilityName === 'legion_commander_duel',
      ),
    ).toBe(false)
    expect(
      dependencyMatches.some(
        (match) =>
          match.sourceAbilityName === 'legion_commander_press_the_attack' &&
          match.candidateAbilityName === 'batrider_flamebreak',
      ),
    ).toBe(false)
  })

  it('keeps alternative source fact variants distinct for a dataset-backed ability dependency', () => {
    const result = buildRuntimeMechanicDraftContext(
      baseInput({
        mechanicSnapshot: buildTypedSnapshot(
          ['chaos_knight_phantasm', null, null, null],
          { withModel: false, mechanicFacts: CANONICAL_MECHANIC_FACTS },
        ),
        selectedAbilities: seatScan({
          0: { 0: 'chaos_knight_phantasm' },
        }),
        standard: [scanSlot(0, 0, 'chaos_knight_chaos_bolt')],
        facts: CANONICAL_MECHANIC_FACTS,
      }),
    )

    const dependencyMatches = result.composition.plans
      .filter((plan) => plan.direction === 'draft_to_pool')
      .flatMap((plan) => plan.matches)
      .filter((match) => match.kind === 'ability_dependency')
      .sort((left, right) => left.sourceFactId.localeCompare(right.sourceFactId))

    expect(dependencyMatches).toHaveLength(2)
    expect(dependencyMatches.map((match) => match.sourceFactId)).toEqual([
      'chaos_knight_phantasm:0:illusion',
      'chaos_knight_phantasm:1:illusion',
    ])
    for (const match of dependencyMatches) {
      expect(match).toMatchObject({
        sourceAbilityName: 'chaos_knight_phantasm',
        candidateAbilityName: 'chaos_knight_chaos_bolt',
        requiredAbilityName: 'chaos_knight_phantasm',
        candidateFactId: 'chaos_knight_chaos_bolt:0:illusion',
        confidence: 'possible',
        numericBonusEligibility: 'explanatory_only',
      })
      expect(match.conditions).toContainEqual({
        kind: 'upgrade',
        upgrade: 'shard',
        state: 'required',
      })
    }

    expect(dependencyMatches[0].conditions).not.toContainEqual({
      kind: 'upgrade',
      upgrade: 'scepter',
      state: 'required',
    })
    expect(dependencyMatches[1].conditions).toContainEqual({
      kind: 'upgrade',
      upgrade: 'scepter',
      state: 'required',
    })
  })

  it('preserves the Shard prerequisite on the dataset-backed Bristleback Quill Spray dependency', () => {
    const result = buildRuntimeMechanicDraftContext(
      baseInput({
        mechanicSnapshot: buildTypedSnapshot(
          ['bristleback_viscous_nasal_goo', null, null, null],
          { withModel: false, mechanicFacts: CANONICAL_MECHANIC_FACTS },
        ),
        selectedAbilities: seatScan({
          0: { 0: 'bristleback_viscous_nasal_goo' },
        }),
        standard: [scanSlot(0, 0, 'bristleback_quill_spray')],
        facts: CANONICAL_MECHANIC_FACTS,
      }),
    )

    const dependencyMatches = result.composition.plans
      .filter((plan) => plan.direction === 'draft_to_pool')
      .flatMap((plan) => plan.matches)
      .filter((match) => match.kind === 'ability_dependency')

    expect(dependencyMatches).toHaveLength(1)
    expect(dependencyMatches[0]).toMatchObject({
      sourceFactId: 'bristleback_viscous_nasal_goo:0:debuff',
      candidateFactId: 'bristleback_quill_spray:0:ability_dependency',
      sourceAbilityName: 'bristleback_viscous_nasal_goo',
      candidateAbilityName: 'bristleback_quill_spray',
      requiredAbilityName: 'bristleback_viscous_nasal_goo',
      confidence: 'possible',
      numericBonusEligibility: 'explanatory_only',
    })
    expect(dependencyMatches[0].conditions).toContainEqual({
      kind: 'upgrade',
      upgrade: 'shard',
      state: 'required',
    })
    const dependencyPlan = result.composition.plans.find((plan) =>
      plan.matches.some((match) => match.id === dependencyMatches[0].id),
    )
    expect(dependencyPlan?.conditions).toContainEqual({
      kind: 'upgrade',
      upgrade: 'shard',
      state: 'required',
    })
  })

  it('matches Sticky Napalm to Flamebreak by exact requirement and rejects Macropyre and missing Liquid Frost facts', () => {
    const compose = (pickedAbilityName: string) =>
      buildRuntimeMechanicDraftContext(
        baseInput({
          mechanicSnapshot: buildTypedSnapshot(
            [pickedAbilityName, null, null, null],
            { withModel: false, mechanicFacts: CANONICAL_MECHANIC_FACTS },
          ),
          selectedAbilities: seatScan({ 0: { 0: pickedAbilityName } }),
          standard: [scanSlot(0, 0, 'batrider_flamebreak')],
          facts: CANONICAL_MECHANIC_FACTS,
        }),
      )

    const stickyNapalm = compose('batrider_sticky_napalm')
    const stickyNapalmPlan = stickyNapalm.composition.plans.find((plan) =>
      plan.matches.some(
        (match) =>
          match.kind === 'ability_dependency' &&
          match.sourceAbilityName === 'batrider_sticky_napalm' &&
          match.candidateAbilityName === 'batrider_flamebreak',
      ),
    )
    const stickyNapalmMatch = stickyNapalmPlan?.matches.find(
      (match) => match.kind === 'ability_dependency',
    )
    expect(stickyNapalmMatch).toMatchObject({
      sourceAbilityName: 'batrider_sticky_napalm',
      candidateAbilityName: 'batrider_flamebreak',
      requiredAbilityName: 'batrider_sticky_napalm',
      confidence: 'possible',
      numericBonusEligibility: 'explanatory_only',
    })
    expect(stickyNapalmMatch?.conditions).toContainEqual({
      kind: 'ability',
      abilityName: 'batrider_sticky_napalm',
      state: 'required',
    })
    expect(stickyNapalmPlan?.conditions).toContainEqual({
      kind: 'ability',
      abilityName: 'batrider_sticky_napalm',
      state: 'required',
    })

    const macropyre = compose('jakiro_macropyre')
    expect(
      macropyre.composition.plans.flatMap((plan) => plan.matches).some(
        (match) =>
          match.kind === 'ability_dependency' &&
          match.sourceAbilityName === 'jakiro_macropyre' &&
          match.candidateAbilityName === 'batrider_flamebreak',
      ),
    ).toBe(false)
    expect(CANONICAL_MECHANIC_FACTS.getAbilityFacts?.('jakiro_liquid_frost')).toBeUndefined()
  })
})

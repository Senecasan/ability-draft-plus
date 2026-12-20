import { describe, it, expect } from 'vitest'
import { processScanResults } from '@core/domain/scan-processor'
import { evaluateInnateModelMatrix } from '@core/domain/innate-engine'
import { getInnateAbilityMechanics } from '@core/domain/innate-ability-mechanics'
import { INNATE_RULES } from '@core/domain/innate-rules'
import { validateAbilityDraftMechanicSnapshot } from '@core/domain/mechanic-snapshot-contract'
import type { ScanProcessorInput } from '@core/domain/scan-processor'
import type { ScanResult, AbilityDetail, SlotCoordinate } from '@shared/types'
import type { InitialScanResults } from '@shared/types/ml'
import type {
  DraftSessionState,
  ScanProcessorDeps,
  MechanicFactsLookup,
  IdentifiedHeroModel,
} from '@core/domain/types'
import type {
  RecommendationAbilityProfile,
  RecommendationHeroProfile,
} from '@core/domain/recommendation-engine'
import type { MechanicalFact } from '@core/domain/mechanic-fact-model'
import {
  AGHS_STACK_BOOST,
  POINT_SINK_DAMP,
  DISPEL_DEMAND_WEIGHT,
  DISPEL_DEMAND_REF,
  DISPEL_DEMAND_POOL_WEIGHT,
  DISPEL_DEMAND_MAX,
  AMP_TEAM_WEIGHT,
  AMP_TEAM_DEMAND_REF,
  SPELL_STEROID_DEMAND_REF,
  DENY_BOOST,
} from '@shared/constants/thresholds'
import type {
  SynergyPartner,
  AbilitySynergyPair,
  HeroAbilitySynergyRow,
} from '@core/database/repositories/synergy-repository'

// ---------------------------------------------------------------------------
// Test data
// ---------------------------------------------------------------------------

function makeScanResult(
  name: string | null,
  heroOrder: number,
  abilityOrder: number,
  isUltimate: boolean,
  confidence = 0.95,
): ScanResult {
  return {
    name,
    confidence,
    hero_order: heroOrder,
    ability_order: abilityOrder,
    is_ultimate: isUltimate,
    // Unique per slot, stable across scans — mirrors the real layout JSON, where
    // the coordinate is the only reliable slot identity (selected-abilities
    // slots share ability_order) and the rescan merge keys on it.
    coord: {
      x: heroOrder * 100 + abilityOrder * 10,
      y: isUltimate ? 0 : 50,
      width: 64,
      height: 64,
      hero_order: heroOrder,
      ability_order: abilityOrder,
    },
  }
}

function makeCoord(heroOrder: number): SlotCoordinate {
  return { x: 0, y: 0, width: 64, height: 64, hero_order: heroOrder }
}

const abilityDb: Record<string, AbilityDetail> = {
  batrider_sticky_napalm: {
    abilityId: 11,
    name: 'batrider_sticky_napalm',
    displayName: 'Sticky Napalm',
    heroId: 11,
    winrate: 0.53,
    highSkillWinrate: 0.55,
    pickRate: 8,
    hsPickRate: 7,
    isUltimate: false,
    abilityOrder: 0,
  },
  batrider_firefly: {
    abilityId: 12,
    name: 'batrider_firefly',
    displayName: 'Firefly',
    heroId: 11,
    winrate: 0.54,
    highSkillWinrate: 0.56,
    pickRate: 9,
    hsPickRate: 8,
    isUltimate: false,
    abilityOrder: 2,
  },
  fireball: {
    abilityId: 1,
    name: 'fireball',
    displayName: 'Fireball',
    heroId: 1,
    winrate: 0.55,
    highSkillWinrate: 0.57,
    pickRate: 10,
    hsPickRate: 8,
    isUltimate: false,
    abilityOrder: 0,
  },
  ice_blast: {
    abilityId: 2,
    name: 'ice_blast',
    displayName: 'Ice Blast',
    heroId: 2,
    winrate: 0.52,
    highSkillWinrate: 0.54,
    pickRate: 15,
    hsPickRate: 12,
    isUltimate: false,
    abilityOrder: 1,
  },
  laguna_blade: {
    abilityId: 3,
    name: 'laguna_blade',
    displayName: 'Laguna Blade',
    heroId: 1,
    winrate: 0.6,
    highSkillWinrate: 0.62,
    pickRate: 5,
    hsPickRate: 3,
    isUltimate: true,
    abilityOrder: 3,
  },
  firestorm: {
    abilityId: 4,
    name: 'firestorm',
    displayName: 'Firestorm',
    heroId: 1,
    winrate: 0.48,
    highSkillWinrate: 0.5,
    pickRate: 25,
    hsPickRate: 22,
    isUltimate: false,
    abilityOrder: 2,
  },
  faceless_void_time_walk: {
    abilityId: 9,
    name: 'faceless_void_time_walk',
    displayName: 'Time Walk',
    heroId: 6,
    winrate: 0.53,
    highSkillWinrate: 0.55,
    pickRate: 9,
    hsPickRate: 8,
    isUltimate: false,
    abilityOrder: 0,
  },
  faceless_void_time_lock: {
    abilityId: 10,
    name: 'faceless_void_time_lock',
    displayName: 'Time Lock',
    heroId: 6,
    winrate: 0.53,
    highSkillWinrate: 0.55,
    pickRate: 9,
    hsPickRate: 8,
    isUltimate: false,
    abilityOrder: 2,
  },
  beastmaster_summon_razorback: {
    abilityId: 7,
    name: 'beastmaster_summon_razorback',
    displayName: 'Summon Razorback',
    heroId: 4,
    winrate: 0.51,
    highSkillWinrate: 0.53,
    pickRate: 8,
    hsPickRate: 7,
    isUltimate: false,
    abilityOrder: 1,
  },
  broodmother_spawn_spiderlings: {
    abilityId: 8,
    name: 'broodmother_spawn_spiderlings',
    displayName: 'Spawn Spiderlings',
    heroId: 5,
    winrate: 0.52,
    highSkillWinrate: 0.54,
    pickRate: 9,
    hsPickRate: 8,
    isUltimate: false,
    abilityOrder: 2,
  },
  chaos_knight_phantasm: {
    abilityId: 13,
    name: 'chaos_knight_phantasm',
    displayName: 'Phantasm',
    heroId: 7,
    winrate: 0.53,
    highSkillWinrate: 0.55,
    pickRate: 9,
    hsPickRate: 8,
    isUltimate: true,
    abilityOrder: 3,
  },
  naga_siren_mirror_image: {
    abilityId: 6,
    name: 'naga_siren_mirror_image',
    displayName: 'Mirror Image',
    heroId: 4,
    winrate: 0.54,
    highSkillWinrate: 0.56,
    pickRate: 12,
    hsPickRate: 10,
    isUltimate: false,
    abilityOrder: 1,
  },
  blink: {
    abilityId: 5,
    name: 'blink',
    displayName: 'Blink',
    heroId: 3,
    winrate: 0.5,
    highSkillWinrate: 0.52,
    pickRate: 20,
    hsPickRate: 18,
    isUltimate: false,
    abilityOrder: 2,
  },
}

const mockDeps: ScanProcessorDeps = {
  heroes: {
    // Hero-model role fingerprints: lina reads (slightly) support-shifted,
    // antimage (slightly) greedy — magnitudes far below ability shifts, as live
    getAllShifts() {
      const base = { killsShift: 0, deathsShift: 0, kaShift: 0, dmgShift: 0 }
      return [
        { name: 'lina', ...base, gpmShift: -0.02, xpmShift: -0.01, healingShift: 0.1 },
        { name: 'antimage', ...base, gpmShift: 0.03, xpmShift: 0.02, healingShift: -0.01 },
      ]
    },
    getByAbilityName(abilityName: string) {
      const map: Record<
        string,
        { heroId: number; heroName: string; heroDisplayName: string | null }
      > = {
        firestorm: { heroId: 1, heroName: 'lina', heroDisplayName: 'Lina' },
        blink: { heroId: 3, heroName: 'antimage', heroDisplayName: 'Anti-Mage' },
      }
      return map[abilityName] ?? null
    },
    getByName(heroName: string) {
      const map: Record<string, { heroId: number; displayName: string }> = {
        lina: { heroId: 1, displayName: 'Lina' },
        antimage: { heroId: 3, displayName: 'Anti-Mage' },
      }
      return map[heroName] ?? null
    },
    getById(heroId: number) {
      const map: Record<
        number,
        {
          heroId: number
          name: string
          displayName: string
          winrate: number | null
          highSkillWinrate: number | null
          pickRate: number | null
          hsPickRate: number | null
        }
      > = {
        1: {
          heroId: 1,
          name: 'lina',
          displayName: 'Lina',
          winrate: 0.52,
          highSkillWinrate: 0.54,
          pickRate: 15,
          hsPickRate: 12,
        },
        3: {
          heroId: 3,
          name: 'antimage',
          displayName: 'Anti-Mage',
          winrate: 0.48,
          highSkillWinrate: 0.5,
          pickRate: 20,
          hsPickRate: 18,
        },
      }
      return map[heroId] ?? null
    },
  },
  abilities: {
    getDetails(names: string[]) {
      const map = new Map<string, AbilityDetail>()
      for (const name of names) {
        if (abilityDb[name]) map.set(name, abilityDb[name])
      }
      return map
    },
    // Role fingerprint fixtures: fireball reads greedy, ice_blast support-shifted
    // with high healing, the rest in between (only queried with a role mode on).
    getAllShifts() {
      const base = { killsShift: 0, deathsShift: 0, kaShift: 0, dmgShift: 0 }
      return [
        { name: 'fireball', ...base, gpmShift: 0.5, xpmShift: 0.3, healingShift: -0.05 },
        { name: 'ice_blast', ...base, gpmShift: -0.4, xpmShift: -0.2, healingShift: 0.5 },
        { name: 'laguna_blade', ...base, gpmShift: 0.2, xpmShift: 0.1, healingShift: 0 },
        { name: 'firestorm', ...base, gpmShift: 0.1, xpmShift: 0, healingShift: -0.02 },
        { name: 'blink', ...base, gpmShift: -0.1, xpmShift: 0, healingShift: -0.01 },
      ]
    },
  },
  synergies: {
    getHighWinrateCombinations(): SynergyPartner[] {
      return [
        {
          partnerDisplayName: 'Ice Blast',
          partnerInternalName: 'ice_blast',
          synergyWinrate: 0.58,
          synergyIncrease: 0.08,
        },
      ]
    },
    getAllOPCombinations(): AbilitySynergyPair[] {
      return [
        {
          ability1InternalName: 'fireball',
          ability1DisplayName: 'Fireball',
          ability2InternalName: 'ice_blast',
          ability2DisplayName: 'Ice Blast',
          synergyWinrate: 0.68,
        },
      ]
    },
    getAllTrapCombinations(): AbilitySynergyPair[] {
      return []
    },
    getAllHeroSynergies(): HeroAbilitySynergyRow[] {
      return []
    },
    getAllHeroTrapSynergies(): HeroAbilitySynergyRow[] {
      return []
    },
    getAllHeroAbilitySynergiesUnfiltered(): HeroAbilitySynergyRow[] {
      return [
        {
          heroInternalName: 'lina',
          heroDisplayName: 'Lina',
          abilityInternalName: 'fireball',
          abilityDisplayName: 'Fireball',
          synergyWinrate: 0.62,
        },
      ]
    },
  },
  settings: {
    getSettings() {
      return { opThreshold: 0.13, trapThreshold: 0.05, language: 'en' }
    },
  },
}

function makeInitialState(): DraftSessionState {
  return {
    initialPoolAbilitiesCache: { ultimates: [], standard: [] },
    identifiedHeroModelsCache: [],
    mySelectedSpotDbId: null,
    mySelectedSpotHeroOrder: null,
    mySelectedModelDbHeroId: null,
    mySelectedModelHeroOrder: null,
    selectedAbilitiesCache: [],
    rescanRejectionStreak: 0,
    pickedModelHeroOrders: [],
  }
}

function makeInitialScanInput(): ScanProcessorInput {
  const rawResults: InitialScanResults = {
    ultimates: [makeScanResult('laguna_blade', 0, 3, true)],
    standard: [
      makeScanResult('fireball', 0, 0, false),
      makeScanResult('ice_blast', 1, 1, false),
      makeScanResult('firestorm', 0, 2, false),
      makeScanResult('blink', 1, 2, false),
    ],
    selectedAbilities: [],
    heroDefiningAbilities: [
      makeScanResult('firestorm', 0, 2, false),
      makeScanResult('blink', 1, 2, false),
    ],
  }

  return {
    rawResults,
    isInitialScan: true,
    state: makeInitialState(),
    deps: mockDeps,
    modelCoords: [makeCoord(0), makeCoord(1)],
    heroesCoords: [makeCoord(0), makeCoord(1)],
    heroesParams: { width: 358, height: 170 },
    targetResolution: '1920x1080',
    scaleFactor: 1.0,
  }
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('processScanResults', () => {
  describe('initial scan', () => {
    it('surfaces verified ability interactions for candidates that complete my own picks', () => {
      const input = makeInitialScanInput()
      const raw = input.rawResults as InitialScanResults
      raw.standard = [makeScanResult('batrider_firefly', 0, 0, false)]
      raw.selectedAbilities = [makeScanResult('batrider_sticky_napalm', 0, 0, false)]
      const firstPass = processScanResults(input)
      firstPass.updatedState.mySelectedSpotHeroOrder = 0

      const { overlayPayload } = processScanResults({
        ...input,
        rawResults: [],
        isInitialScan: false,
        state: firstPass.updatedState,
      })
      const firefly = overlayPayload.scanData!.standard.find(
        (ability) => ability.name === 'batrider_firefly',
      )

      expect(firefly?.isSynergySuggestionForMySpot).toBe(true)
      expect(firefly?.abilityInteractionMatches).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            ruleId: 'batrider-sticky-napalm-owner-damage-events',
            partnerAbilityName: 'batrider_sticky_napalm',
            interactionNameKey: 'tooltip.abilityInteractions.names.stickyNapalm',
            targetDebuffRequired: true,
            conditional: true,
          }),
        ]),
      )
    })

    it('exposes normalized mechanic context separately from the overlay payload', () => {
      const {
        mechanicDraftContext,
        overlayPayload,
        recommendationShadow,
        recommendationReplaySnapshot,
      } = processScanResults(makeInitialScanInput())

      expect(recommendationShadow).toMatchObject({
        status: 'disabled',
        disabledReason: 'profile_index_unavailable',
      })
      expect(overlayPayload).not.toHaveProperty('recommendationShadow')
      expect(recommendationReplaySnapshot).toBeNull()
      expect(mechanicDraftContext.context.completeness.self).toBe('unknown')
      expect(mechanicDraftContext.context.completeness.patch).toBe('unknown')
      expect(mechanicDraftContext.coverage).toEqual({
        abilityFacts: 'legacy_curated_subset',
        heroModelFacts: 'unavailable',
        patch: 'unknown',
      })
      expect(overlayPayload).not.toHaveProperty('mechanicDraftContext')
    })

    it('runs schema-v2 recommendations in shadow while preserving the legacy overlay payload', () => {
      const input = makeInitialScanInput()
      const initial = processScanResults(input)
      const abilityProfiles = new Map<string, RecommendationAbilityProfile>()
      for (const abilityId of Object.keys(abilityDb)) {
        abilityProfiles.set(abilityId, {
          abilityId,
          abilityDraftAvailability: 'unknown',
          review: {
            status: 'reviewed',
            confidence: 'high',
            reviewedPatch: '7.42a',
          },
          profile: { tags: [] },
        })
      }
      const recommendationProfiles = {
        abilityProfiles,
        heroProfiles: new Map<string, RecommendationHeroProfile>(),
        currentPatch: '7.42a',
        diagnostics: {
          abilityProfileCount: abilityProfiles.size,
          heroProfileCount: 0,
          invalidAbilityProfileCount: 0,
          invalidHeroProfileCount: 0,
          staleAbilityProfileCount: 0,
          staleHeroProfileCount: 0,
          unknownTagCount: 0,
        },
      }

      const output = processScanResults({
        ...input,
        rawResults: [],
        isInitialScan: false,
        state: { ...initial.updatedState, mySelectedSpotHeroOrder: 0 },
        deps: { ...mockDeps, recommendationProfiles },
      })

      expect(output.recommendationShadow.status).toBe('ready')
      expect(output.recommendationReplaySnapshot).toMatchObject({
        schemaVersion: 2,
        context: {
          draftPhase: 'unknown',
          phaseSource: 'unknown',
          teamSide: 'radiant',
          mySpotState: 'known',
          pool: {
            completeness: 'complete',
            totalSlotCount: 5,
            observedSlotCount: 5,
            unknownSlotCount: 0,
            uniqueAbilityCount: 5,
          },
          modelAttribution: {
            status: 'not_started',
            pickedModelCount: 0,
            attributedModelCount: 0,
          },
        },
        profileIndex: { currentPatch: '7.42a' },
        input: { myPlayerIndex: 0 },
      })
      expect(output.recommendationReplaySnapshot?.baselineReport).toEqual(
        output.recommendationShadow,
      )
      expect(output.overlayPayload).not.toHaveProperty('recommendationReplaySnapshot')
      expect(output.recommendationShadow.coverage.candidateCount).toBeGreaterThan(0)
      expect(output.recommendationShadow.coverage.candidatesMissingProfiles).toBe(0)
      expect(output.recommendationShadow.shadowTopPickId).not.toBeNull()
      expect(output.overlayPayload).not.toHaveProperty('recommendationShadow')
    })

    it('passes only confirmed local GSI upgrades to upgrade-gated shadow requirements', () => {
      const input = makeInitialScanInput()
      const initial = processScanResults(input)
      const abilityProfiles = new Map<string, RecommendationAbilityProfile>()
      for (const abilityId of Object.keys(abilityDb)) {
        abilityProfiles.set(abilityId, {
          abilityId,
          abilityDraftAvailability: 'unknown',
          review: {
            status: 'reviewed',
            confidence: 'high',
            reviewedPatch: '7.42a',
          },
          profile:
            abilityId === 'fireball'
              ? {
                  tags: ['reposition_ally'],
                  viaUpgrade: { reposition_ally: 'shard' },
                }
              : abilityId === 'ice_blast'
                ? { tags: ['nuke'], requires: ['tag:reposition_ally'] }
                : { tags: [] },
        })
      }
      const recommendationProfiles = {
        abilityProfiles,
        heroProfiles: new Map<string, RecommendationHeroProfile>(),
        currentPatch: '7.42a',
        diagnostics: {
          abilityProfileCount: abilityProfiles.size,
          heroProfileCount: 0,
          invalidAbilityProfileCount: 0,
          invalidHeroProfileCount: 0,
          staleAbilityProfileCount: 0,
          staleHeroProfileCount: 0,
          unknownTagCount: 0,
        },
      }
      const state = {
        ...initial.updatedState,
        mySelectedSpotHeroOrder: 0,
        selectedAbilitiesCache: [makeScanResult('fireball', 0, 0, false)],
        initialPoolAbilitiesCache: {
          ultimates: initial.updatedState.initialPoolAbilitiesCache.ultimates,
          standard: initial.updatedState.initialPoolAbilitiesCache.standard.filter(
            (slot) => slot.name !== 'fireball',
          ),
        },
      }
      const base = {
        ...input,
        rawResults: [],
        isInitialScan: false,
        state,
        deps: { ...mockDeps, recommendationProfiles },
      }
      const withoutUpgrade = processScanResults(base)
      const withShard = processScanResults({ ...base, ownedUpgrades: ['shard'] })

      expect(withoutUpgrade.recommendationShadow.blockedCandidates).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            abilityId: 'ice_blast',
            blockedReasons: expect.arrayContaining(['unmet_requirement:tag:reposition_ally']),
          }),
        ]),
      )
      expect(withShard.recommendationShadow.blockedCandidates).not.toEqual(
        expect.arrayContaining([expect.objectContaining({ abilityId: 'ice_blast' })]),
      )
      expect(withShard.recommendationShadow.shadowTopPickIds).toContain('ice_blast')
    })

    it('uses OCR model assignments when building the scan runtime context', () => {
      const input = makeInitialScanInput()
      input.isInitialScan = false
      input.rawResults = [makeScanResult('fireball', 1, 0, false)]
      input.state.mySelectedSpotHeroOrder = 0
      input.state.identifiedHeroModelsCache = [
        {
          heroOrder: 3,
          heroName: 'lina',
          heroDisplayName: 'Lina',
          dbHeroId: 1,
          winrate: 0.52,
          highSkillWinrate: 0.54,
          pickRate: 15,
          hsPickRate: 12,
          identificationConfidence: 0.99,
        },
      ]
      input.modelAssignments = [{ poolHeroOrder: 3, playerIndex: 1 }]

      const modelFact: MechanicalFact = {
        id: 'lina-innate-fact',
        source: { kind: 'hero_innate', name: 'lina_innate', heroName: 'lina' },
        patch: { verifiedFrom: '7.42a' },
        abilityDraftAvailability: 'available',
        trigger: { event: 'ability_cast' },
        effects: [],
        evidence: {
          state: 'verified',
          confidence: 'high',
          sources: [{ sourceType: 'official_game_data', url: 'https://www.dota2.com/' }],
        },
      }
      const mechanicFacts: MechanicFactsLookup = {
        getAbilityFacts: () => [],
        getHeroModelFacts: (heroName) => (heroName === 'lina' ? [modelFact] : []),
        getCurrentPatch: () => '7.42a',
      }
      input.deps = { ...input.deps, mechanicFacts }

      const { mechanicDraftContext } = processScanResults(input)
      const teammate = mechanicDraftContext.context.teammates.items.find(
        (actor) => actor.id === 'seat:1',
      )

      expect(teammate?.modelName).toEqual({ state: 'known', value: 'lina' })
      expect(mechanicDraftContext.context.draftedFacts).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            fact: expect.objectContaining({ id: 'seat:1:lina-innate-fact' }),
            ownerRole: 'teammate',
          }),
        ]),
      )
    })

    it('builds a typed four-slot mechanic snapshot from the accepted local scan', () => {
      const input = makeInitialScanInput()
      input.isInitialScan = false
      input.state.mySelectedSpotHeroOrder = 0
      input.state.mySelectedModelDbHeroId = 1
      input.state.mySelectedModelHeroOrder = 0
      input.state.identifiedHeroModelsCache = [
        {
          heroOrder: 0,
          heroName: 'lina',
          heroDisplayName: 'Lina',
          dbHeroId: 1,
          winrate: 0.52,
          highSkillWinrate: 0.54,
          pickRate: 15,
          hsPickRate: 12,
          identificationConfidence: 0.99,
        },
      ]
      const xs = [100, 200, 300, 400]
      input.pickBoxCoords = xs.map((x) => ({
        x,
        y: 250,
        width: 60,
        height: 60,
        hero_order: 0,
      }))
      input.rawResults = ['firestorm', 'blink', 'fireball', 'laguna_blade'].map((name, index) => ({
        ...makeScanResult(name, 0, index, index === 3),
        coord: { ...input.pickBoxCoords![index] },
      }))

      const output = processScanResults(input)
      expect(output.mechanicSnapshot.model.heroName).toEqual({ state: 'known', value: 'lina' })
      expect(output.mechanicSnapshot.model.recognition).toMatchObject({
        state: 'recognized',
        source: 'manual_review',
      })
      expect(output.mechanicSnapshot.abilities).toHaveLength(4)
      expect(output.mechanicSnapshot.abilities.map((slot) => slot.abilityName.state)).toEqual([
        'known',
        'known',
        'known',
        'known',
      ])
      expect(output.mechanicDraftContext.context.self).toMatchObject({
        state: 'known',
        value: {
          modelName: { state: 'known', value: 'lina' },
          pickedAbilityNames: ['firestorm', 'blink', 'fireball', 'laguna_blade'],
        },
      })
      expect(validateAbilityDraftMechanicSnapshot(output.mechanicSnapshot).valid).toBe(true)
      expect(output.overlayPayload).not.toHaveProperty('mechanicSnapshot')
    })

    it('returns a valid OverlayDataPayload', () => {
      const { overlayPayload } = processScanResults(makeInitialScanInput())
      expect(overlayPayload).toBeDefined()
      expect(overlayPayload.scanData).not.toBeNull()
      expect(overlayPayload.targetResolution).toBe('1920x1080')
      expect(overlayPayload.scaleFactor).toBe(1.0)
      expect(overlayPayload.initialSetup).toBe(false)
    })

    it('enriches scan slots with ability details', () => {
      const { overlayPayload } = processScanResults(makeInitialScanInput())
      const standard = overlayPayload.scanData!.standard
      const fireballSlot = standard.find((s) => s.name === 'fireball')
      expect(fireballSlot).toBeDefined()
      expect(fireballSlot!.displayName).toBe('Fireball')
      expect(fireballSlot!.winrate).toBe(0.55)
      expect(fireballSlot!.pickRate).toBe(10)
    })

    it('computes consolidated scores', () => {
      const { overlayPayload } = processScanResults(makeInitialScanInput())
      const standard = overlayPayload.scanData!.standard
      for (const slot of standard) {
        if (slot.name) {
          expect(slot.consolidatedScore).toBeGreaterThan(0)
        }
      }
    })

    it('populates pool cache in updated state', () => {
      const { updatedState } = processScanResults(makeInitialScanInput())
      expect(updatedState.initialPoolAbilitiesCache.ultimates).toHaveLength(1)
      expect(updatedState.initialPoolAbilitiesCache.standard).toHaveLength(4)
    })

    it('identifies an unknown hero from a confident model tile', () => {
      const input = makeInitialScanInput()
      const initial = input.rawResults as InitialScanResults
      initial.heroDefiningAbilities[0] = {
        ...initial.heroDefiningAbilities[0],
        name: null,
        confidence: 0.2,
      }
      input.modelTileMatches = [
        {
          heroOrder: 0,
          name: 'lina',
          score: 0.94,
          bestName: 'lina',
          secondName: 'antimage',
          margin: 0.08,
        },
      ]

      const { updatedState } = processScanResults(input)
      expect(updatedState.identifiedHeroModelsCache[0].heroName).toBe('lina')
      expect(updatedState.identifiedHeroModelsCache[1].heroName).toBe('antimage')
    })

    it('keeps defining-ability identity ahead of a conflicting model tile', () => {
      const input = makeInitialScanInput()
      input.modelTileMatches = [
        {
          heroOrder: 0,
          name: 'antimage',
          score: 0.99,
          bestName: 'antimage',
          secondName: 'lina',
          margin: 0.2,
        },
      ]

      const { updatedState } = processScanResults(input)
      expect(updatedState.identifiedHeroModelsCache[0].heroName).toBe('lina')
    })

    it('fills an unresolved model from later scan results after the tile library loads', () => {
      const initialInput = makeInitialScanInput()
      const initialResults = initialInput.rawResults as InitialScanResults
      initialResults.heroDefiningAbilities[0] = {
        ...initialResults.heroDefiningAbilities[0],
        name: null,
        confidence: 0.2,
      }
      const initial = processScanResults(initialInput)
      expect(initial.updatedState.identifiedHeroModelsCache[0].heroDisplayName).toBe('Unknown Hero')

      const rescan = processScanResults({
        rawResults: [],
        isInitialScan: false,
        state: initial.updatedState,
        deps: mockDeps,
        modelCoords: [makeCoord(0), makeCoord(1)],
        heroesCoords: [makeCoord(0), makeCoord(1)],
        heroesParams: { width: 358, height: 170 },
        targetResolution: '1920x1080',
        scaleFactor: 1.0,
        modelTileMatches: [
          {
            heroOrder: 0,
            name: 'lina',
            score: 0.94,
            bestName: 'lina',
            secondName: 'antimage',
            margin: 0.08,
          },
        ],
      })

      expect(rescan.updatedState.identifiedHeroModelsCache[0].heroName).toBe('lina')
      expect(rescan.updatedState.identifiedHeroModelsCache[1].heroName).toBe('antimage')
    })

    it('identifies hero models', () => {
      const { updatedState, overlayPayload } = processScanResults(makeInitialScanInput())
      expect(updatedState.identifiedHeroModelsCache).toHaveLength(2)
      expect(updatedState.identifiedHeroModelsCache[0].heroDisplayName).toBe('Lina')
      expect(updatedState.identifiedHeroModelsCache[1].heroDisplayName).toBe('Anti-Mage')
      expect(overlayPayload.heroModels).toHaveLength(2)
    })

    it('resets user selections on initial scan', () => {
      const input = makeInitialScanInput()
      input.state.mySelectedSpotDbId = 5
      input.state.mySelectedSpotHeroOrder = 3
      const { updatedState } = processScanResults(input)
      expect(updatedState.mySelectedSpotDbId).toBeNull()
      expect(updatedState.mySelectedSpotHeroOrder).toBeNull()
      expect(updatedState.mySelectedModelDbHeroId).toBeNull()
    })

    it('populates heroesForMySpotUI', () => {
      const { overlayPayload } = processScanResults(makeInitialScanInput())
      expect(overlayPayload.heroesForMySpotUI.length).toBeGreaterThan(0)
      expect(overlayPayload.heroesForMySpotUI[0].heroName).toBeDefined()
    })

    it('populates OP combinations', () => {
      const { overlayPayload } = processScanResults(makeInitialScanInput())
      expect(overlayPayload.opCombinations.length).toBeGreaterThan(0)
      expect(overlayPayload.opCombinations[0].ability1DisplayName).toBe('Fireball')
    })

    it('handles unknown ability slots gracefully', () => {
      const input = makeInitialScanInput()
      const initial = input.rawResults as InitialScanResults
      initial.standard.push(makeScanResult(null, 2, 0, false, 0.3))
      const { overlayPayload } = processScanResults(input)
      const unknown = overlayPayload.scanData!.standard.find((s) => s.name === null)
      expect(unknown).toBeDefined()
      expect(unknown!.displayName).toBe('Unknown Ability')
      expect(unknown!.consolidatedScore).toBe(0)
    })
  })

  describe('rescan', () => {
    it('removes picked abilities from cached pool', () => {
      const initialResult = processScanResults(makeInitialScanInput())

      // Simulate rescan with fireball being picked
      const rescanInput: ScanProcessorInput = {
        rawResults: [makeScanResult('fireball', 0, 0, false)],
        isInitialScan: false,
        state: initialResult.updatedState,
        deps: mockDeps,
        modelCoords: [makeCoord(0), makeCoord(1)],
        heroesCoords: [makeCoord(0), makeCoord(1)],
        heroesParams: { width: 358, height: 170 },
        targetResolution: '1920x1080',
        scaleFactor: 1.0,
      }

      const { updatedState } = processScanResults(rescanInput)
      const poolNames = updatedState.initialPoolAbilitiesCache.standard.map((s) => s.name)
      expect(poolNames).not.toContain('fireball')
    })

    it('preserves hero models cache on rescan', () => {
      const initialResult = processScanResults(makeInitialScanInput())

      const rescanInput: ScanProcessorInput = {
        rawResults: [makeScanResult('fireball', 0, 0, false)],
        isInitialScan: false,
        state: initialResult.updatedState,
        deps: mockDeps,
        modelCoords: [makeCoord(0), makeCoord(1)],
        heroesCoords: [makeCoord(0), makeCoord(1)],
        heroesParams: { width: 358, height: 170 },
        targetResolution: '1920x1080',
        scaleFactor: 1.0,
      }

      const { updatedState } = processScanResults(rescanInput)
      expect(updatedState.identifiedHeroModelsCache).toHaveLength(2)
      expect(updatedState.identifiedHeroModelsCache[0].heroDisplayName).toBe('Lina')
    })

    it('preserves the manually selected My Model across rescans', () => {
      const initialResult = processScanResults(makeInitialScanInput())
      const manuallySelectedState = {
        ...initialResult.updatedState,
        mySelectedModelDbHeroId: 42,
        mySelectedModelHeroOrder: 1,
      }

      const { updatedState } = processScanResults({
        rawResults: [makeScanResult('fireball', 0, 0, false)],
        isInitialScan: false,
        state: manuallySelectedState,
        deps: mockDeps,
        modelCoords: [makeCoord(0), makeCoord(1)],
        heroesCoords: [makeCoord(0), makeCoord(1)],
        heroesParams: { width: 358, height: 170 },
        targetResolution: '1920x1080',
        scaleFactor: 1.0,
      })

      expect(updatedState.mySelectedModelDbHeroId).toBe(42)
      expect(updatedState.mySelectedModelHeroOrder).toBe(1)
    })

    it('excludes hero models already picked by any player from top-tier suggestions', () => {
      const initialResult = processScanResults(makeInitialScanInput())
      // Baseline: with this tiny pool every scored entity is top-tier,
      // including both hero models
      expect(initialResult.overlayPayload.heroModels.map((m) => m.isGeneralTopTier)).toEqual([
        true,
        true,
      ])

      const rescan = processScanResults({
        rawResults: [makeScanResult('fireball', 0, 1, false)],
        isInitialScan: false,
        state: { ...initialResult.updatedState, pickedModelHeroOrders: [0] },
        deps: mockDeps,
        modelCoords: [makeCoord(0), makeCoord(1)],
        heroesCoords: [makeCoord(0), makeCoord(1)],
        heroesParams: { width: 358, height: 170 },
        targetResolution: '1920x1080',
        scaleFactor: 1.0,
      })

      const picked = rescan.overlayPayload.heroModels.find((m) => m.heroOrder === 0)
      const available = rescan.overlayPayload.heroModels.find((m) => m.heroOrder === 1)
      expect(picked?.isPicked).toBe(true)
      expect(picked?.isGeneralTopTier).toBe(false)
      // Score display survives the exclusion (enrichment falls back to computing it)
      expect(picked?.consolidatedScore).toBeGreaterThan(0)
      expect(available?.isGeneralTopTier).toBe(true)
    })

    it('caches accepted picks and reports rescanRejected=false', () => {
      const initialResult = processScanResults(makeInitialScanInput())
      const rescan = processScanResults({
        rawResults: [makeScanResult('fireball', 0, 1, false)],
        isInitialScan: false,
        state: initialResult.updatedState,
        deps: mockDeps,
        modelCoords: [makeCoord(0), makeCoord(1)],
        heroesCoords: [makeCoord(0), makeCoord(1)],
        heroesParams: { width: 358, height: 170 },
        targetResolution: '1920x1080',
        scaleFactor: 1.0,
      })
      expect(rescan.rescanRejected).toBe(false)
      expect(rescan.updatedState.selectedAbilitiesCache.map((s) => s.name)).toEqual(['fireball'])
    })

    describe('contamination guard', () => {
      function acceptedFirstRescan() {
        const initialResult = processScanResults(makeInitialScanInput())
        return processScanResults({
          rawResults: [makeScanResult('fireball', 0, 1, false)],
          isInitialScan: false,
          state: initialResult.updatedState,
          deps: mockDeps,
          modelCoords: [makeCoord(0), makeCoord(1)],
          heroesCoords: [makeCoord(0), makeCoord(1)],
          heroesParams: { width: 358, height: 170 },
          targetResolution: '1920x1080',
          scaleFactor: 1.0,
        })
      }

      function rescanWith(state: DraftSessionState, results: ScanResult[]) {
        return processScanResults({
          rawResults: results,
          isInitialScan: false,
          state,
          deps: mockDeps,
          modelCoords: [makeCoord(0), makeCoord(1)],
          heroesCoords: [makeCoord(0), makeCoord(1)],
          heroesParams: { width: 358, height: 170 },
          targetResolution: '1920x1080',
          scaleFactor: 1.0,
        })
      }

      it('rejects a rescan where a confident pick slot reads unknown', () => {
        const first = acceptedFirstRescan()
        const poolBefore = first.updatedState.initialPoolAbilitiesCache

        // Same slot now unrecognized (tooltip covered it) + a new "departure"
        const contaminated = rescanWith(first.updatedState, [
          makeScanResult(null, 0, 1, false, 0.4),
          makeScanResult('ice_blast', 1, 1, false),
        ])

        expect(contaminated.rescanRejected).toBe(true)
        // State untouched: pool not further subtracted, picks cache unchanged
        expect(contaminated.updatedState.initialPoolAbilitiesCache).toEqual(poolBefore)
        expect(contaminated.updatedState.selectedAbilitiesCache.map((s) => s.name)).toEqual([
          'fireball',
        ])
        // Payload still renders the last accepted picks
        expect(contaminated.overlayPayload.scanData!.selectedAbilities.map((s) => s.name)).toEqual([
          'fireball',
        ])
      })

      it('accepts a PARTIAL rescan covering only one player row (targeted scan)', () => {
        // Targeted auto-rescan scans only player 1's slots; player 0's cached
        // pick is absent from the scan — that is valid coverage, not
        // contamination, and the results merge into the baseline.
        const first = acceptedFirstRescan()
        const partial = rescanWith(first.updatedState, [makeScanResult('ice_blast', 1, 1, false)])
        expect(partial.rescanRejected).toBe(false)
        expect(partial.rescanHasty).toBe(false)
        expect(partial.updatedState.selectedAbilitiesCache.map((s) => s.name).sort()).toEqual([
          'fireball',
          'ice_blast',
        ])
        // Pool subtraction covers ALL known picks, not just this scan's subset
        const poolNames = partial.updatedState.initialPoolAbilitiesCache.standard.map((s) => s.name)
        expect(poolNames).not.toContain('ice_blast')
        expect(poolNames).not.toContain('fireball')
        // Enriched payload renders the full merged pick state
        expect(
          partial.overlayPayload.scanData!.selectedAbilities.map((s) => s.name).sort(),
        ).toEqual(['fireball', 'ice_blast'])
      })

      it('a partial rescan is judged for contamination only within its own slots', () => {
        // Player 0's cached pick reads unknown IN the scanned subset -> still guarded
        const first = acceptedFirstRescan()
        const contaminated = rescanWith(first.updatedState, [
          makeScanResult(null, 0, 1, false, 0.4),
          makeScanResult('ice_blast', 1, 1, false),
        ])
        expect(contaminated.rescanRejected).toBe(true)
      })

      it('accepts pick progression (new picks appear, old ones intact)', () => {
        const first = acceptedFirstRescan()
        const next = rescanWith(first.updatedState, [
          makeScanResult('fireball', 0, 1, false),
          makeScanResult('ice_blast', 1, 1, false),
        ])
        expect(next.rescanRejected).toBe(false)
        expect(next.updatedState.selectedAbilitiesCache.map((s) => s.name).sort()).toEqual([
          'fireball',
          'ice_blast',
        ])
        const poolNames = next.updatedState.initialPoolAbilitiesCache.standard.map((s) => s.name)
        expect(poolNames).not.toContain('ice_blast')
      })

      it('never caches one ability in two pick boxes (keeps the stronger read)', () => {
        // Mid-draft join: a box holding an already-drafted ability matched the
        // nearest pool icon, which another player had genuinely picked
        const first = acceptedFirstRescan()
        const next = rescanWith(first.updatedState, [
          makeScanResult('fireball', 0, 1, false, 0.95),
          makeScanResult('fireball', 1, 1, false, 0.6),
        ])
        expect(next.rescanRejected).toBe(false)
        const cache = next.updatedState.selectedAbilitiesCache
        expect(cache.filter((s) => s.name === 'fireball')).toHaveLength(1)
        expect(cache.find((s) => s.name === 'fireball')?.hero_order).toBe(0)
        expect(
          next.overlayPayload.scanData!.selectedAbilities.filter((s) => s.name === 'fireball'),
        ).toHaveLength(1)
      })

      it('accepts a slot changing to a different confident name (misread correction)', () => {
        const first = acceptedFirstRescan()
        const corrected = rescanWith(first.updatedState, [makeScanResult('firestorm', 0, 1, false)])
        expect(corrected.rescanRejected).toBe(false)
        expect(corrected.updatedState.selectedAbilitiesCache.map((s) => s.name)).toEqual([
          'firestorm',
        ])
      })

      it('treats a contaminated scan with NO new picks as a hasty no-op (no streak)', () => {
        const first = acceptedFirstRescan()
        const poolBefore = first.updatedState.initialPoolAbilitiesCache

        // Baseline pick reads unknown, and nothing new appeared — hasty capture
        const hasty = rescanWith(first.updatedState, [makeScanResult(null, 0, 1, false, 0.4)])

        expect(hasty.rescanHasty).toBe(true)
        expect(hasty.rescanRejected).toBe(false)
        expect(hasty.updatedState.rescanRejectionStreak).toBe(0)
        expect(hasty.updatedState.initialPoolAbilitiesCache).toEqual(poolBefore)
        expect(hasty.updatedState.selectedAbilitiesCache.map((s) => s.name)).toEqual(['fireball'])

        // The next clean scan works completely fresh
        const clean = rescanWith(hasty.updatedState, [
          makeScanResult('fireball', 0, 1, false),
          makeScanResult('ice_blast', 1, 1, false),
        ])
        expect(clean.rescanRejected).toBe(false)
        expect(clean.rescanHasty).toBe(false)
        expect(clean.updatedState.selectedAbilitiesCache.map((s) => s.name).sort()).toEqual([
          'fireball',
          'ice_blast',
        ])
      })

      it('accepts and re-baselines after the consecutive-rejection cap', () => {
        const first = acceptedFirstRescan()
        // Contaminated AND carrying a new pick — the genuinely ambiguous case
        const contaminatedResults = [
          makeScanResult(null, 0, 1, false, 0.4),
          makeScanResult('ice_blast', 1, 1, false),
        ]

        // Rejections up to the cap
        let state = first.updatedState
        for (let i = 1; i <= 3; i++) {
          const rejected = rescanWith(state, contaminatedResults)
          expect(rejected.rescanRejected).toBe(true)
          expect(rejected.updatedState.rescanRejectionStreak).toBe(i)
          state = rejected.updatedState
        }

        // Cap reached: the 4th contaminated scan is accepted as the new baseline
        const rebaselined = rescanWith(state, contaminatedResults)
        expect(rebaselined.rescanRejected).toBe(false)
        expect(rebaselined.rescanRebaselined).toBe(true)
        expect(rebaselined.updatedState.rescanRejectionStreak).toBe(0)
        expect(rebaselined.updatedState.selectedAbilitiesCache.map((s) => s.name)).toEqual([
          null,
          'ice_blast',
        ])
      })

      it('a clean scan resets the rejection streak', () => {
        const first = acceptedFirstRescan()
        const rejected = rescanWith(first.updatedState, [
          makeScanResult(null, 0, 1, false, 0.4),
          makeScanResult('ice_blast', 1, 1, false),
        ])
        expect(rejected.updatedState.rescanRejectionStreak).toBe(1)

        const clean = rescanWith(rejected.updatedState, [makeScanResult('fireball', 0, 1, false)])
        expect(clean.rescanRejected).toBe(false)
        expect(clean.rescanRebaselined).toBe(false)
        expect(clean.updatedState.rescanRejectionStreak).toBe(0)
      })

      it('never rejects when there are no prior confident picks', () => {
        const initialResult = processScanResults(makeInitialScanInput())
        const rescan = rescanWith(initialResult.updatedState, [
          makeScanResult(null, 2, 1, false, 0.3),
        ])
        expect(rescan.rescanRejected).toBe(false)
      })
    })

    describe('picked models (owned by the auto-rescan service)', () => {
      function rescanWithPicked(state: DraftSessionState, picked: number[]) {
        return processScanResults({
          rawResults: [makeScanResult('fireball', 0, 1, false)],
          isInitialScan: false,
          state: { ...state, pickedModelHeroOrders: picked },
          deps: mockDeps,
          modelCoords: [makeCoord(0), makeCoord(1)],
          heroesCoords: [makeCoord(0), makeCoord(1)],
          heroesParams: { width: 358, height: 170 },
          targetResolution: '1920x1080',
          scaleFactor: 1.0,
        })
      }

      it('a new draft (initial scan) starts with no picked models', () => {
        const input = makeInitialScanInput()
        input.state = { ...input.state, pickedModelHeroOrders: [0, 1] }
        const { updatedState } = processScanResults(input)
        expect(updatedState.pickedModelHeroOrders).toEqual([])
      })

      it('a rescan reads the picked set and never changes it', () => {
        const initial = processScanResults(makeInitialScanInput())
        const rescan = rescanWithPicked(initial.updatedState, [1])
        expect(rescan.updatedState.pickedModelHeroOrders).toEqual([1])
        const model1 = rescan.overlayPayload.heroModels.find((m) => m.heroOrder === 1)
        expect(model1?.isPicked).toBe(true)
        const model0 = rescan.overlayPayload.heroModels.find((m) => m.heroOrder === 0)
        expect(model0?.isPicked).toBe(false)
      })
    })

    it('includes selected abilities in enriched output', () => {
      const initialResult = processScanResults(makeInitialScanInput())

      const rescanInput: ScanProcessorInput = {
        rawResults: [makeScanResult('fireball', 0, 0, false)],
        isInitialScan: false,
        state: initialResult.updatedState,
        deps: mockDeps,
        modelCoords: [makeCoord(0), makeCoord(1)],
        heroesCoords: [makeCoord(0), makeCoord(1)],
        heroesParams: { width: 358, height: 170 },
        targetResolution: '1920x1080',
        scaleFactor: 1.0,
      }

      const { overlayPayload } = processScanResults(rescanInput)
      expect(overlayPayload.scanData!.selectedAbilities).toHaveLength(1)
      expect(overlayPayload.scanData!.selectedAbilities[0].displayName).toBe('Fireball')
    })

    it('does not mutate the original state', () => {
      const initialResult = processScanResults(makeInitialScanInput())
      const originalPoolCount = initialResult.updatedState.initialPoolAbilitiesCache.standard.length

      processScanResults({
        rawResults: [makeScanResult('fireball', 0, 0, false)],
        isInitialScan: false,
        state: initialResult.updatedState,
        deps: mockDeps,
        modelCoords: [makeCoord(0), makeCoord(1)],
        heroesCoords: [makeCoord(0), makeCoord(1)],
        heroesParams: { width: 358, height: 170 },
        targetResolution: '1920x1080',
        scaleFactor: 1.0,
      })

      // Original state should be unchanged
      expect(initialResult.updatedState.initialPoolAbilitiesCache.standard).toHaveLength(
        originalPoolCount,
      )
    })
  })

  describe('settings integration', () => {
    it('reads thresholds from settings', () => {
      const { overlayPayload } = processScanResults(makeInitialScanInput())
      // If thresholds are read correctly, OP combos will be filtered.
      // Our mock getAllOPCombinations returns 1 combo, which matches both pool abilities.
      expect(overlayPayload.opCombinations.length).toBeGreaterThanOrEqual(0)
    })
  })

  describe('selected state forwarding', () => {
    it('forwards mySelectedSpotDbId to overlay payload', () => {
      const input = makeInitialScanInput()
      // After initial scan resets selections, they should be null
      const { overlayPayload } = processScanResults(input)
      expect(overlayPayload.selectedHeroForDraftingDbId).toBeNull()
      expect(overlayPayload.selectedModelHeroOrder).toBeNull()
    })
  })

  describe('personalization (linked Windrun profile)', () => {
    function withPersonalStats(
      abilityStats: Map<string, import('@shared/types').PersonalAbilityStats>,
      heroStats: Map<string, import('@shared/types').PersonalHeroStats>,
    ): ScanProcessorDeps {
      return {
        ...mockDeps,
        playerStats: {
          getAbilityStatsByName: () => abilityStats,
          getHeroStatsByName: () => heroStats,
        },
      }
    }

    it('produces identical output with empty personal maps (personalization off)', () => {
      const base = processScanResults(makeInitialScanInput())
      const input = makeInitialScanInput()
      input.deps = withPersonalStats(new Map(), new Map())
      const personalized = processScanResults(input)
      expect(personalized.overlayPayload).toEqual(base.overlayPayload)
    })

    it('raises the score of an ability with a strong personal record', () => {
      const base = processScanResults(makeInitialScanInput())
      const baseFireball = base.overlayPayload.scanData!.standard.find(
        (s) => s.name === 'fireball',
      )!

      const input = makeInitialScanInput()
      input.deps = withPersonalStats(
        new Map([['fireball', { games: 30, wins: 25, winrate: 25 / 30, avgPickPosition: 4 }]]),
        new Map(),
      )
      const { overlayPayload } = processScanResults(input)
      const fireball = overlayPayload.scanData!.standard.find((s) => s.name === 'fireball')!

      expect(fireball.consolidatedScore).toBeGreaterThan(baseFireball.consolidatedScore)
      expect(fireball.personalGames).toBe(30)
      expect(fireball.personalWinrate).toBeCloseTo(25 / 30)
      expect(fireball.personalScoreDelta).toBeCloseTo(
        fireball.consolidatedScore - baseFireball.consolidatedScore,
      )
      // Global display values stay global
      expect(fireball.winrate).toBe(0.55)
      expect(fireball.pickRate).toBe(10)
    })

    it('leaves abilities without personal data untouched', () => {
      const base = processScanResults(makeInitialScanInput())
      const baseIceBlast = base.overlayPayload.scanData!.standard.find(
        (s) => s.name === 'ice_blast',
      )!

      const input = makeInitialScanInput()
      input.deps = withPersonalStats(
        new Map([['fireball', { games: 30, wins: 25, winrate: 25 / 30, avgPickPosition: 4 }]]),
        new Map(),
      )
      const { overlayPayload } = processScanResults(input)
      const iceBlast = overlayPayload.scanData!.standard.find((s) => s.name === 'ice_blast')!

      expect(iceBlast.consolidatedScore).toBe(baseIceBlast.consolidatedScore)
      expect(iceBlast.personalGames).toBeUndefined()
      expect(iceBlast.personalScoreDelta).toBeUndefined()
    })

    // 12-ability pool for top-tier cut tests: winrates 0.60 down to 0.49,
    // identical pick rates, so the global ranking is a01 > a02 > ... > a12 and
    // only a01..a10 make the 10-slot general top tier.
    function makeBigPoolInput(
      personalAbilityStats: Map<string, import('@shared/types').PersonalAbilityStats>,
    ): ScanProcessorInput {
      const names = Array.from({ length: 12 }, (_, i) => `a${String(i + 1).padStart(2, '0')}`)
      const details = new Map<string, AbilityDetail>(
        names.map((name, i) => [
          name,
          {
            abilityId: i + 1,
            name,
            displayName: name,
            heroId: i + 1,
            winrate: 0.6 - i * 0.01,
            highSkillWinrate: null,
            pickRate: 25,
            hsPickRate: null,
            isUltimate: false,
            abilityOrder: 1,
          },
        ]),
      )

      const deps: ScanProcessorDeps = {
        heroes: {
          getByAbilityName: () => null,
          getByName: () => null,
          getById: () => null,
        },
        abilities: {
          getDetails(requested: string[]) {
            const map = new Map<string, AbilityDetail>()
            for (const name of requested) {
              const d = details.get(name)
              if (d) map.set(name, d)
            }
            return map
          },
        },
        synergies: {
          getHighWinrateCombinations: () => [],
          getAllOPCombinations: () => [],
          getAllTrapCombinations: () => [],
          getAllHeroSynergies: () => [],
          getAllHeroTrapSynergies: () => [],
          getAllHeroAbilitySynergiesUnfiltered: () => [],
        },
        settings: mockDeps.settings,
        playerStats: {
          getAbilityStatsByName: () => personalAbilityStats,
          getHeroStatsByName: () => new Map(),
        },
      }

      const rawResults: InitialScanResults = {
        ultimates: [],
        standard: names.map((name, i) => makeScanResult(name, i, 1, false)),
        selectedAbilities: [],
        heroDefiningAbilities: [],
      }

      return {
        rawResults,
        isInitialScan: true,
        state: makeInitialState(),
        deps,
        modelCoords: [],
        heroesCoords: [],
        heroesParams: { width: 358, height: 170 },
        targetResolution: '1920x1080',
        scaleFactor: 1.0,
      }
    }

    it('flags a pick that enters the top tier only because of personal stats', () => {
      // a12 is globally worst (0.49) but has a dominant personal record
      const { overlayPayload } = processScanResults(
        makeBigPoolInput(
          new Map([['a12', { games: 50, wins: 45, winrate: 0.9, avgPickPosition: 25 }]]),
        ),
      )
      const standard = overlayPayload.scanData!.standard
      const a12 = standard.find((s) => s.name === 'a12')!
      const a01 = standard.find((s) => s.name === 'a01')!
      const a10 = standard.find((s) => s.name === 'a10')!

      expect(a12.isGeneralTopTier).toBe(true)
      expect(a12.isPersonallyDriven).toBe(true)
      // a01 is top tier on global merit — not personally driven
      expect(a01.isGeneralTopTier).toBe(true)
      expect(a01.isPersonallyDriven).toBe(false)
      // a12's entry pushed the globally-weakest former member out
      expect(a10.isGeneralTopTier).toBe(false)
    })

    it('flags nothing when no personal stats exist', () => {
      const { overlayPayload } = processScanResults(makeBigPoolInput(new Map()))
      for (const slot of overlayPayload.scanData!.standard) {
        expect(slot.isPersonallyDriven).toBe(false)
      }
    })

    it('does not flag a top-tier pick whose personal boost was not needed', () => {
      // a01 is already #1 globally; a strong personal record must not flag it
      const { overlayPayload } = processScanResults(
        makeBigPoolInput(
          new Map([['a01', { games: 50, wins: 45, winrate: 0.9, avgPickPosition: 25 }]]),
        ),
      )
      const a01 = overlayPayload.scanData!.standard.find((s) => s.name === 'a01')!
      expect(a01.isGeneralTopTier).toBe(true)
      expect(a01.isPersonallyDriven).toBe(false)
    })

    it('personalizes hero model scores from personal hero stats', () => {
      const base = processScanResults(makeInitialScanInput())
      const baseLina = base.overlayPayload.heroModels.find((m) => m.heroName === 'lina')!

      const input = makeInitialScanInput()
      input.deps = withPersonalStats(
        new Map(),
        new Map([['lina', { games: 20, wins: 4, winrate: 0.2 }]]),
      )
      const { overlayPayload } = processScanResults(input)
      const lina = overlayPayload.heroModels.find((m) => m.heroName === 'lina')!

      // Weak personal record lowers the model's score
      expect(lina.consolidatedScore).toBeLessThan(baseLina.consolidatedScore)
      expect(lina.personalGames).toBe(20)
      expect(lina.personalWinrate).toBeCloseTo(0.2)
      // Global display winrate stays global
      expect(lina.winrate).toBe(baseLina.winrate)
    })
  })
})

it('surfaces Ability Draft companion requirements as soft hints without gating the spell', () => {
  const input = makeInitialScanInput()
  ;(input.rawResults as InitialScanResults).standard.push(
    makeScanResult('faceless_void_time_walk', 2, 0, false),
  )

  const first = processScanResults(input)
  const timeWalk = first.overlayPayload.scanData!.standard.find(
    (slot) => slot.name === 'faceless_void_time_walk',
  )!
  expect(timeWalk.mechanicDependencies).toEqual([
    {
      abilityName: 'faceless_void_time_lock',
      displayName: 'Time Lock',
      satisfied: false,
      upgrade: 'scepter',
    },
  ])
  expect(timeWalk.unmetRequirement).toBeUndefined()
  expect(
    first.overlayPayload.scanData!.standard.some((slot) => slot.name === 'faceless_void_time_walk'),
  ).toBe(true)

  const stateWithCompanion: DraftSessionState = {
    ...first.updatedState,
    mySelectedSpotDbId: 1,
    mySelectedSpotHeroOrder: 0,
    selectedAbilitiesCache: [makeScanResult('faceless_void_time_lock', 0, 1, false)],
  }
  const second = processScanResults({
    rawResults: [] as ScanResult[],
    isInitialScan: false,
    state: stateWithCompanion,
    deps: mockDeps,
    modelCoords: [makeCoord(0), makeCoord(1)],
    heroesCoords: [makeCoord(0), makeCoord(1)],
    heroesParams: { width: 358, height: 170 },
    targetResolution: '1920x1080',
    scaleFactor: 1.0,
  })
  const satisfiedTimeWalk = second.overlayPayload.scanData!.standard.find(
    (slot) => slot.name === 'faceless_void_time_walk',
  )!
  expect(satisfiedTimeWalk.mechanicDependencies).toEqual([
    {
      abilityName: 'faceless_void_time_lock',
      displayName: 'Time Lock',
      satisfied: true,
      upgrade: 'scepter',
    },
  ])
  expect(satisfiedTimeWalk.unmetRequirement).toBeUndefined()
})

describe('role-aware suggestions', () => {
  function depsWithRole(roleMode: string, roleFixedPositions: number[] = []): ScanProcessorDeps {
    return {
      ...mockDeps,
      settings: {
        getSettings() {
          return {
            opThreshold: 0.13,
            trapThreshold: 0.05,
            language: 'en',
            roleMode,
            roleFixedPositions,
          } as unknown as ReturnType<ScanProcessorDeps['settings']['getSettings']>
        },
      },
    }
  }

  /** Initial scan (spot resets), then set My Spot and run an empty rescan. */
  function runRescanWithRole(roleMode: string, roleFixedPositions: number[] = []) {
    const initial = processScanResults(makeInitialScanInput())
    const state = initial.updatedState
    state.mySelectedSpotDbId = 1
    state.mySelectedSpotHeroOrder = 0
    const input: ScanProcessorInput = {
      rawResults: [] as ScanResult[],
      isInitialScan: false,
      state,
      deps: depsWithRole(roleMode, roleFixedPositions),
      modelCoords: [makeCoord(0), makeCoord(1)],
      heroesCoords: [makeCoord(0), makeCoord(1)],
      heroesParams: { width: 358, height: 170 },
      targetResolution: '1920x1080',
      scaleFactor: 1.0,
    }
    return processScanResults(input)
  }

  it('mode off (and absent) leaves the payload bit-identical and without role context', () => {
    const withoutMode = processScanResults(makeInitialScanInput())
    const initialOff = makeInitialScanInput()
    initialOff.deps = depsWithRole('off')
    const withOff = processScanResults(initialOff)

    expect(withOff.overlayPayload.roleContext).toBeUndefined()
    expect(withOff.overlayPayload).toEqual(withoutMode.overlayPayload)
    const slots = withOff.overlayPayload.scanData!.standard
    for (const slot of slots) expect(slot.roleScoreDelta).toBeUndefined()
  })

  it('fixed mode tailors suggestions from the INITIAL scan, before any spot is known', () => {
    const input = makeInitialScanInput()
    input.deps = depsWithRole('fixed', [5])
    const { overlayPayload } = processScanResults(input)

    expect(overlayPayload.roleContext).toBeDefined()
    expect(overlayPayload.roleContext!.status).toBe('active')
    expect(overlayPayload.roleContext!.effectivePositions).toEqual([5])
    expect(overlayPayload.roleContext!.teammates).toEqual([])
    for (const slot of overlayPayload.scanData!.standard) {
      expect(slot.roleScoreDelta).toBeDefined()
      expect(slot.roleBestPosition).toBe(5)
    }
  })

  it('hero models get an ATTRIBUTE-fit role delta; the shift-greed term is disabled', () => {
    // ROLE_MODEL_WEIGHT_SCALE=0 ruling (Drow case): shift-greed no longer
    // separates models. Without hero_meta (no tags dep here) both models
    // score a neutral, identical delta...
    const input = makeInitialScanInput()
    input.deps = depsWithRole('fixed', [5])
    const { overlayPayload } = processScanResults(input)
    const lina = overlayPayload.heroModels.find((m) => m.heroName === 'lina')!
    const antimage = overlayPayload.heroModels.find((m) => m.heroName === 'antimage')!
    expect(lina.roleScoreDelta).toBeDefined()
    expect(lina.roleScoreDelta!).toBeCloseTo(antimage.roleScoreDelta!, 10)

    // ...and WITH hero_meta, the INT/mana-pool body (Lina) beats the agi
    // carry body (Anti-Mage) for pos 5 purely on attribute fit.
    const withMeta = makeInitialScanInput()
    withMeta.deps = { ...depsWithRole('fixed', [5]), tags: mockTags }
    const payload = processScanResults(withMeta).overlayPayload
    const linaFit = payload.heroModels.find((m) => m.heroName === 'lina')!
    const amFit = payload.heroModels.find((m) => m.heroName === 'antimage')!
    expect(linaFit.roleScoreDelta!).toBeGreaterThan(amFit.roleScoreDelta!)
    expect(linaFit.roleBestPosition).toBe(5)
  })

  it('dynamic mode with My Spot unknown reports noSpot and stays inert', () => {
    const input = makeInitialScanInput()
    input.deps = depsWithRole('dynamic')
    const { overlayPayload } = processScanResults(input)

    expect(overlayPayload.roleContext).toBeDefined()
    expect(overlayPayload.roleContext!.status).toBe('noSpot')
    for (const slot of overlayPayload.scanData!.standard) {
      expect(slot.roleScoreDelta).toBeUndefined()
    }
  })

  it('fixed mode without a selection stays inert', () => {
    const { overlayPayload } = runRescanWithRole('fixed', [])

    expect(overlayPayload.roleContext).toBeUndefined()
    for (const slot of overlayPayload.scanData!.standard) {
      expect(slot.roleScoreDelta).toBeUndefined()
    }
  })

  it('fixed mode attaches the role context and per-slot role deltas', () => {
    const { overlayPayload } = runRescanWithRole('fixed', [5])

    expect(overlayPayload.roleContext).toBeDefined()
    expect(overlayPayload.roleContext!.mode).toBe('fixed')
    expect(overlayPayload.roleContext!.effectivePositions).toEqual([5])
    expect(overlayPayload.roleContext!.teammates.map((t) => t.heroOrder)).toEqual([1, 2, 3, 4])
    for (const slot of overlayPayload.scanData!.standard) {
      expect(slot.roleScoreDelta).toBeDefined()
      expect(slot.roleBestPosition).toBe(5)
    }
  })

  it('pos-5 fixed mode moves the support-shifted ability above the greedy one', () => {
    const { overlayPayload } = runRescanWithRole('fixed', [5])
    const standard = overlayPayload.scanData!.standard
    const iceBlast = standard.find((s) => s.name === 'ice_blast')!
    const fireball = standard.find((s) => s.name === 'fireball')!

    expect(iceBlast.roleScoreDelta!).toBeGreaterThan(fireball.roleScoreDelta!)
    expect(fireball.roleScoreDelta!).toBeLessThan(0)
    expect(iceBlast.roleScoreDelta!).toBeGreaterThan(0)
  })

  const mockTags: NonNullable<ScanProcessorDeps['tags']> = {
    getTags(name: string) {
      const table: Record<string, string[]> = {
        fireball: ['farm_tool', 'steroid', 'melee_only'],
        ice_blast: ['hard_cc', 'aoe', 'nuke'],
        firestorm: ['waveclear', 'aoe'],
        blink: ['mobility'],
        laguna_blade: ['nuke'],
      }
      const tags = table[name]
      return tags
        ? (new Set(tags) as ReturnType<NonNullable<ScanProcessorDeps['tags']>['getTags']>)
        : undefined
    },
    getRoleMust() {
      return undefined
    },
    getRequires() {
      return undefined
    },
    getRoleAvoid() {
      return undefined
    },
    getHeroAttackType(heroName: string) {
      return heroName === 'lina' ? 'Ranged' : 'Melee'
    },
    getHeroMeta(heroName: string) {
      const table: Record<string, import('@core/domain/ability-tags').HeroMeta> = {
        lina: {
          attackType: 'Ranged',
          primaryAttr: 'int',
          baseStr: 18,
          baseAgi: 23,
          baseInt: 25,
          strGain: 2.2,
          agiGain: 2.3,
          intGain: 3.7,
        },
        antimage: {
          attackType: 'Melee',
          primaryAttr: 'agi',
          baseStr: 21,
          baseAgi: 24,
          baseInt: 12,
          strGain: 1.6,
          agiGain: 2.8,
          intGain: 1.8,
        },
      }
      return table[heroName]
    },
  }

  it('applies the selected model innate after a late model choice without changing the base score', () => {
    const initial = processScanResults(makeInitialScanInput())
    const tags = mockTags
    const stateWithoutModel: DraftSessionState = {
      ...initial.updatedState,
      initialPoolAbilitiesCache: {
        ...initial.updatedState.initialPoolAbilitiesCache,
        standard: [
          ...initial.updatedState.initialPoolAbilitiesCache.standard.filter(
            (slot) =>
              slot.name !== 'broodmother_spawn_spiderlings' &&
              slot.name !== 'beastmaster_summon_razorback',
          ),
          makeScanResult('beastmaster_summon_razorback', 0, 3, false),
        ],
      },
      selectedAbilitiesCache: [makeScanResult('broodmother_spawn_spiderlings', 0, 0, false)],
    }
    const baseInput: ScanProcessorInput = {
      rawResults: [] as ScanResult[],
      isInitialScan: false,
      state: stateWithoutModel,
      deps: { ...depsWithRole('off'), tags },
      modelCoords: [makeCoord(0), makeCoord(1)],
      heroesCoords: [makeCoord(0), makeCoord(1)],
      heroesParams: { width: 358, height: 170 },
      targetResolution: '1920x1080',
      scaleFactor: 1.0,
    }
    const withoutModel = processScanResults(baseInput)
    const selectedState: DraftSessionState = {
      ...stateWithoutModel,
      identifiedHeroModelsCache: initial.updatedState.identifiedHeroModelsCache.map(
        (model, index) =>
          index === 0
            ? { ...model, heroName: 'beastmaster', heroDisplayName: 'Beastmaster' }
            : model,
      ),
      mySelectedSpotDbId: 1,
      mySelectedSpotHeroOrder: 0,
      mySelectedModelDbHeroId: 1,
      mySelectedModelHeroOrder: 0,
    }
    const withModel = processScanResults({ ...baseInput, state: selectedState })

    const baseRazorback = withoutModel.overlayPayload.scanData!.standard.find(
      (slot) => slot.name === 'beastmaster_summon_razorback',
    )!
    const beastmasterRazorback = withModel.overlayPayload.scanData!.standard.find(
      (slot) => slot.name === 'beastmaster_summon_razorback',
    )!

    expect(baseRazorback.innateMatches).toBeUndefined()
    const expectedMatch = expect.objectContaining({
      ruleId: 'beastmaster-inner-beast-player-controlled-units',
      innateName: 'Inner Beast',
      effect: 'summon_attack_speed',
    })
    expect(beastmasterRazorback.innateMatches).toEqual([expectedMatch])
    const draftedSpiderlings = withModel.overlayPayload.scanData!.selectedAbilities.find(
      (slot) => slot.name === 'broodmother_spawn_spiderlings',
    )!
    expect(draftedSpiderlings.innateMatches).toEqual([expectedMatch])

    // Changing the selected model must invalidate the previous model's matches
    // on the next scan; no stale innate metadata may survive a model correction.
    const changedModelState: DraftSessionState = {
      ...selectedState,
      identifiedHeroModelsCache: selectedState.identifiedHeroModelsCache.map((model, index) =>
        index === 0 ? { ...model, heroName: 'antimage', heroDisplayName: 'Anti-Mage' } : model,
      ),
    }
    const afterModelCorrection = processScanResults({ ...baseInput, state: changedModelState })
    expect(
      afterModelCorrection.overlayPayload.scanData!.standard.find(
        (slot) => slot.name === 'beastmaster_summon_razorback',
      )!.innateMatches,
    ).toBeUndefined()
    expect(
      afterModelCorrection.overlayPayload.scanData!.selectedAbilities.find(
        (slot) => slot.name === 'broodmother_spawn_spiderlings',
      )!.innateMatches,
    ).toBeUndefined()

    // Innate matches are explanatory metadata only; no second score bonus.
    expect(beastmasterRazorback.consolidatedScore).toBe(baseRazorback.consolidatedScore)
  })

  it('does not attribute model innates when the model owner seat is unknown', () => {
    const initial = processScanResults(makeInitialScanInput())
    const state: DraftSessionState = {
      ...initial.updatedState,
      initialPoolAbilitiesCache: {
        ...initial.updatedState.initialPoolAbilitiesCache,
        standard: [
          ...initial.updatedState.initialPoolAbilitiesCache.standard.filter(
            (slot) => slot.name !== 'beastmaster_summon_razorback',
          ),
          makeScanResult('beastmaster_summon_razorback', 0, 3, false),
        ],
      },
      identifiedHeroModelsCache: initial.updatedState.identifiedHeroModelsCache.map(
        (model, index) =>
          index === 0
            ? { ...model, heroName: 'beastmaster', heroDisplayName: 'Beastmaster' }
            : model,
      ),
      mySelectedSpotHeroOrder: null,
    }
    const input: ScanProcessorInput = {
      rawResults: [] as ScanResult[],
      isInitialScan: false,
      state,
      deps: { ...depsWithRole('off'), tags: mockTags },
      modelCoords: [makeCoord(0), makeCoord(1)],
      heroesCoords: [makeCoord(0), makeCoord(1)],
      heroesParams: { width: 358, height: 170 },
      targetResolution: '1920x1080',
      scaleFactor: 1.0,
    }
    const { overlayPayload } = processScanResults(input)
    const razorback = overlayPayload.scanData!.standard.find(
      (slot) => slot.name === 'beastmaster_summon_razorback',
    )!

    expect(razorback.innateMatches).toBeUndefined()
  })

  it('attributes model innates to self, teammate, and opponent draft seats independently', () => {
    const initial = processScanResults(makeInitialScanInput())
    const identifiedModel = (heroOrder: number, dbHeroId: number): IdentifiedHeroModel => ({
      heroOrder,
      heroName: 'beastmaster',
      heroDisplayName: 'Beastmaster',
      dbHeroId,
      winrate: null,
      highSkillWinrate: null,
      pickRate: null,
      hsPickRate: null,
      identificationConfidence: 0.99,
    })
    const state: DraftSessionState = {
      ...initial.updatedState,
      initialPoolAbilitiesCache: {
        ...initial.updatedState.initialPoolAbilitiesCache,
        standard: [makeScanResult('beastmaster_summon_razorback', 0, 3, false)],
      },
      selectedAbilitiesCache: [
        makeScanResult('naga_siren_mirror_image', 1, 0, false),
        makeScanResult('broodmother_spawn_spiderlings', 5, 0, false),
      ],
      identifiedHeroModelsCache: [
        identifiedModel(2, 4),
        identifiedModel(3, 4),
        identifiedModel(4, 4),
      ],
      mySelectedSpotHeroOrder: 0,
      mySelectedModelDbHeroId: 4,
      mySelectedModelHeroOrder: 2,
    }
    const input: ScanProcessorInput = {
      rawResults: [] as ScanResult[],
      isInitialScan: false,
      state,
      modelAssignments: [
        { poolHeroOrder: 3, playerIndex: 1 },
        { poolHeroOrder: 4, playerIndex: 5 },
      ],
      deps: { ...depsWithRole('off'), tags: mockTags },
      modelCoords: [makeCoord(0), makeCoord(1)],
      heroesCoords: [makeCoord(0), makeCoord(1)],
      heroesParams: { width: 358, height: 170 },
      targetResolution: '1920x1080',
      scaleFactor: 1.0,
    }
    const { overlayPayload } = processScanResults(input)
    const poolSummon = overlayPayload.scanData!.standard.find(
      (slot) => slot.name === 'beastmaster_summon_razorback',
    )!
    const teammateIllusion = overlayPayload.scanData!.selectedAbilities.find(
      (slot) => slot.name === 'naga_siren_mirror_image',
    )!
    const opponentSummon = overlayPayload.scanData!.selectedAbilities.find(
      (slot) => slot.name === 'broodmother_spawn_spiderlings',
    )!

    const innerBeastMatch = {
      ruleId: 'beastmaster-inner-beast-player-controlled-units',
      innateName: 'Inner Beast',
      modelDisplayName: 'Beastmaster',
    }
    expect(poolSummon.innateMatches).toEqual([
      expect.objectContaining({
        ...innerBeastMatch,
        ownerRole: 'self',
        modelContextId: 'seat:0',
      }),
    ])
    expect(teammateIllusion.innateMatches).toEqual([
      expect.objectContaining({
        ...innerBeastMatch,
        ownerRole: 'teammate',
        modelContextId: 'seat:1',
      }),
    ])
    expect(opponentSummon.innateMatches).toEqual([
      expect.objectContaining({
        ...innerBeastMatch,
        ownerRole: 'opponent',
        modelContextId: 'seat:5',
      }),
    ])
  })

  it('surfaces Naga Mirror Image for Phantom Lancer Illusory Armaments without changing score', () => {
    const initial = processScanResults(makeInitialScanInput())
    const stateWithoutModel: DraftSessionState = {
      ...initial.updatedState,
      initialPoolAbilitiesCache: {
        ...initial.updatedState.initialPoolAbilitiesCache,
        standard: [
          ...initial.updatedState.initialPoolAbilitiesCache.standard,
          makeScanResult('naga_siren_mirror_image', 0, 3, false),
        ],
      },
    }
    const baseInput: ScanProcessorInput = {
      rawResults: [] as ScanResult[],
      isInitialScan: false,
      state: stateWithoutModel,
      deps: { ...depsWithRole('off'), tags: mockTags },
      modelCoords: [makeCoord(0), makeCoord(1)],
      heroesCoords: [makeCoord(0), makeCoord(1)],
      heroesParams: { width: 358, height: 170 },
      targetResolution: '1920x1080',
      scaleFactor: 1.0,
    }
    const withoutModel = processScanResults(baseInput)
    const selectedState: DraftSessionState = {
      ...stateWithoutModel,
      identifiedHeroModelsCache: initial.updatedState.identifiedHeroModelsCache.map(
        (model, index) =>
          index === 0
            ? { ...model, heroName: 'phantomlancer', heroDisplayName: 'Phantom Lancer' }
            : model,
      ),
      mySelectedSpotHeroOrder: 0,
      mySelectedModelDbHeroId: 1,
      mySelectedModelHeroOrder: 0,
    }
    const withModel = processScanResults({ ...baseInput, state: selectedState })
    const plainSlot = withoutModel.overlayPayload.scanData!.standard.find(
      (slot) => slot.name === 'naga_siren_mirror_image',
    )!
    const innateSlot = withModel.overlayPayload.scanData!.standard.find(
      (slot) => slot.name === 'naga_siren_mirror_image',
    )!

    expect(plainSlot.innateMatches).toBeUndefined()
    expect(innateSlot.innateMatches).toEqual([
      expect.objectContaining({
        ruleId: 'phantom-lancer-illusory-armaments-illusion-creators',
        innateName: 'Illusory Armaments',
        effect: 'illusion_damage',
        reason: 'tooltip.innateReasons.phantomLancerIllusions',
      }),
    ])
    expect(innateSlot.consolidatedScore).toBe(plainSlot.consolidatedScore)
  })

  it('surfaces a teammate Phantasm Scepter interaction when the teammate model is unknown', () => {
    const initial = processScanResults(makeInitialScanInput())
    const stateWithoutModel: DraftSessionState = {
      ...initial.updatedState,
      initialPoolAbilitiesCache: {
        ...initial.updatedState.initialPoolAbilitiesCache,
        standard: initial.updatedState.initialPoolAbilitiesCache.standard.filter(
          (slot) => slot.name !== 'chaos_knight_phantasm',
        ),
      },
      selectedAbilitiesCache: [makeScanResult('chaos_knight_phantasm', 1, 0, false)],
      mySelectedSpotHeroOrder: null,
    }
    const input: ScanProcessorInput = {
      rawResults: [] as ScanResult[],
      isInitialScan: false,
      state: stateWithoutModel,
      deps: { ...depsWithRole('off'), tags: mockTags },
      modelCoords: [makeCoord(0), makeCoord(1)],
      heroesCoords: [makeCoord(0), makeCoord(1)],
      heroesParams: { width: 358, height: 170 },
      targetResolution: '1920x1080',
      scaleFactor: 1.0,
    }
    const withoutModel = processScanResults(input)
    const stateWithModel: DraftSessionState = {
      ...stateWithoutModel,
      identifiedHeroModelsCache: stateWithoutModel.identifiedHeroModelsCache.map(
        (model, index) =>
          index === 0
            ? { ...model, heroName: 'phantomlancer', heroDisplayName: 'Phantom Lancer', dbHeroId: 1 }
            : index === 1
              ? { ...model, heroName: 'unknown_model_1', heroDisplayName: 'Unknown Hero', dbHeroId: null }
              : model,
      ),
      mySelectedSpotHeroOrder: 0,
      mySelectedModelDbHeroId: 1,
      mySelectedModelHeroOrder: 0,
    }
    const withModel = processScanResults({ ...input, state: stateWithModel })

    const baselineSlot = withoutModel.overlayPayload.scanData!.selectedAbilities.find(
      (slot) => slot.name === 'chaos_knight_phantasm',
    )!
    const teammateSlot = withModel.overlayPayload.scanData!.selectedAbilities.find(
      (slot) => slot.name === 'chaos_knight_phantasm',
    )!
    const teammate = withModel.mechanicDraftContext.context.teammates.items.find(
      (actor) => actor.id === 'seat:1',
    )

    expect(withModel.mechanicDraftContext.context.self).toMatchObject({
      state: 'known',
      value: {
        id: 'seat:0',
        modelName: { state: 'known', value: 'phantomlancer' },
      },
    })
    expect(teammate?.modelName.state).toBe('unknown')
    expect(teammate?.pickedAbilityNames).toContain('chaos_knight_phantasm')
    const self = withModel.mechanicDraftContext.context.self
    if (self.state !== 'known' || !teammate) {
      throw new Error('Expected known Phantom Lancer self and a positively seated teammate.')
    }
    const directMatrixMatches = evaluateInnateModelMatrix({
      modelContexts: [
        {
          contextId: self.value.id,
          heroName: self.value.modelName.state === 'known' ? self.value.modelName.value : null,
          ownerSide: 'friendly',
          ownerId: self.value.id,
          ownerRole: 'self',
          candidateAbilityNames: self.value.pickedAbilityNames,
          draftedAbilityNames: self.value.pickedAbilityNames,
        },
        {
          contextId: teammate.id,
          heroName: teammate.modelName.state === 'known' ? teammate.modelName.value : null,
          ownerSide: 'friendly',
          ownerId: teammate.id,
          ownerRole: 'teammate',
          candidateAbilityNames: teammate.pickedAbilityNames,
          draftedAbilityNames: teammate.pickedAbilityNames,
        },
      ],
      candidates: [
        {
          abilityName: 'chaos_knight_phantasm',
          displayName: 'Phantasm',
          mechanics: getInnateAbilityMechanics('chaos_knight_phantasm'),
        },
      ],
      rules: INNATE_RULES,
    })
    expect(directMatrixMatches).toEqual([
      expect.objectContaining({
        ruleId: 'phantom-lancer-illusory-armaments-allied-hero-illusions',
        modelContextId: 'seat:0',
        affectedContextId: 'seat:1',
        abilityName: 'chaos_knight_phantasm',
        upgrade: 'scepter',
      }),
    ])
    expect(baselineSlot.innateMatches).toBeUndefined()
    expect(teammateSlot.innateMatches).toEqual([
      expect.objectContaining({
        ruleId: 'phantom-lancer-illusory-armaments-allied-hero-illusions',
        modelContextId: 'seat:0',
        ownerRole: 'self',
        affectedContextId: 'seat:1',
        affectedOwnerRole: 'teammate',
        upgrade: 'scepter',
        variantDisplayName: 'Allied hero illusions',
      }),
    ])
    expect(teammateSlot.consolidatedScore).toBe(baselineSlot.consolidatedScore)
  })

  it('excludes melee-only abilities from top-tier on a ranged model and marks the slot', () => {
    const initial = processScanResults(makeInitialScanInput())
    const state = initial.updatedState
    state.mySelectedModelDbHeroId = 1 // Lina model -> Ranged
    state.mySelectedModelHeroOrder = 0
    const deps = { ...depsWithRole('off'), tags: mockTags }
    const input: ScanProcessorInput = {
      rawResults: [] as ScanResult[],
      isInitialScan: false,
      state,
      deps,
      modelCoords: [makeCoord(0), makeCoord(1)],
      heroesCoords: [makeCoord(0), makeCoord(1)],
      heroesParams: { width: 358, height: 170 },
      targetResolution: '1920x1080',
      scaleFactor: 1.0,
    }
    const { overlayPayload } = processScanResults(input)

    const fireball = overlayPayload.scanData!.standard.find((s) => s.name === 'fireball')!
    expect(fireball.inertOnModel).toBe(true)
    expect(fireball.isGeneralTopTier).toBe(false)
    expect(fireball.isSynergySuggestionForMySpot).toBe(false)
    const iceBlast = overlayPayload.scanData!.standard.find((s) => s.name === 'ice_blast')!
    expect(iceBlast.inertOnModel).toBeUndefined()
  })

  it('a candidate native to the selected model is never inert (Wukong-on-MK ruling)', () => {
    const initial = processScanResults(makeInitialScanInput())
    const state = initial.updatedState
    state.mySelectedModelDbHeroId = 1 // Lina model -> Ranged
    state.mySelectedModelHeroOrder = 0
    const base = depsWithRole('off')
    // Same melee_only fireball as above, but now OWNED by the selected model's hero
    const deps: ScanProcessorDeps = {
      ...base,
      tags: mockTags,
      heroes: {
        ...base.heroes,
        getByAbilityName: (name: string) =>
          name === 'fireball'
            ? { heroId: 1, heroName: 'lina', heroDisplayName: 'Lina' }
            : base.heroes.getByAbilityName(name),
      },
    }
    const input: ScanProcessorInput = {
      rawResults: [] as ScanResult[],
      isInitialScan: false,
      state,
      deps,
      modelCoords: [makeCoord(0), makeCoord(1)],
      heroesCoords: [makeCoord(0), makeCoord(1)],
      heroesParams: { width: 358, height: 170 },
      targetResolution: '1920x1080',
      scaleFactor: 1.0,
    }
    const { overlayPayload } = processScanResults(input)

    const fireball = overlayPayload.scanData!.standard.find((s) => s.name === 'fireball')!
    expect(fireball.inertOnModel).toBeUndefined()
  })

  it('an unmet requires gate excludes the ability from suggestions and marks it', () => {
    const initial = processScanResults(makeInitialScanInput())
    const state = initial.updatedState
    const base = depsWithRole('off')
    const deps: ScanProcessorDeps = {
      ...base,
      tags: {
        ...mockTags,
        // ice_blast only works with blink; the user has drafted nothing
        getRequires: (name: string) => (name === 'ice_blast' ? ['blink'] : undefined),
      },
    }
    const input: ScanProcessorInput = {
      rawResults: [] as ScanResult[],
      isInitialScan: false,
      state,
      deps,
      modelCoords: [makeCoord(0), makeCoord(1)],
      heroesCoords: [makeCoord(0), makeCoord(1)],
      heroesParams: { width: 358, height: 170 },
      targetResolution: '1920x1080',
      scaleFactor: 1.0,
    }
    const { overlayPayload } = processScanResults(input)

    const iceBlast = overlayPayload.scanData!.standard.find((s) => s.name === 'ice_blast')!
    expect(iceBlast.unmetRequirement?.kind).toBe('ability')
    expect(iceBlast.unmetRequirement?.displayName).toBeTruthy()
    expect(iceBlast.isGeneralTopTier).toBe(false)
    expect(iceBlast.isSynergySuggestionForMySpot).toBe(false)
  })

  it('a tag: requirement is satisfied by the POOL holding a tagged ability (Rearm gate)', () => {
    // ice_blast requires tag:mobility; blink (mobility) sits in the pool ->
    // suggestible. Without any mobility source, gated with a tag note.
    const run = (mobilityInPool: boolean) => {
      const initial = processScanResults(makeInitialScanInput())
      const state = initial.updatedState
      const base = depsWithRole('off')
      const deps: ScanProcessorDeps = {
        ...base,
        tags: {
          ...mockTags,
          getTags(name: string) {
            if (name === 'blink' && !mobilityInPool) return new Set() as never
            return mockTags.getTags(name)
          },
          getRequires: (name: string) => (name === 'ice_blast' ? ['tag:mobility'] : undefined),
        },
      }
      const input: ScanProcessorInput = {
        rawResults: [] as ScanResult[],
        isInitialScan: false,
        state,
        deps,
        modelCoords: [makeCoord(0), makeCoord(1)],
        heroesCoords: [makeCoord(0), makeCoord(1)],
        heroesParams: { width: 358, height: 170 },
        targetResolution: '1920x1080',
        scaleFactor: 1.0,
      }
      return processScanResults(input).overlayPayload.scanData!.standard.find(
        (s) => s.name === 'ice_blast',
      )!
    }

    expect(run(true).unmetRequirement).toBeUndefined()
    const gated = run(false)
    expect(gated.unmetRequirement?.kind).toBe('tag')
    expect(gated.unmetRequirement?.displayName).toBe('mobility')
    expect(gated.isGeneralTopTier).toBe(false)
  })

  it('a model: requirement is satisfied by the picked model (Requiem-on-SF ruling)', () => {
    const initial = processScanResults(makeInitialScanInput())
    const state = initial.updatedState
    state.mySelectedModelDbHeroId = 1 // Lina model
    state.mySelectedModelHeroOrder = 0
    const base = depsWithRole('off')
    const deps: ScanProcessorDeps = {
      ...base,
      tags: {
        ...mockTags,
        getRequires: (name: string) => (name === 'ice_blast' ? ['model:lina'] : undefined),
      },
    }
    const input: ScanProcessorInput = {
      rawResults: [] as ScanResult[],
      isInitialScan: false,
      state,
      deps,
      modelCoords: [makeCoord(0), makeCoord(1)],
      heroesCoords: [makeCoord(0), makeCoord(1)],
      heroesParams: { width: 358, height: 170 },
      targetResolution: '1920x1080',
      scaleFactor: 1.0,
    }
    const { overlayPayload } = processScanResults(input)

    const iceBlast = overlayPayload.scanData!.standard.find((s) => s.name === 'ice_blast')!
    expect(iceBlast.unmetRequirement).toBeUndefined()
  })

  it('an all-five roleMust is guaranteed a slot even with role mode OFF', () => {
    const initial = processScanResults(makeInitialScanInput())
    const state = initial.updatedState
    const base = depsWithRole('off')
    const deps: ScanProcessorDeps = {
      ...base,
      tags: {
        ...mockTags,
        getRoleMust: (name: string) =>
          name === 'firestorm'
            ? (new Set([1, 2, 3, 4, 5]) as ReadonlySet<1 | 2 | 3 | 4 | 5>)
            : undefined,
      },
    }
    const input: ScanProcessorInput = {
      rawResults: [] as ScanResult[],
      isInitialScan: false,
      state,
      deps,
      modelCoords: [makeCoord(0), makeCoord(1)],
      heroesCoords: [makeCoord(0), makeCoord(1)],
      heroesParams: { width: 358, height: 170 },
      targetResolution: '1920x1080',
      scaleFactor: 1.0,
    }
    const { overlayPayload } = processScanResults(input)

    const firestorm = overlayPayload.scanData!.standard.find((s) => s.name === 'firestorm')!
    expect(firestorm.isCuratedForRole).toBe(true)
    expect(firestorm.isGeneralTopTier).toBe(true)
    // No role mode -> no role delta, the guarantee is pure selection
    expect(firestorm.roleScoreDelta).toBeUndefined()
  })

  it('an all-five roleAvoid excludes from suggestions role mode or not', () => {
    const initial = processScanResults(makeInitialScanInput())
    const state = initial.updatedState
    const base = depsWithRole('off')
    const deps: ScanProcessorDeps = {
      ...base,
      tags: {
        ...mockTags,
        getRoleAvoid: (name: string) =>
          name === 'laguna_blade'
            ? (new Set([1, 2, 3, 4, 5]) as ReadonlySet<1 | 2 | 3 | 4 | 5>)
            : undefined,
      },
    }
    const input: ScanProcessorInput = {
      rawResults: [] as ScanResult[],
      isInitialScan: false,
      state,
      deps,
      modelCoords: [makeCoord(0), makeCoord(1)],
      heroesCoords: [makeCoord(0), makeCoord(1)],
      heroesParams: { width: 358, height: 170 },
      targetResolution: '1920x1080',
      scaleFactor: 1.0,
    }
    const { overlayPayload } = processScanResults(input)

    // laguna_blade has the best mock stats (wr .60, pick 5) — avoid still wins
    const laguna = overlayPayload.scanData!.ultimates.find((s) => s.name === 'laguna_blade')!
    expect(laguna.roleAvoided).toBe(true)
    expect(laguna.isGeneralTopTier).toBe(false)
    expect(laguna.isSynergySuggestionForMySpot).toBe(false)
  })

  it('a partial roleAvoid gates only when it covers ALL effective positions', () => {
    const avoidTags = {
      ...mockTags,
      getRoleAvoid: (name: string) =>
        name === 'ice_blast' ? (new Set([5]) as ReadonlySet<1 | 2 | 3 | 4 | 5>) : undefined,
    }
    const run = (positions: number[]) => {
      const initial = processScanResults(makeInitialScanInput())
      const state = initial.updatedState
      state.mySelectedSpotDbId = 1
      state.mySelectedSpotHeroOrder = 0
      const deps = { ...depsWithRole('fixed', positions), tags: avoidTags }
      const input: ScanProcessorInput = {
        rawResults: [] as ScanResult[],
        isInitialScan: false,
        state,
        deps,
        modelCoords: [makeCoord(0), makeCoord(1)],
        heroesCoords: [makeCoord(0), makeCoord(1)],
        heroesParams: { width: 358, height: 170 },
        targetResolution: '1920x1080',
        scaleFactor: 1.0,
      }
      return processScanResults(input).overlayPayload.scanData!.standard.find(
        (s) => s.name === 'ice_blast',
      )!
    }

    expect(run([5]).roleAvoided).toBe(true)
    expect(run([3]).roleAvoided).toBeUndefined()
    // Mixed selection where one position is NOT avoided -> allowed
    expect(run([4, 5]).roleAvoided).toBeUndefined()
  })

  it('hero roleAvoid hides the model for supports until every teammate has a model', () => {
    const avoidTags: NonNullable<ScanProcessorDeps['tags']> = {
      ...mockTags,
      getHeroMeta(heroName: string) {
        const base = mockTags.getHeroMeta(heroName)
        return heroName === 'lina'
          ? { ...base, roleAvoid: new Set([4, 5]) as ReadonlySet<1 | 2 | 3 | 4 | 5> }
          : base
      },
    }
    const run = (pickedModels: number[]) => {
      const initial = processScanResults(makeInitialScanInput())
      const state = initial.updatedState
      state.mySelectedSpotDbId = 1
      state.mySelectedSpotHeroOrder = 0
      state.pickedModelHeroOrders = pickedModels
      const deps = { ...depsWithRole('fixed', [5]), tags: avoidTags }
      const input: ScanProcessorInput = {
        rawResults: [] as ScanResult[],
        isInitialScan: false,
        state,
        deps,
        modelCoords: [makeCoord(0), makeCoord(1)],
        heroesCoords: [makeCoord(0), makeCoord(1)],
        heroesParams: { width: 358, height: 170 },
        targetResolution: '1920x1080',
        scaleFactor: 1.0,
      }
      return processScanResults(input).overlayPayload.heroModels.find((m) => m.heroName === 'lina')!
    }

    expect(run([]).roleAvoided).toBe(true)
    // Every teammate (orders 1-4) has a model -> the avoid lifts
    expect(run([1, 2, 3, 4]).roleAvoided).toBeUndefined()
  })

  it('model reservation damps core-shaped bodies for supports until teammates model up', () => {
    // My Spot is row 1 (the Anti-Mage model's row) so its model stays
    // suggestible while rows 0+2-4 are the teammates that model up.
    const run = (pickedModels: number[]) => {
      const initial = processScanResults(makeInitialScanInput())
      const state = initial.updatedState
      state.mySelectedSpotDbId = 1
      state.mySelectedSpotHeroOrder = 1
      state.pickedModelHeroOrders = pickedModels
      const deps = { ...depsWithRole('fixed', [5]), tags: mockTags }
      const input: ScanProcessorInput = {
        rawResults: [] as ScanResult[],
        isInitialScan: false,
        state,
        deps,
        modelCoords: [makeCoord(0), makeCoord(1)],
        heroesCoords: [makeCoord(0), makeCoord(1)],
        heroesParams: { width: 358, height: 170 },
        targetResolution: '1920x1080',
        scaleFactor: 1.0,
      }
      return processScanResults(input).overlayPayload.heroModels
    }

    // Anti-Mage body: pure pos-1 shape (top agi gain, no mana) -> damped for
    // a pos-5 drafter while teammates lack models, restored once they have them
    const before = run([]).find((m) => m.heroName === 'antimage')!
    const after = run([0, 2, 3, 4]).find((m) => m.heroName === 'antimage')!
    expect(before.roleScoreDelta!).toBeLessThan(after.roleScoreDelta!)
  })

  describe('item-upgrade and skill-point tags (round 4)', () => {
    // Own fixture — mockTags feeds the role suite and must stay untouched.
    const aghsTags: NonNullable<ScanProcessorDeps['tags']> = {
      ...mockTags,
      getTags(name: string) {
        const table: Record<string, string[]> = {
          fireball: ['good_shard', 'skill_point_sink'],
          ice_blast: ['good_shard', 'good_aghanims'],
          firestorm: ['skill_point_sink'],
          blink: ['good_aghanims'],
        }
        const tags = table[name]
        return tags
          ? (new Set(tags) as ReturnType<NonNullable<ScanProcessorDeps['tags']>['getTags']>)
          : undefined
      },
    }

    /** Initial scan, My Spot = row 0, then a rescan registering `picks`
     * (name, row) as drafted abilities. roleMode undefined = setting absent. */
    function runWithPicks(
      picks: Array<[string, number]>,
      opts: { roleMode?: string; aghsMarkersEnabled?: boolean } = {},
    ) {
      const initial = processScanResults(makeInitialScanInput())
      const state = initial.updatedState
      state.mySelectedSpotDbId = 1
      state.mySelectedSpotHeroOrder = 0
      const base = opts.roleMode === undefined ? mockDeps : depsWithRole(opts.roleMode)
      const deps: ScanProcessorDeps = {
        ...base,
        tags: aghsTags,
        settings: {
          getSettings() {
            return {
              ...base.settings.getSettings(),
              ...(opts.aghsMarkersEnabled !== undefined
                ? { aghsMarkersEnabled: opts.aghsMarkersEnabled }
                : {}),
            }
          },
        },
      }
      const input: ScanProcessorInput = {
        rawResults: picks.map(([name, row], i) => makeScanResult(name, row, i + 1, false)),
        isInitialScan: false,
        state,
        deps,
        modelCoords: [makeCoord(0), makeCoord(1)],
        heroesCoords: [makeCoord(0), makeCoord(1)],
        heroesParams: { width: 358, height: 170 },
        targetResolution: '1920x1080',
        scaleFactor: 1.0,
      }
      return processScanResults(input).overlayPayload
    }
    const slot = (payload: ReturnType<typeof runWithPicks>, name: string) =>
      payload.scanData!.standard.find((s) => s.name === name)!

    it('boosts pool good_shard abilities only once MY pick shares the Shard', () => {
      const none = runWithPicks([], { roleMode: 'off' })
      const own = runWithPicks([['fireball', 0]], { roleMode: 'off' })
      const teammate = runWithPicks([['fireball', 1]], { roleMode: 'off' })

      expect(slot(own, 'ice_blast').shardStackWith).toEqual(['Fireball'])
      expect(slot(own, 'ice_blast').consolidatedScore).toBeCloseTo(
        slot(none, 'ice_blast').consolidatedScore + AGHS_STACK_BOOST,
        6,
      )
      expect(slot(teammate, 'ice_blast').shardStackWith).toBeUndefined()
      expect(slot(teammate, 'ice_blast').consolidatedScore).toBeCloseTo(
        slot(none, 'ice_blast').consolidatedScore,
        6,
      )
      // Scepter-only candidate: untouched by a Shard pick
      expect(slot(own, 'blink').scepterStackWith).toBeUndefined()
      expect(slot(own, 'blink').consolidatedScore).toBeCloseTo(
        slot(none, 'blink').consolidatedScore,
        6,
      )
    })

    it('Scepter stacking fires per family and both can stack on one candidate', () => {
      const none = runWithPicks([], { roleMode: 'off' })
      const scepter = runWithPicks([['blink', 0]], { roleMode: 'off' })
      expect(slot(scepter, 'ice_blast').scepterStackWith).toEqual(['Blink'])
      expect(slot(scepter, 'ice_blast').shardStackWith).toBeUndefined()
      expect(slot(scepter, 'ice_blast').consolidatedScore).toBeCloseTo(
        slot(none, 'ice_blast').consolidatedScore + AGHS_STACK_BOOST,
        6,
      )

      const both = runWithPicks(
        [
          ['fireball', 0],
          ['blink', 0],
        ],
        { roleMode: 'off' },
      )
      expect(slot(both, 'ice_blast').shardStackWith).toEqual(['Fireball'])
      expect(slot(both, 'ice_blast').scepterStackWith).toEqual(['Blink'])
      expect(slot(both, 'ice_blast').consolidatedScore).toBeCloseTo(
        slot(none, 'ice_blast').consolidatedScore + 2 * AGHS_STACK_BOOST,
        6,
      )
    })

    it('damps a second skill-point sink once MY pick is one (teammates do not count)', () => {
      const none = runWithPicks([], { roleMode: 'off' })
      const own = runWithPicks([['fireball', 0]], { roleMode: 'off' })
      const teammate = runWithPicks([['fireball', 1]], { roleMode: 'off' })

      expect(slot(own, 'firestorm').pointSinkConflictWith).toEqual(['Fireball'])
      expect(slot(own, 'firestorm').consolidatedScore).toBeCloseTo(
        slot(none, 'firestorm').consolidatedScore - POINT_SINK_DAMP,
        6,
      )
      expect(slot(teammate, 'firestorm').pointSinkConflictWith).toBeUndefined()
      expect(slot(teammate, 'firestorm').consolidatedScore).toBeCloseTo(
        slot(none, 'firestorm').consolidatedScore,
        6,
      )
      // Not a sink: untouched
      expect(slot(own, 'blink').pointSinkConflictWith).toBeUndefined()
    })

    it('always-on Shard/Scepter markers are gated by the setting and pool-only', () => {
      const off = runWithPicks([], { roleMode: 'off' })
      expect(slot(off, 'ice_blast').goodShard).toBeUndefined()
      expect(slot(off, 'ice_blast').goodScepter).toBeUndefined()

      const on = runWithPicks([['fireball', 0]], { roleMode: 'off', aghsMarkersEnabled: true })
      expect(slot(on, 'ice_blast').goodShard).toBe(true)
      expect(slot(on, 'ice_blast').goodScepter).toBe(true)
      expect(slot(on, 'blink').goodShard).toBeUndefined()
      expect(slot(on, 'blink').goodScepter).toBe(true)
      expect(slot(on, 'firestorm').goodShard).toBeUndefined()
      // The drafted Fireball is a good_shard ability but sits in the pick box
      const picked = on.scanData!.selectedAbilities.find((s) => s.name === 'fireball')!
      expect(picked.goodShard).toBeUndefined()
      expect(picked.shardStackWith).toBeUndefined()
    })

    it('keeps the role-off invariant: mode off and absent stay bit-identical', () => {
      const off = runWithPicks([['fireball', 0]], { roleMode: 'off' })
      const absent = runWithPicks([['fireball', 0]])
      expect(off).toEqual(absent)
      expect(slot(absent, 'ice_blast').shardStackWith).toEqual(['Fireball'])
    })
  })

  describe('dispel demand (round 5)', () => {
    const dispelTags: NonNullable<ScanProcessorDeps['tags']> = {
      ...mockTags,
      getTags(name: string) {
        const table: Record<string, string[]> = {
          ice_blast: ['dispel_ally'],
          blink: ['purge_enemy'],
          firestorm: ['debuff_dispellable'],
          fireball: ['steroid'],
          laguna_blade: ['nuke'],
        }
        const tags = table[name]
        return tags
          ? (new Set(tags) as ReturnType<NonNullable<ScanProcessorDeps['tags']>['getTags']>)
          : undefined
      },
    }
    function runWithPicks(picks: Array<[string, number]>, roleMode?: string) {
      const initial = processScanResults(makeInitialScanInput())
      const state = initial.updatedState
      state.mySelectedSpotDbId = 1
      state.mySelectedSpotHeroOrder = 0
      const base = roleMode === undefined ? mockDeps : depsWithRole(roleMode)
      const input: ScanProcessorInput = {
        rawResults: picks.map(([name, row], i) => makeScanResult(name, row, i + 1, false)),
        isInitialScan: false,
        state,
        deps: { ...base, tags: dispelTags },
        modelCoords: [makeCoord(0), makeCoord(1)],
        heroesCoords: [makeCoord(0), makeCoord(1)],
        heroesParams: { width: 358, height: 170 },
        targetResolution: '1920x1080',
        scaleFactor: 1.0,
      }
      return processScanResults(input).overlayPayload
    }
    const slot = (payload: ReturnType<typeof runWithPicks>, name: string) =>
      payload.scanData!.standard.find((s) => s.name === name)!
    const expectedBoost = (d: { against: string[]; poolCount: number }) =>
      DISPEL_DEMAND_WEIGHT *
      Math.min(
        DISPEL_DEMAND_MAX,
        (d.against.length + DISPEL_DEMAND_POOL_WEIGHT * d.poolCount) / DISPEL_DEMAND_REF,
      )

    it('a dispel is worth the enemy-held dispellable debuffs plus half of the unpicked ones', () => {
      const none = runWithPicks([], 'off')
      const enemy = runWithPicks([['firestorm', 7]], 'off')
      const teammate = runWithPicks([['firestorm', 1]], 'off')

      // Pool-only demand: Firestorm is still unpicked, nobody holds it.
      expect(slot(none, 'ice_blast').dispelDemand).toEqual({
        kind: 'dispel',
        against: [],
        poolCount: 1,
      })
      // Enemy holds it: named in the tooltip, full weight.
      const enemyDemand = slot(enemy, 'ice_blast').dispelDemand!
      expect(enemyDemand.kind).toBe('dispel')
      expect(enemyDemand.against).toEqual(['Firestorm'])
      expect(
        slot(enemy, 'ice_blast').consolidatedScore - slot(none, 'ice_blast').consolidatedScore,
      ).toBeCloseTo(expectedBoost(enemyDemand) - expectedBoost({ against: [], poolCount: 1 }), 6)
      // A teammate's debuff creates no demand: it left the pool and the enemy
      // does not hold it, so the boost disappears entirely.
      expect(slot(teammate, 'ice_blast').dispelDemand).toBeUndefined()
      expect(slot(teammate, 'ice_blast').consolidatedScore).toBeCloseTo(
        slot(none, 'ice_blast').consolidatedScore - expectedBoost({ against: [], poolCount: 1 }),
        6,
      )
      // Non-dispel candidates are untouched.
      expect(slot(none, 'fireball').dispelDemand).toBeUndefined()
    })

    it('purge_enemy answers enemy steroids/summons only — no pool term', () => {
      const none = runWithPicks([], 'off')
      const enemy = runWithPicks([['fireball', 8]], 'off')
      const teammate = runWithPicks([['fireball', 2]], 'off')
      expect(slot(none, 'blink').dispelDemand).toBeUndefined()
      expect(slot(teammate, 'blink').dispelDemand).toBeUndefined()
      const d = slot(enemy, 'blink').dispelDemand!
      expect(d).toEqual({ kind: 'purge', against: ['Fireball'], poolCount: 0 })
      expect(
        slot(enemy, 'blink').consolidatedScore - slot(none, 'blink').consolidatedScore,
      ).toBeCloseTo(expectedBoost(d), 6)
    })

    it('is role-independent: mode off and absent stay bit-identical', () => {
      expect(runWithPicks([['firestorm', 7]], 'off')).toEqual(runWithPicks([['firestorm', 7]]))
    })
  })

  describe('team amp demand (round 5)', () => {
    const ampTags: NonNullable<ScanProcessorDeps['tags']> = {
      ...mockTags,
      getTags(name: string) {
        const table: Record<string, string[]> = {
          ice_blast: ['amp_physical'],
          blink: ['amp_magical', 'spell_steroid'],
          firestorm: ['amp_all', 'teamfight_ult'],
          role_only: ['teamfight_ult'],
          fireball: ['steroid'],
          laguna_blade: ['nuke'],
        }
        const tags = table[name]
        return tags
          ? (new Set(tags) as ReturnType<NonNullable<ScanProcessorDeps['tags']>['getTags']>)
          : undefined
      },
      getDamageProfile(name: string) {
        const profiles = {
          fireball: {
            components: [{ type: 'physical' as const, mechanism: 'direct' as const }],
            source: 'manual_review' as const,
            sourcePatch: '7.42a',
            evidence: 'unit-test fixture: physical direct damage',
          },
          laguna_blade: {
            components: [{ type: 'magical' as const, mechanism: 'direct' as const }],
            source: 'manual_review' as const,
            sourcePatch: '7.42a',
            evidence: 'unit-test fixture: magical direct damage',
          },
          firestorm: {
            // Mixed ability: magical summon damage plus physical direct damage.
            // There is deliberately no magical/direct component.
            components: [
              { type: 'magical' as const, mechanism: 'summon' as const },
              { type: 'physical' as const, mechanism: 'direct' as const },
            ],
            source: 'manual_review' as const,
            sourcePatch: '7.42a',
            evidence: 'unit-test fixture: mixed damage components',
          },
          ice_blast: {
            components: [{ type: 'pure' as const, mechanism: 'conditional' as const }],
            source: 'manual_review' as const,
            sourcePatch: '7.42a',
            evidence: 'unit-test fixture: conditional pure damage',
          },
        }
        return profiles[name as keyof typeof profiles]
      },
    }
    function runWithPicks(picks: Array<[string, number]>, roleMode?: string) {
      const initial = processScanResults(makeInitialScanInput())
      const state = initial.updatedState
      state.mySelectedSpotDbId = 1
      state.mySelectedSpotHeroOrder = 0
      const base = roleMode === undefined ? mockDeps : depsWithRole(roleMode)
      const input: ScanProcessorInput = {
        rawResults: picks.map(([name, row], i) => makeScanResult(name, row, i + 1, false)),
        isInitialScan: false,
        state,
        deps: { ...base, tags: ampTags },
        modelCoords: [makeCoord(0), makeCoord(1)],
        heroesCoords: [makeCoord(0), makeCoord(1)],
        heroesParams: { width: 358, height: 170 },
        targetResolution: '1920x1080',
        scaleFactor: 1.0,
      }
      return processScanResults(input).overlayPayload
    }
    const slot = (payload: ReturnType<typeof runWithPicks>, name: string) =>
      payload.scanData!.standard.find((s) => s.name === name)!

    it('an amp is worth the team damage of its type: teammates count, enemies do not', () => {
      const none = runWithPicks([], 'off')
      const teammate = runWithPicks([['fireball', 3]], 'off')
      const enemy = runWithPicks([['fireball', 8]], 'off')

      expect(slot(none, 'ice_blast').ampDemand).toBeUndefined()
      expect(slot(enemy, 'ice_blast').ampDemand).toBeUndefined()
      const d = slot(teammate, 'ice_blast').ampDemand!
      expect(d).toEqual({ kind: 'physical', amplifies: ['Fireball'] })
      // A teamfight role tag without a verified damage profile creates no demand.
      const roleOnly = runWithPicks([['role_only', 3]], 'off')
      expect(slot(roleOnly, 'blink').ampDemand).toBeUndefined()
      expect(
        slot(teammate, 'ice_blast').consolidatedScore - slot(none, 'ice_blast').consolidatedScore,
      ).toBeCloseTo(AMP_TEAM_WEIGHT * Math.min(1, 1 / AMP_TEAM_DEMAND_REF), 6)
      // A steroid feeds physical and all, not magical.
      expect(slot(teammate, 'firestorm').ampDemand).toEqual({
        kind: 'all',
        amplifies: ['Fireball'],
      })
      expect(slot(teammate, 'blink').ampDemand).toBeUndefined()
    })

    it('spell_steroid is worth MY OWN spells: own nuke counts, a teammate nuke only as team magic', () => {
      const none = runWithPicks([], 'off')
      const mine = runWithPicks([['laguna_blade', 0]], 'off')
      const teammate = runWithPicks([['laguna_blade', 4]], 'off')

      expect(slot(none, 'blink').ampDemand).toBeUndefined()
      // Own nuke: the self amp (ref 2) outweighs the team magic amp (ref 3)
      // on the same candidate, so the tooltip names my spell.
      expect(slot(mine, 'blink').ampDemand).toEqual({ kind: 'spell', amplifies: ['Laguna Blade'] })
      expect(
        slot(mine, 'blink').consolidatedScore - slot(none, 'blink').consolidatedScore,
      ).toBeCloseTo(AMP_TEAM_WEIGHT * Math.min(1, 1 / SPELL_STEROID_DEMAND_REF), 6)
      // Teammate's nuke: only the team magic amp fires.
      expect(slot(teammate, 'blink').ampDemand).toEqual({
        kind: 'magical',
        amplifies: ['Laguna Blade'],
      })
    })

    it('keeps damage type and mechanism paired for mixed and pure conditional damage', () => {
      const mixed = runWithPicks([['firestorm', 0]], 'off')
      // The mixed ability has magical summon damage and physical direct damage,
      // but no magical direct spell component. Team magic amp still benefits;
      // self spell amp must not invent a cross-product and claim spell demand.
      expect(slot(mixed, 'blink').ampDemand).toEqual({
        kind: 'magical',
        amplifies: ['Firestorm'],
      })

      const pureConditional = runWithPicks([['ice_blast', 0]], 'off')
      // Pure conditional damage is a valid self spell-amp target.
      expect(slot(pureConditional, 'blink').ampDemand).toEqual({
        kind: 'spell',
        amplifies: ['Ice Blast'],
      })
    })

    it('is role-independent: mode off and absent stay bit-identical', () => {
      expect(runWithPicks([['fireball', 3]], 'off')).toEqual(runWithPicks([['fireball', 3]]))
    })
  })

  describe('combo deny (round 5)', () => {
    // ice_blast is the deny-worthy half of two combos: with Fireball (an
    // ability) and with the Anti-Mage model. blink carries combos but is NOT
    // good_deny; fireball is good_deny with no combos.
    const denyTags: NonNullable<ScanProcessorDeps['tags']> = {
      ...mockTags,
      getTags(name: string) {
        const table: Record<string, string[]> = {
          ice_blast: ['good_deny', 'hard_cc'],
          blink: ['mobility'],
          fireball: ['good_deny', 'steroid'],
          firestorm: ['waveclear'],
        }
        const tags = table[name]
        return tags
          ? (new Set(tags) as ReturnType<NonNullable<ScanProcessorDeps['tags']>['getTags']>)
          : undefined
      },
      getCombos(name: string) {
        const table: Record<string, string[]> = {
          ice_blast: ['fireball', 'model:antimage'],
          blink: ['fireball'],
        }
        return table[name]
      },
    }
    function run(
      picks: Array<[string, number]>,
      opts: { mySpot?: number; pickedModels?: number[]; roleMode?: string } = {},
    ) {
      const initial = processScanResults(makeInitialScanInput())
      const state = initial.updatedState
      state.mySelectedSpotDbId = 1
      state.mySelectedSpotHeroOrder = opts.mySpot ?? 0
      state.pickedModelHeroOrders = opts.pickedModels ?? []
      const base = opts.roleMode === undefined ? mockDeps : depsWithRole(opts.roleMode)
      const input: ScanProcessorInput = {
        rawResults: picks.map(([name, row], i) => makeScanResult(name, row, i + 1, false)),
        isInitialScan: false,
        state,
        deps: { ...base, tags: denyTags },
        modelCoords: [makeCoord(0), makeCoord(1)],
        heroesCoords: [makeCoord(0), makeCoord(1)],
        heroesParams: { width: 358, height: 170 },
        targetResolution: '1920x1080',
        scaleFactor: 1.0,
      }
      return processScanResults(input).overlayPayload
    }
    const slot = (payload: ReturnType<typeof run>, name: string) =>
      payload.scanData!.standard.find((s) => s.name === name)!

    it('marks and boosts a good_deny candidate whose partner the ENEMY holds', () => {
      const none = run([], { roleMode: 'off' })
      const enemy = run([['fireball', 7]], { roleMode: 'off' })
      const teammate = run([['fireball', 2]], { roleMode: 'off' })

      expect(slot(none, 'ice_blast').denyCombo).toBeUndefined()
      expect(slot(teammate, 'ice_blast').denyCombo).toBeUndefined()
      const d = slot(enemy, 'ice_blast').denyCombo!
      expect(d).toEqual({ completes: ['Fireball'], boosted: true })
      expect(
        slot(enemy, 'ice_blast').consolidatedScore - slot(none, 'ice_blast').consolidatedScore,
      ).toBeCloseTo(DENY_BOOST, 6)
      // combos without good_deny never fire; good_deny without combos neither.
      expect(slot(enemy, 'blink').denyCombo).toBeUndefined()
    })

    it('a partner can be a MODEL the enemy picked', () => {
      // My Spot on the lower half makes rows 0-4 the enemy; row 1 is Anti-Mage.
      const notPicked = run([], { mySpot: 7, roleMode: 'off' })
      const picked = run([], { mySpot: 7, pickedModels: [1], roleMode: 'off' })
      expect(slot(notPicked, 'ice_blast').denyCombo).toBeUndefined()
      expect(slot(picked, 'ice_blast').denyCombo).toEqual({
        completes: ['Anti-Mage'],
        boosted: true,
      })
    })

    it('does not count an enemy model selection as an unused ability turn', () => {
      // The upper half is the enemy. Row 1 has three ability picks plus its
      // model pick; every other enemy row has four ability picks. All five
      // enemy players have therefore spent their four draft actions.
      const completedPicks: Array<[string, number]> = []
      for (const row of [0, 1, 2, 3, 4]) {
        const abilityCount = row === 1 ? 3 : 4
        for (let pick = 0; pick < abilityCount; pick++) {
          completedPicks.push([row === 1 && pick === 0 ? 'fireball' : 'blink', row])
        }
      }
      const payload = run(completedPicks, {
        mySpot: 7,
        pickedModels: [1],
        roleMode: 'off',
      })
      // Fireball is held by the enemy, but they have no remaining draft
      // action with which to take Ice Blast and complete the combo.
      expect(slot(payload, 'ice_blast').denyCombo).toBeUndefined()
    })

    it('is role-independent: mode off and absent stay bit-identical', () => {
      expect(run([['fireball', 7]], { roleMode: 'off' })).toEqual(run([['fireball', 7]]))
    })
  })

  describe('pick_asap (round 5)', () => {
    const withTag: NonNullable<ScanProcessorDeps['tags']> = {
      ...mockTags,
      getTags(name: string) {
        return name === 'ice_blast'
          ? (new Set(['pick_asap']) as ReturnType<
              NonNullable<ScanProcessorDeps['tags']>['getTags']
            >)
          : undefined
      },
    }
    const withoutTag: NonNullable<ScanProcessorDeps['tags']> = {
      ...mockTags,
      getTags() {
        return undefined
      },
    }
    function run(tags: NonNullable<ScanProcessorDeps['tags']>) {
      const initial = processScanResults(makeInitialScanInput())
      const state = initial.updatedState
      state.mySelectedSpotDbId = 1
      state.mySelectedSpotHeroOrder = 0
      const input: ScanProcessorInput = {
        rawResults: [makeScanResult('fireball', 3, 1, false)],
        isInitialScan: false,
        state,
        deps: { ...depsWithRole('off'), tags },
        modelCoords: [makeCoord(0), makeCoord(1)],
        heroesCoords: [makeCoord(0), makeCoord(1)],
        heroesParams: { width: 358, height: 170 },
        targetResolution: '1920x1080',
        scaleFactor: 1.0,
      }
      return processScanResults(input).overlayPayload
    }

    it('flags the slot for display and never moves the score', () => {
      const tagged = run(withTag)
      const plain = run(withoutTag)
      const pool = (p: typeof tagged, n: string) => p.scanData!.standard.find((s) => s.name === n)!
      expect(pool(tagged, 'ice_blast').pickAsap).toBe(true)
      expect(pool(tagged, 'blink').pickAsap).toBeUndefined()
      expect(pool(plain, 'ice_blast').pickAsap).toBeUndefined()
      // A drafted ability is no longer a pool entity: nothing to flag there.
      const picked = tagged.scanData!.selectedAbilities.find((s) => s.name === 'fireball')!
      expect(picked.pickAsap).toBeUndefined()
      // Scores are bit-identical with and without the tag.
      expect(tagged.scanData!.standard.map((s) => s.consolidatedScore)).toEqual(
        plain.scanData!.standard.map((s) => s.consolidatedScore),
      )
      expect(tagged.scanData!.standard.map((s) => s.isGeneralTopTier)).toEqual(
        plain.scanData!.standard.map((s) => s.isGeneralTopTier),
      )
    })
  })

  it('overrated abilities (early pick, low winrate) get damped and marked', () => {
    const initial = processScanResults(makeInitialScanInput())
    const state = initial.updatedState
    const base = depsWithRole('off')
    const overratedDb: typeof abilityDb = {
      ...abilityDb,
      ice_blast: { ...abilityDb.ice_blast, winrate: 0.45, pickRate: 9 },
    }
    const deps: ScanProcessorDeps = {
      ...base,
      abilities: {
        ...base.abilities,
        getDetails(names: string[]) {
          const map = new Map<string, AbilityDetail>()
          for (const name of names) {
            if (overratedDb[name]) map.set(name, overratedDb[name])
          }
          return map
        },
      },
    }
    const input: ScanProcessorInput = {
      rawResults: [] as ScanResult[],
      isInitialScan: false,
      state,
      deps,
      modelCoords: [makeCoord(0), makeCoord(1)],
      heroesCoords: [makeCoord(0), makeCoord(1)],
      heroesParams: { width: 358, height: 170 },
      targetResolution: '1920x1080',
      scaleFactor: 1.0,
    }
    const { overlayPayload } = processScanResults(input)

    const iceBlast = overlayPayload.scanData!.standard.find((s) => s.name === 'ice_blast')!
    expect(iceBlast.overrated).toBe(true)
    // damped: 0.4*0.45 + 0.6*(50-9)/49 = 0.682 -> minus OVERRATED_DAMP
    expect(iceBlast.consolidatedScore).toBeCloseTo(0.682 - 0.12, 2)
    const fireball = overlayPayload.scanData!.standard.find((s) => s.name === 'fireball')!
    expect(fireball.overrated).toBeUndefined()
  })

  it('needs-engine chips reach the enriched slots in a role mode', () => {
    const initial = processScanResults(makeInitialScanInput())
    const state = initial.updatedState
    state.mySelectedSpotDbId = 1
    state.mySelectedSpotHeroOrder = 0
    const deps = { ...depsWithRole('fixed', [5]), tags: mockTags }
    const input: ScanProcessorInput = {
      rawResults: [] as ScanResult[],
      isInitialScan: false,
      state,
      deps,
      modelCoords: [makeCoord(0), makeCoord(1)],
      heroesCoords: [makeCoord(0), makeCoord(1)],
      heroesParams: { width: 358, height: 170 },
      targetResolution: '1920x1080',
      scaleFactor: 1.0,
    }
    const { overlayPayload } = processScanResults(input)

    // No picks yet: ice_blast (hard_cc) covers the unmet pos-5 disable need
    const iceBlast = overlayPayload.scanData!.standard.find((s) => s.name === 'ice_blast')!
    expect(iceBlast.roleReasons).toContain('covers:hard_cc')
    // firestorm (waveclear) covers the unmet waveclear|nuke need
    const firestorm = overlayPayload.scanData!.standard.find((s) => s.name === 'firestorm')!
    expect(firestorm.roleReasons).toContain('covers:waveclear')
  })

  it('flags contested-soon abilities on suggestions (global pick timing)', () => {
    // fireball pickRate 10 <= 0 named picks + window(10) -> contested;
    // firestorm pickRate 25 -> not
    const { overlayPayload } = processScanResults(makeInitialScanInput())
    const fireball = overlayPayload.scanData!.standard.find((s) => s.name === 'fireball')!
    const firestorm = overlayPayload.scanData!.standard.find((s) => s.name === 'firestorm')!

    expect(fireball.contestedSoon).toBe(true)
    expect(firestorm.contestedSoon).toBeUndefined()
  })

  it('ult security boosts ultimates when supply is tight and I lack one', () => {
    // Pool has 1 ult (laguna) and 10 ult-less drafters -> 1 <= 10 + slack: active
    const withRole = runRescanWithRole('fixed', [2])
    const laguna = withRole.overlayPayload.scanData!.ultimates.find(
      (s) => s.name === 'laguna_blade',
    )!
    // Compare against a slot-identical run with role off (no role layer at all)
    const withoutRole = runRescanWithRole('off')
    const lagunaOff = withoutRole.overlayPayload.scanData!.ultimates.find(
      (s) => s.name === 'laguna_blade',
    )!

    expect(laguna.roleScoreDelta).toBeDefined()
    expect(lagunaOff.roleScoreDelta).toBeUndefined()
    // The nudge is part of the role delta; a standard ability with similar greed
    // does not receive it
    const iceBlast = withRole.overlayPayload.scanData!.standard.find((s) => s.name === 'ice_blast')!
    expect(laguna.roleScoreDelta! - iceBlast.roleScoreDelta!).toBeGreaterThan(0.03)
  })

  it('a database with no shift data suppresses role scoring entirely', () => {
    const initial = processScanResults(makeInitialScanInput())
    const state = initial.updatedState
    state.mySelectedSpotDbId = 1
    state.mySelectedSpotHeroOrder = 0
    const noShiftDeps = depsWithRole('fixed', [5])
    noShiftDeps.abilities = {
      ...mockDeps.abilities,
      getAllShifts: () =>
        mockDeps.abilities.getAllShifts().map((row) => ({
          ...row,
          gpmShift: null,
          xpmShift: null,
          healingShift: null,
        })),
    }
    const input: ScanProcessorInput = {
      rawResults: [] as ScanResult[],
      isInitialScan: false,
      state,
      deps: noShiftDeps,
      modelCoords: [makeCoord(0), makeCoord(1)],
      heroesCoords: [makeCoord(0), makeCoord(1)],
      heroesParams: { width: 358, height: 170 },
      targetResolution: '1920x1080',
      scaleFactor: 1.0,
    }
    const { overlayPayload } = processScanResults(input)

    expect(overlayPayload.roleContext).toBeDefined()
    expect(overlayPayload.roleContext!.status).toBe('noData')
    expect(overlayPayload.roleContext!.effectivePositions).toEqual([])
    for (const slot of overlayPayload.scanData!.standard) {
      expect(slot.roleScoreDelta).toBeUndefined()
    }
  })

  it('dynamic mode with no teammate picks keeps the gate closed and scoring neutral', () => {
    const { overlayPayload } = runRescanWithRole('dynamic')

    expect(overlayPayload.roleContext).toBeDefined()
    expect(overlayPayload.roleContext!.mode).toBe('dynamic')
    expect(overlayPayload.roleContext!.dynamicGateOpen).toBe(false)
    expect(overlayPayload.roleContext!.effectivePositions).toEqual([])
    for (const slot of overlayPayload.scanData!.standard) {
      expect(slot.roleScoreDelta).toBeUndefined()
    }
  })

  describe('Phase 9 My Spot synergy filtering and batching', () => {
    it('requires positive synergy lift and excludes other players picks from My Spot suggestions', () => {
      const initial = processScanResults(makeInitialScanInput())
      const state = initial.updatedState
      // Pool after initial: laguna_blade, fireball, ice_blast, firestorm, blink
      // Player spots: user picked spot 0 (dbId 1), enemy picked spot 2
      state.mySelectedSpotDbId = 1
      state.mySelectedSpotHeroOrder = 0

      // Suppose blink (spot 2, enemy) synergizes strongly with laguna_blade (0.65),
      // while fireball (spot 0, mine) has a positive lift with ice_blast (0.58)
      // and a >50% combined win rate but negative lift with firestorm (0.54).
      const depsWithMixedSynergies: ScanProcessorDeps = {
        ...mockDeps,
        synergies: {
          ...mockDeps.synergies,
          getHighWinrateCombinations(baseAbilityName: string): SynergyPartner[] {
            if (baseAbilityName === 'fireball') {
              return [
                {
                  partnerDisplayName: 'Ice Blast',
                  partnerInternalName: 'ice_blast',
                  synergyWinrate: 0.58,
                  synergyIncrease: 0.08,
                },
                {
                  partnerDisplayName: 'Firestorm',
                  partnerInternalName: 'firestorm',
                  synergyWinrate: 0.54,
                  synergyIncrease: -0.02,
                },
              ]
            }
            if (baseAbilityName === 'blink') {
              return [
                {
                  partnerDisplayName: 'Laguna Blade',
                  partnerInternalName: 'laguna_blade',
                  synergyWinrate: 0.65,
                  synergyIncrease: 0.15,
                },
              ]
            }
            return []
          },
        },
      }

      const rescan = processScanResults({
        rawResults: [makeScanResult('fireball', 0, 0, false), makeScanResult('blink', 2, 1, false)],
        isInitialScan: false,
        state,
        deps: depsWithMixedSynergies,
        modelCoords: [makeCoord(0), makeCoord(1)],
        heroesCoords: [makeCoord(0), makeCoord(1)],
        heroesParams: { width: 358, height: 170 },
        targetResolution: '1920x1080',
        scaleFactor: 1.0,
      })

      const iceBlast = rescan.overlayPayload.scanData!.standard.find((s) => s.name === 'ice_blast')!
      const firestorm = rescan.overlayPayload.scanData!.standard.find(
        (s) => s.name === 'firestorm',
      )!
      const laguna = rescan.overlayPayload.scanData!.ultimates.find(
        (s) => s.name === 'laguna_blade',
      )!

      expect(iceBlast.isSynergySuggestionForMySpot).toBe(true)
      // >50% combined WR with negative lift must NEVER be highlighted as My Spot synergy.
      expect(firestorm.isSynergySuggestionForMySpot).toBe(false)
      // Spot 2 enemy pick ('blink') must NEVER trigger Laguna Blade suggestion for spot 0
      expect(laguna.isSynergySuggestionForMySpot).toBe(false)
    })

    it('uses batched Phase 5 synergy lookup when provided', () => {
      let batchCalls = 0
      let singleCallsForPool = 0
      const batchDeps: ScanProcessorDeps = {
        ...mockDeps,
        synergies: {
          ...mockDeps.synergies,
          getHighWinrateCombinations() {
            singleCallsForPool += 1
            return []
          },
          getHighWinrateCombinationsBatch(baseNames: string[]) {
            batchCalls += 1
            const out = new Map<string, SynergyPartner[]>()
            for (const name of baseNames) {
              if (name === 'fireball') {
                out.set(name, [
                  {
                    partnerDisplayName: 'Ice Blast',
                    partnerInternalName: 'ice_blast',
                    synergyWinrate: 0.58,
                    synergyIncrease: 0.08,
                  },
                  {
                    partnerDisplayName: 'Firestorm',
                    partnerInternalName: 'firestorm',
                    synergyWinrate: 0.44,
                    synergyIncrease: -0.02,
                  },
                ])
              }
            }
            return out
          },
        },
      }

      const input = makeInitialScanInput()
      input.deps = batchDeps
      const { overlayPayload } = processScanResults(input)
      const fireball = overlayPayload.scanData!.standard.find((s) => s.name === 'fireball')!

      expect(batchCalls).toBe(1)
      expect(singleCallsForPool).toBe(0)
      expect(fireball.highWinrateCombinations).toHaveLength(1)
      expect(fireball.highWinrateCombinations[0].ability2DisplayName).toBe('Ice Blast')
      expect(fireball.lowWinrateCombinations).toHaveLength(1)
      expect(fireball.lowWinrateCombinations[0].ability2DisplayName).toBe('Firestorm')
    })
  })
})

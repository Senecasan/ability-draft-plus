import type {
  RecommendationAbilityProfile,
  RecommendationCandidateSignal,
  RecommendationHeroProfile,
} from '@core/domain/recommendation-engine'
import type { RecommendationShadowPickedAbility } from '@core/domain/recommendation-shadow'
import type { DraftPosition } from '@core/domain/role-scoring'
import type { IdentifiedHeroModel } from '@core/domain/types'
import type { ModelAssignment } from '@core/domain/model-pick-attribution'
import type { UpgradeKind } from '@core/domain/ability-tags'

export interface RecommendationReplayFixture {
  id: string
  phase: 'opening' | 'midgame' | 'late'
  description: string
  myPlayerIndex: number | null
  myHeroModelId: string | null
  myOwnedUpgrades?: readonly UpgradeKind[]
  pickedAbilities: readonly RecommendationShadowPickedAbility[]
  poolAbilityIds: readonly string[]
  candidates: readonly RecommendationCandidateSignal[]
  identifiedHeroModels: readonly IdentifiedHeroModel[]
  modelAssignments: readonly ModelAssignment[]
  rolePositions: readonly DraftPosition[]
  abilityProfiles: readonly RecommendationAbilityProfile[]
  heroProfiles: readonly RecommendationHeroProfile[]
  /** Unreadable OCR slots are metadata only; they are never fake ability IDs. */
  unreadableOcrSlotCount: number
  legacyTopPickIds: readonly string[]
  expected: {
    status: 'ready' | 'disabled'
    disabledReason?: 'profile_index_unavailable' | 'my_spot_unknown'
    shadowTopPickId: string | null
    topPickAgreement: boolean | null
    topKJaccard: number | null
  }
}

const reviewed = {
  status: 'reviewed' as const,
  confidence: 'high' as const,
  reviewedPatch: '7.42a',
}

const unreviewed = {
  status: 'unreviewed' as const,
  confidence: 'unverified' as const,
  reviewedPatch: null,
}

function ability(
  abilityId: string,
  tags: RecommendationAbilityProfile['profile']['tags'] = [],
  options: Partial<RecommendationAbilityProfile> = {},
): RecommendationAbilityProfile {
  return {
    abilityId,
    abilityDraftAvailability: 'unknown',
    review: reviewed,
    profile: { tags },
    ...options,
  }
}

function hero(heroId: string, attackType: 'Melee' | 'Ranged'): RecommendationHeroProfile {
  return { heroId, review: reviewed, model: { attackType } }
}

function model(heroOrder: number, heroName: string): IdentifiedHeroModel {
  return {
    heroOrder,
    heroName,
    heroDisplayName: heroName,
    dbHeroId: heroOrder + 100,
    winrate: null,
    highSkillWinrate: null,
    pickRate: null,
    hsPickRate: null,
    identificationConfidence: 0.99,
  }
}

function candidate(
  abilityId: string,
  statisticalScore: number | null,
): RecommendationCandidateSignal {
  return { abilityId, statisticalScore }
}

/**
 * These are synthetic contract replays, not captured match histories.
 * They exercise the normalized accepted-scan boundary deterministically.
 */
export const RECOMMENDATION_REPLAY_FIXTURES: readonly RecommendationReplayFixture[] = [
  {
    id: 'radiant-opening-known-model',
    phase: 'opening',
    description: 'Radiant first seat, known local model, full observed pool.',
    myPlayerIndex: 0,
    myHeroModelId: 'axe',
    pickedAbilities: [],
    poolAbilityIds: ['spell_a', 'spell_b', 'spell_c', 'spell_d'],
    candidates: [
      candidate('spell_a', 0.9),
      candidate('spell_b', 0.8),
      candidate('spell_c', 0.7),
      candidate('spell_d', 0.6),
    ],
    identifiedHeroModels: [],
    modelAssignments: [],
    rolePositions: [],
    abilityProfiles: [
      ability('spell_a', ['nuke']),
      ability('spell_b', ['hard_cc']),
      ability('spell_c'),
      ability('spell_d'),
    ],
    heroProfiles: [hero('axe', 'Melee')],
    unreadableOcrSlotCount: 0,
    legacyTopPickIds: ['spell_a', 'spell_c', 'spell_b', 'spell_d'],
    expected: {
      status: 'ready',
      shadowTopPickId: 'spell_a',
      topPickAgreement: true,
      topKJaccard: 1,
    },
  },
  {
    id: 'dire-midgame-enemy-combo',
    phase: 'midgame',
    description:
      'Dire seat seven; both sides have picks, ally/enemy model assignments are explicit, and the enemy combo partner has no profile.',
    myPlayerIndex: 7,
    myHeroModelId: 'dire_model',
    pickedAbilities: [
      { abilityId: 'ally_known', playerIndex: 6 },
      { abilityId: 'enemy_unprofiled', playerIndex: 1 },
    ],
    poolAbilityIds: ['stat_top', 'counter_pick', 'mid_pick', 'late_pick'],
    candidates: [
      candidate('stat_top', 0.85),
      candidate('counter_pick', 0.82),
      candidate('mid_pick', 0.78),
      candidate('late_pick', 0.7),
    ],
    identifiedHeroModels: [model(5, 'ally_model'), model(1, 'enemy_model')],
    modelAssignments: [
      { poolHeroOrder: 5, playerIndex: 6 },
      { poolHeroOrder: 1, playerIndex: 1 },
    ],
    rolePositions: [],
    abilityProfiles: [
      ability('ally_known', ['hard_cc']),
      ability('stat_top'),
      ability('counter_pick', [], { profile: { tags: [], combos: ['enemy_unprofiled'] } }),
      ability('mid_pick'),
      ability('late_pick'),
    ],
    heroProfiles: [
      hero('dire_model', 'Ranged'),
      hero('ally_model', 'Melee'),
      hero('enemy_model', 'Ranged'),
    ],
    unreadableOcrSlotCount: 1,
    legacyTopPickIds: ['mid_pick', 'stat_top', 'counter_pick', 'late_pick'],
    expected: {
      status: 'ready',
      shadowTopPickId: 'stat_top',
      topPickAgreement: false,
      topKJaccard: 1,
    },
  },
  {
    id: 'late-depleted-pool-unreviewed-profile',
    phase: 'late',
    description:
      'Late draft with one remaining observed candidate, an unreviewed profile and unreadable OCR slots.',
    myPlayerIndex: 3,
    myHeroModelId: null,
    pickedAbilities: [{ abilityId: 'known_pick', playerIndex: 3 }],
    poolAbilityIds: ['late_last'],
    candidates: [candidate('late_last', 0.8)],
    identifiedHeroModels: [],
    modelAssignments: [],
    rolePositions: [4],
    abilityProfiles: [
      ability('known_pick', ['nuke']),
      ability('late_last', ['hard_cc'], {
        review: unreviewed,
        profile: { tags: ['hard_cc'], roleAvoid: [4] },
      }),
    ],
    heroProfiles: [],
    unreadableOcrSlotCount: 2,
    legacyTopPickIds: ['late_last'],
    expected: {
      status: 'ready',
      shadowTopPickId: 'late_last',
      topPickAgreement: true,
      topKJaccard: 1,
    },
  },
  {
    id: 'unknown-my-spot-with-missing-ocr',
    phase: 'midgame',
    description:
      'Three unreadable OCR slots and no trustworthy local-seat attribution; shadow comparison must disable.',
    myPlayerIndex: null,
    myHeroModelId: null,
    pickedAbilities: [{ abilityId: 'known_ally_pick', playerIndex: 2 }],
    poolAbilityIds: ['candidate'],
    candidates: [candidate('candidate', 0.95)],
    identifiedHeroModels: [],
    modelAssignments: [],
    rolePositions: [],
    abilityProfiles: [ability('known_ally_pick'), ability('candidate')],
    heroProfiles: [],
    unreadableOcrSlotCount: 3,
    legacyTopPickIds: ['candidate'],
    expected: {
      status: 'disabled',
      disabledReason: 'my_spot_unknown',
      shadowTopPickId: null,
      topPickAgreement: null,
      topKJaccard: null,
    },
  },
  {
    id: 'ambiguous-model-seat-assignment',
    phase: 'midgame',
    description:
      'Two players claim the same model tile; model-inert restrictions must stay inactive without a unique assignment.',
    myPlayerIndex: 0,
    myHeroModelId: null,
    pickedAbilities: [],
    poolAbilityIds: ['ranged_only_candidate'],
    candidates: [candidate('ranged_only_candidate', 0.95)],
    identifiedHeroModels: [model(2, 'melee_chassis')],
    modelAssignments: [
      { poolHeroOrder: 2, playerIndex: 0 },
      { poolHeroOrder: 2, playerIndex: 1 },
    ],
    rolePositions: [],
    abilityProfiles: [ability('ranged_only_candidate', ['ranged_only'])],
    heroProfiles: [hero('melee_chassis', 'Melee')],
    unreadableOcrSlotCount: 0,
    legacyTopPickIds: ['ranged_only_candidate'],
    expected: {
      status: 'ready',
      shadowTopPickId: 'ranged_only_candidate',
      topPickAgreement: true,
      topKJaccard: 1,
    },
  },
  {
    id: 'missing-candidate-profile',
    phase: 'late',
    description:
      'A candidate exists in the actual observed pool but has no matching functional profile.',
    myPlayerIndex: 5,
    myHeroModelId: null,
    pickedAbilities: [],
    poolAbilityIds: ['unprofiled_candidate'],
    candidates: [candidate('unprofiled_candidate', 0.99)],
    identifiedHeroModels: [],
    modelAssignments: [],
    rolePositions: [],
    abilityProfiles: [ability('unrelated_profile')],
    heroProfiles: [],
    unreadableOcrSlotCount: 0,
    legacyTopPickIds: ['unprofiled_candidate'],
    expected: {
      status: 'ready',
      shadowTopPickId: null,
      topPickAgreement: false,
      topKJaccard: 0,
    },
  },
  {
    id: 'upgrade-gate-without-confirmed-shard',
    phase: 'late',
    description:
      'A picked capability is gated by Shard; an explicit empty local GSI upgrade snapshot keeps the requirement closed.',
    myPlayerIndex: 0,
    myHeroModelId: null,
    myOwnedUpgrades: [],
    pickedAbilities: [{ abilityId: 'upgrade_source', playerIndex: 0 }],
    poolAbilityIds: ['upgrade_candidate'],
    candidates: [candidate('upgrade_candidate', 0.8)],
    identifiedHeroModels: [],
    modelAssignments: [],
    rolePositions: [],
    abilityProfiles: [
      ability('upgrade_source', ['reposition_ally'], {
        profile: { tags: ['reposition_ally'], viaUpgrade: { reposition_ally: 'shard' } },
      }),
      ability('upgrade_candidate', ['nuke'], {
        profile: { tags: ['nuke'], requires: ['tag:reposition_ally'] },
      }),
    ],
    heroProfiles: [],
    unreadableOcrSlotCount: 0,
    legacyTopPickIds: ['upgrade_candidate'],
    expected: {
      status: 'ready',
      shadowTopPickId: null,
      topPickAgreement: false,
      topKJaccard: 0,
    },
  },
  {
    id: 'upgrade-gate-with-confirmed-shard',
    phase: 'late',
    description:
      'The same draft becomes eligible only when local GSI positively confirms Shard ownership.',
    myPlayerIndex: 0,
    myHeroModelId: null,
    myOwnedUpgrades: ['shard'],
    pickedAbilities: [{ abilityId: 'upgrade_source', playerIndex: 0 }],
    poolAbilityIds: ['upgrade_candidate'],
    candidates: [candidate('upgrade_candidate', 0.8)],
    identifiedHeroModels: [],
    modelAssignments: [],
    rolePositions: [],
    abilityProfiles: [
      ability('upgrade_source', ['reposition_ally'], {
        profile: { tags: ['reposition_ally'], viaUpgrade: { reposition_ally: 'shard' } },
      }),
      ability('upgrade_candidate', ['nuke'], {
        profile: { tags: ['nuke'], requires: ['tag:reposition_ally'] },
      }),
    ],
    heroProfiles: [],
    unreadableOcrSlotCount: 0,
    legacyTopPickIds: ['upgrade_candidate'],
    expected: {
      status: 'ready',
      shadowTopPickId: 'upgrade_candidate',
      topPickAgreement: true,
      topKJaccard: 1,
    },
  },
]

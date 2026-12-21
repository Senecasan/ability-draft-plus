import { describe, expect, it } from 'vitest'
import mechanicFactData from '../../../../resources/data/mechanic_facts.json'
import { HERO_MODEL_MECHANIC_FACTS } from '@core/domain/hero-model-mechanic-facts'
import type { AbilityStatusFact } from '@core/domain/ability-effect-model'
import type {
  MechanicDamageDescriptor,
  MechanicFactDataset,
  MechanicalFact,
} from '@core/domain/mechanic-fact-model'
import {
  matchMechanicFactInteractions,
  type MechanicFactBinding,
} from '@core/domain/mechanic-fact-matcher'

const evidence = {
  state: 'verified' as const,
  confidence: 'high' as const,
  sources: [
    {
      sourceType: 'secondary_reference' as const,
      url: 'https://liquipedia.net/dota2/Test',
    },
  ],
}

function fact(
  id: string,
  name: string,
  overrides: Partial<MechanicalFact> = {},
): MechanicalFact {
  return {
    id,
    source: { kind: 'ability', name },
    patch: { verifiedFrom: '7.42a' },
    abilityDraftAvailability: 'available',
    trigger: { event: 'ability_cast' },
    effects: [],
    evidence,
    ...overrides,
  }
}

function binding(
  mechanicalFact: MechanicalFact,
  ownerSide: MechanicFactBinding['ownerSide'] = 'friendly',
): MechanicFactBinding {
  return { fact: mechanicalFact, ownerSide }
}

const rootStatus: AbilityStatusFact = {
  id: 'named_root',
  type: 'root',
  disposition: 'debuff',
  targetTeam: 'enemy',
  dispel: 'basic',
}

const damage: MechanicDamageDescriptor = {
  type: 'magical',
  mechanism: 'periodic',
  attribution: 'ability_owner',
  targetTeam: 'enemy',
}

const generatedFactDataset = mechanicFactData as unknown as MechanicFactDataset

function requiredGeneratedFact(id: string): MechanicalFact {
  const result = generatedFactDataset.facts.find((entry) => entry.id === id)
  if (!result) throw new Error('Missing generated mechanic fact: ' + id)
  return result
}

function requiredBexFact(): MechanicalFact {
  const result = HERO_MODEL_MECHANIC_FACTS.find((entry) => entry.id === 'bex:mouth-of-madness:enemy-spell-damage')
  if (!result) throw new Error('Missing Bex Mouth of Madness fact')
  return result
}

describe('matchMechanicFactInteractions', () => {
  it('matches exact status IDs and does not substitute a different status', () => {
    const source = fact('root-source', 'test_root', {
      effects: [{ kind: 'status', status: rootStatus }],
    })
    const exactCandidate = fact('followup-exact', 'test_followup_exact', {
      relationships: [{ kind: 'requires', targetStatusId: 'named_root' }],
    })
    const wrongCandidate = fact('followup-wrong', 'test_followup_wrong', {
      relationships: [{ kind: 'requires', targetStatusId: 'named_stun' }],
    })

    const matches = matchMechanicFactInteractions({
      sourceFacts: [binding(source)],
      candidateFacts: [binding(exactCandidate), binding(wrongCandidate)],
    })

    expect(matches).toHaveLength(1)
    expect(matches[0]).toMatchObject({
      kind: 'status_follow_up',
      sourceFactId: 'root-source',
      candidateFactId: 'followup-exact',
      statusId: 'named_root',
      confidence: 'verified',
    })
  })

  it('matches reviewed status type/family selectors without inventing exact IDs', () => {
    const source = fact('root-source', 'test_root', {
      effects: [{ kind: 'status', status: rootStatus }],
    })
    const typeCandidate = fact('type-followup', 'test_type_followup', {
      relationships: [{ kind: 'benefits_from', targetStatusType: 'root' }],
    })
    const familyCandidate = fact('family-followup', 'test_family_followup', {
      relationships: [{ kind: 'benefits_from', targetStatusFamily: 'crowd_control' }],
    })
    const incompatibleCandidate = fact('damage-amp-followup', 'test_damage_amp', {
      relationships: [{ kind: 'benefits_from', targetStatusFamily: 'damage_amplification' }],
    })

    const matches = matchMechanicFactInteractions({
      sourceFacts: [binding(source)],
      candidateFacts: [
        binding(typeCandidate),
        binding(familyCandidate),
        binding(incompatibleCandidate),
      ],
    })

    expect(matches.map((match) => match.candidateFactId).sort()).toEqual([
      'family-followup',
      'type-followup',
    ])
  })

  it('matches cleanse and purge only when target side and dispel strength are compatible', () => {
    const friendlyDebuffFromEnemy = fact('enemy-debuff', 'enemy_silence', {
      effects: [
        {
          kind: 'status',
          status: {
            id: 'enemy_silence',
            type: 'silence',
            disposition: 'debuff',
            targetTeam: 'enemy',
            dispel: 'strong',
          },
        },
      ],
    })
    const strongAllyDispel = fact('strong-ally-dispel', 'ally_strong_dispel', {
      effects: [{ kind: 'dispel', dispel: { strength: 'strong' }, target: { team: 'ally' } }],
    })
    const basicAllyDispel = fact('basic-ally-dispel', 'ally_basic_dispel', {
      effects: [{ kind: 'dispel', dispel: { strength: 'basic' }, target: { team: 'ally' } }],
    })
    const strongEnemyPurge = fact('enemy-buff', 'enemy_buff', {
      effects: [
        {
          kind: 'status',
          status: {
            id: 'enemy_barrier',
            type: 'barrier',
            disposition: 'buff',
            targetTeam: 'enemy',
            dispel: 'basic',
          },
        },
      ],
    })
    const purge = fact('purge', 'ally_purge', {
      effects: [{ kind: 'dispel', dispel: { strength: 'basic' }, target: { team: 'enemy' } }],
    })

    const cleanseMatches = matchMechanicFactInteractions({
      sourceFacts: [binding(friendlyDebuffFromEnemy, 'enemy')],
      candidateFacts: [binding(strongAllyDispel), binding(basicAllyDispel)],
    })
    expect(cleanseMatches.map((match) => match.candidateFactId)).toEqual(['strong-ally-dispel'])
    expect(cleanseMatches[0]).toMatchObject({
      kind: 'dispel_counter',
      statusId: 'enemy_silence',
      dispelStrength: 'strong',
    })

    const purgeMatches = matchMechanicFactInteractions({
      sourceFacts: [binding(strongEnemyPurge, 'friendly')],
      candidateFacts: [binding(purge, 'friendly')],
    })
    expect(purgeMatches).toHaveLength(1)
    expect(purgeMatches[0].reason).toContain('purge')
  })

  it('does not auto-suggest dispels for unknown, death-only, or undispellable statuses', () => {
    const invalidDispelClasses: AbilityStatusFact['dispel'][] = [
      'unknown',
      'death_only',
      'undispellable',
    ]
    const candidate = fact('strong-dispel', 'strong_dispersal', {
      effects: [{ kind: 'dispel', dispel: { strength: 'strong' }, target: { team: 'ally' } }],
    })
    const matches = invalidDispelClasses.flatMap((dispel, index) => {
      const source = fact(`status-${index}`, `status_${index}`, {
        effects: [
          {
            kind: 'status',
            status: {
              id: `status_${index}`,
              type: 'silence',
              disposition: 'debuff',
              targetTeam: 'enemy',
              dispel,
            },
          },
        ],
      })
      return matchMechanicFactInteractions({
        sourceFacts: [binding(source, 'enemy')],
        candidateFacts: [binding(candidate)],
      })
    })
    expect(matches).toEqual([])
  })

  it('matches recipient-compatible buffs for the exact created unit class', () => {
    const summon = fact('summon', 'test_summon', {
      effects: [
        {
          kind: 'unit_creation',
          unitCreation: {
            unitType: 'controlled_summon',
            ownership: 'caster_controlled',
          },
        },
      ],
    })
    const matchingAura = fact('aura', 'test_aura', {
      effects: [
        {
          kind: 'attack_speed',
          target: {
            team: 'ally',
            scope: 'controlled_units',
            unitTypes: ['controlled_summon'],
          },
        },
      ],
    })
    const illusionOnlyAura = fact('illusion-aura', 'test_illusion_aura', {
      effects: [
        {
          kind: 'attack_speed',
          target: { team: 'ally', unitTypes: ['hero_illusion'] },
        },
      ],
    })

    const matches = matchMechanicFactInteractions({
      sourceFacts: [binding(summon)],
      candidateFacts: [binding(matchingAura), binding(illusionOnlyAura)],
    })
    expect(matches).toHaveLength(1)
    expect(matches[0]).toMatchObject({
      kind: 'unit_recipient',
      candidateFactId: 'aura',
      unitType: 'controlled_summon',
      recipientEffect: 'attack_speed',
    })
  })

  it('restricts illusion recipient matches to the explicitly selected copy source', () => {
    const disruption = fact('disruption', 'shadow_demon_disruption', {
      effects: [
        {
          kind: 'unit_creation',
          unitCreation: {
            unitType: 'illusion',
            ownership: 'caster_created',
            copySource: 'target',
          },
        },
      ],
    })
    const reflection = fact('reflection', 'terrorblade_reflection', {
      effects: [
        {
          kind: 'unit_creation',
          unitCreation: {
            unitType: 'illusion',
            ownership: 'caster_created',
            copySource: 'enemy_heroes',
          },
        },
      ],
    })
    const targetCopyInnate = fact('pl-target-copy-innate', 'phantomlancer_illusory_armaments', {
      source: {
        kind: 'hero_innate',
        name: 'phantomlancer_illusory_armaments',
        heroName: 'phantomlancer',
      },
      conditions: [
        { kind: 'hero_model', heroName: 'phantomlancer', state: 'required' },
        { kind: 'target_hero_model', heroName: 'phantomlancer', state: 'required' },
      ],
      effects: [
        {
          kind: 'attack_damage',
          target: {
            team: 'ally',
            scope: 'created_units',
            ownership: 'caster_created',
            unitTypes: ['illusion'],
            copySources: ['target'],
          },
        },
      ],
    })

    const matches = matchMechanicFactInteractions({
      sourceFacts: [binding(disruption), binding(reflection)],
      candidateFacts: [binding(targetCopyInnate)],
      patch: '7.42a',
    })

    expect(matches).toHaveLength(1)
    expect(matches[0]).toMatchObject({
      kind: 'unit_recipient',
      sourceAbilityName: 'shadow_demon_disruption',
      candidateAbilityName: 'phantomlancer_illusory_armaments',
      confidence: 'conditional',
    })
    expect(matches[0].conditions).toContainEqual({
      kind: 'target_hero_model',
      heroName: 'phantomlancer',
      state: 'required',
    })
  })

  it('preserves exact ability dependencies and their relationship conditions as explanatory-only matches', () => {
    const stickyNapalm = fact('sticky-napalm', 'batrider_sticky_napalm')
    const flamebreak = fact('flamebreak', 'batrider_flamebreak', {
      relationships: [
        {
          kind: 'requires',
          targetAbilityName: 'batrider_sticky_napalm',
          conditions: [{ kind: 'hero_model', heroName: 'batrider', state: 'required' }],
        },
      ],
    })
    const conditionOnly = fact('condition-only', 'batrider_condition_only', {
      conditions: [
        { kind: 'ability', abilityName: 'batrider_sticky_napalm', state: 'required' },
      ],
    })
    const wrongRelationshipKind = fact('wrong-kind', 'wrong_relationship_kind', {
      relationships: [
        { kind: 'benefits_from', targetAbilityName: 'batrider_sticky_napalm' },
      ],
    })
    const macropyre = fact('macropyre', 'jakiro_macropyre')

    const matches = matchMechanicFactInteractions({
      sourceFacts: [binding(stickyNapalm), binding(macropyre)],
      candidateFacts: [
        binding(flamebreak),
        binding(conditionOnly),
        binding(wrongRelationshipKind),
      ],
      patch: '7.42a',
    })

    expect(matches.map((match) => match.candidateAbilityName)).toEqual([
      'batrider_flamebreak',
      'batrider_condition_only',
    ])
    expect(matches[0]).toMatchObject({
      kind: 'ability_dependency',
      sourceAbilityName: 'batrider_sticky_napalm',
      candidateAbilityName: 'batrider_flamebreak',
      requiredAbilityName: 'batrider_sticky_napalm',
      confidence: 'conditional',
      numericBonusEligibility: 'explanatory_only',
    })
    expect(matches[0].conditions).toContainEqual({
      kind: 'hero_model',
      heroName: 'batrider',
      state: 'required',
    })
    expect(matches[1]).toMatchObject({
      kind: 'ability_dependency',
      candidateAbilityName: 'batrider_condition_only',
      confidence: 'conditional',
      numericBonusEligibility: 'explanatory_only',
    })
  })

  it('rejects dependencies explicitly excluded by candidate or relationship conditions', () => {
    const source = fact('sticky-napalm', 'batrider_sticky_napalm')
    const excludedByCandidateCondition = fact('excluded-condition', 'excluded_condition', {
      relationships: [
        { kind: 'requires', targetAbilityName: 'batrider_sticky_napalm' },
      ],
      conditions: [
        { kind: 'ability', abilityName: 'batrider_sticky_napalm', state: 'excluded' },
      ],
    })
    const excludedByFactExclusion = fact('excluded-fact', 'excluded_fact', {
      relationships: [
        { kind: 'requires', targetAbilityName: 'batrider_sticky_napalm' },
      ],
      exclusions: [
        { kind: 'ability', abilityName: 'batrider_sticky_napalm', state: 'excluded' },
      ],
    })
    const excludedByRelationship = fact('excluded-relationship', 'excluded_relationship', {
      relationships: [
        {
          kind: 'requires',
          targetAbilityName: 'batrider_sticky_napalm',
          conditions: [
            { kind: 'ability', abilityName: 'batrider_sticky_napalm', state: 'excluded' },
          ],
        },
      ],
    })

    expect(
      matchMechanicFactInteractions({
        sourceFacts: [binding(source)],
        candidateFacts: [
          binding(excludedByCandidateCondition),
          binding(excludedByFactExclusion),
          binding(excludedByRelationship),
        ],
        patch: '7.42a',
      }),
    ).toEqual([])
  })

  it('rejects ability dependencies when either fact declares an explicit conflict', () => {
    const sourceConflicts = fact('source-conflicts', 'source_conflicts', {
      relationships: [{ kind: 'conflicts_with', targetAbilityName: 'candidate_requires_source' }],
    })
    const candidateRequiresSource = fact('candidate-requires-source', 'candidate_requires_source', {
      relationships: [{ kind: 'requires', targetAbilityName: 'source_conflicts' }],
    })
    const source = fact('source', 'source')
    const candidateConflicts = fact('candidate-conflicts', 'candidate_conflicts', {
      relationships: [
        { kind: 'requires', targetAbilityName: 'source' },
        { kind: 'conflicts_with', targetAbilityName: 'source' },
      ],
    })

    expect(
      matchMechanicFactInteractions({
        sourceFacts: [binding(sourceConflicts), binding(source)],
        candidateFacts: [binding(candidateRequiresSource), binding(candidateConflicts)],
        patch: '7.42a',
      }),
    ).toEqual([])
  })

  it('downgrades dependency matches with unknown qualifiers to possible', () => {
    const source = fact('sticky-napalm', 'batrider_sticky_napalm')
    const candidate = fact('unknown-qualified', 'unknown_qualified', {
      relationships: [
        {
          kind: 'requires',
          targetAbilityName: 'batrider_sticky_napalm',
          conditions: [
            { kind: 'hero_model', heroName: 'batrider', state: 'unknown' },
          ],
        },
      ],
    })

    const [match] = matchMechanicFactInteractions({
      sourceFacts: [binding(source)],
      candidateFacts: [binding(candidate)],
      patch: '7.42a',
    })

    expect(match).toMatchObject({
      kind: 'ability_dependency',
      confidence: 'possible',
      numericBonusEligibility: 'explanatory_only',
    })
    expect(match.conditions).toContainEqual({
      kind: 'hero_model',
      heroName: 'batrider',
      state: 'unknown',
    })
  })

  it('matches source damage events only with exact attribution and compatible delivery', () => {
    const source = fact('periodic-damage', 'test_periodic_damage', {
      effects: [{ kind: 'damage', damage }],
    })
    const matchingListener = fact('reactive-listener', 'test_reactive_listener', {
      trigger: {
        event: 'damage_dealt',
        sourceAttribution: 'ability_owner',
        damage,
      },
    })
    const wrongAttribution = fact('wrong-attribution-listener', 'test_wrong_listener', {
      trigger: {
        event: 'damage_dealt',
        sourceAttribution: 'controlled_unit',
      },
    })
    const wrongDamageType = fact('wrong-type-listener', 'test_wrong_type', {
      trigger: {
        event: 'damage_dealt',
        sourceAttribution: 'ability_owner',
        damage: { ...damage, type: 'physical' },
      },
    })

    const matches = matchMechanicFactInteractions({
      sourceFacts: [binding(source)],
      candidateFacts: [
        binding(matchingListener),
        binding(wrongAttribution),
        binding(wrongDamageType),
      ],
    })
    expect(matches).toHaveLength(1)
    expect(matches[0]).toMatchObject({
      kind: 'event_reaction',
      candidateFactId: 'reactive-listener',
      event: 'damage_dealt',
      damageType: 'magical',
      damageMechanism: 'periodic',
    })
  })

  it('matches provisional Bex Madness against owner-attributed direct and periodic enemy spell damage', () => {
    const torrent = requiredGeneratedFact('kunkka_torrent:0:damage')
    const sandStorm = requiredGeneratedFact('sandking_sand_storm:0:damage')
    const directDamage: MechanicDamageDescriptor = { ...damage, mechanism: 'direct' }
    const directSource = fact('synthetic-direct-damage', 'synthetic_direct_damage', {
      trigger: { event: 'damage_dealt', sourceAttribution: 'ability_owner' },
      effects: [{ kind: 'damage', damage: directDamage, target: { team: 'enemy' } }],
    })

    const matches = matchMechanicFactInteractions({
      sourceFacts: [binding(torrent), binding(sandStorm), binding(directSource)],
      candidateFacts: [binding(requiredBexFact())],
      patch: '7.42a',
    })

    expect(matches).toHaveLength(3)
    expect(matches.map((match) => match.sourceAbilityName)).toEqual([
      'kunkka_torrent',
      'sandking_sand_storm',
      'synthetic_direct_damage',
    ])
    expect(matches.every((match) => match.candidateFactId === 'bex:mouth-of-madness:enemy-spell-damage')).toBe(true)
    expect(matches.every((match) => match.kind === 'event_reaction')).toBe(true)
    expect(matches.every((match) => match.confidence === 'possible')).toBe(true)
  })

  it('rejects Bex Madness matches for non-damage, friendly-target, wrong-attribution and unsupported damage events', () => {
    const bexFact = requiredBexFact()
    const nonDamageSpell = fact('non-damage-spell', 'non_damage_spell', {
      effects: [{ kind: 'status', status: rootStatus }],
    })
    const friendlyTargetDamage: MechanicDamageDescriptor = { ...damage, targetTeam: 'ally' }
    const friendlyTargetSource = fact('friendly-target-damage', 'friendly_target_damage', {
      trigger: { event: 'damage_dealt', sourceAttribution: 'ability_owner' },
      effects: [{ kind: 'damage', damage: friendlyTargetDamage }],
    })
    const controlledDamage: MechanicDamageDescriptor = {
      ...damage,
      attribution: 'controlled_unit',
    }
    const wrongAttributionSource = fact('controlled-unit-damage', 'controlled_unit_damage', {
      trigger: { event: 'damage_dealt', sourceAttribution: 'controlled_unit' },
      effects: [{ kind: 'damage', damage: controlledDamage }],
    })
    const unsupportedDamage: MechanicDamageDescriptor = { ...damage, mechanism: 'summon' }
    const unsupportedSource = fact('unsupported-damage', 'unsupported_damage', {
      trigger: { event: 'damage_dealt', sourceAttribution: 'ability_owner' },
      effects: [{ kind: 'damage', damage: unsupportedDamage }],
    })

    expect(
      matchMechanicFactInteractions({
        sourceFacts: [
          binding(nonDamageSpell),
          binding(friendlyTargetSource),
          binding(wrongAttributionSource),
          binding(unsupportedSource),
        ],
        candidateFacts: [binding(bexFact)],
        patch: '7.42a',
      }),
    ).toEqual([])
  })

  it('does not infer an event source when damage attribution is unknown', () => {
    const source = fact('unknown-damage', 'unknown_damage', {
      effects: [
        {
          kind: 'damage',
          damage: { ...damage, attribution: 'unknown' },
        },
      ],
    })
    const listener = fact('listener', 'reactive_listener', {
      trigger: { event: 'damage_dealt', sourceAttribution: 'ability_owner' },
    })

    expect(
      matchMechanicFactInteractions({
        sourceFacts: [binding(source)],
        candidateFacts: [binding(listener)],
      }),
    ).toEqual([])
  })

  it('keeps unknown Ability Draft availability as a possible match, not a verified match', () => {
    const source = fact('source', 'source', {
      abilityDraftAvailability: 'unknown',
      effects: [{ kind: 'status', status: rootStatus }],
    })
    const candidate = fact('candidate', 'candidate', {
      relationships: [{ kind: 'requires', targetStatusId: 'named_root' }],
    })

    const [match] = matchMechanicFactInteractions({
      sourceFacts: [binding(source)],
      candidateFacts: [binding(candidate)],
    })
    expect(match.confidence).toBe('possible')
  })

  it('skips rejected/stale facts and explicitly unavailable variants', () => {
    const source = fact('source', 'source', {
      effects: [{ kind: 'status', status: rootStatus }],
    })
    const candidates = [
      fact('stale', 'stale', {
        evidence: { ...evidence, state: 'stale' },
        relationships: [{ kind: 'requires', targetStatusId: 'named_root' }],
      }),
      fact('rejected', 'rejected', {
        evidence: { ...evidence, state: 'rejected' },
        relationships: [{ kind: 'requires', targetStatusId: 'named_root' }],
      }),
      fact('unavailable', 'unavailable', {
        abilityDraftAvailability: 'unavailable',
        relationships: [{ kind: 'requires', targetStatusId: 'named_root' }],
      }),
    ]

    expect(
      matchMechanicFactInteractions({
        sourceFacts: [binding(source)],
        candidateFacts: candidates.map((candidate) => binding(candidate)),
      }),
    ).toEqual([])
  })

  it('filters facts outside the requested patch interval', () => {
    const source = fact('source', 'source', {
      patch: { verifiedFrom: '7.42a', verifiedThrough: '7.42b' },
      effects: [{ kind: 'status', status: rootStatus }],
    })
    const candidate = fact('candidate', 'candidate', {
      patch: { verifiedFrom: '7.42a' },
      relationships: [{ kind: 'requires', targetStatusId: 'named_root' }],
    })

    expect(
      matchMechanicFactInteractions({
        sourceFacts: [binding(source)],
        candidateFacts: [binding(candidate)],
        patch: '7.42c',
      }),
    ).toEqual([])
  })

  it('matches exact shared resources only for explicit provider/consumer actions on the same drafter', () => {
    const provider = fact('charge-provider', 'test_rearm', {
      effects: [
        { kind: 'resource_change', resourceName: 'charge', resourceOperation: 'restores' },
      ],
    })
    const consumer = fact('charge-consumer', 'test_charge_spell', {
      effects: [
        { kind: 'resource_change', resourceName: 'charge', resourceOperation: 'consumes' },
      ],
    })
    const exactOwner = (mechanicalFact: MechanicalFact, ownerId: string) => ({
      fact: mechanicalFact,
      ownerSide: 'friendly' as const,
      ownerId,
      ownerRole: 'self' as const,
    })
    const [match] = matchMechanicFactInteractions({
      sourceFacts: [exactOwner(provider, 'player-1')],
      candidateFacts: [exactOwner(consumer, 'player-1')],
      patch: '7.42a',
    })
    expect(match).toMatchObject({
      kind: 'resource_interaction',
      resourceName: 'charge',
      resourceProviderAbilityName: 'test_rearm',
      resourceConsumerAbilityName: 'test_charge_spell',
      resourceProviderOperation: 'restores',
      resourceConsumerOperation: 'consumes',
      confidence: 'verified',
    })
    expect(
      matchMechanicFactInteractions({
        sourceFacts: [exactOwner(provider, 'player-1')],
        candidateFacts: [exactOwner(consumer, 'player-2')],
      }),
    ).toEqual([])
    expect(
      matchMechanicFactInteractions({
        sourceFacts: [binding(provider)],
        candidateFacts: [binding(consumer)],
      }),
    ).toEqual([])
    const wrongResource = fact('other-resource', 'test_essence_spell', {
      effects: [
        { kind: 'resource_change', resourceName: 'essence', resourceOperation: 'consumes' },
      ],
    })
    expect(
      matchMechanicFactInteractions({
        sourceFacts: [exactOwner(provider, 'player-1')],
        candidateFacts: [exactOwner(wrongResource, 'player-1')],
      }),
    ).toEqual([])
    const unknownAction = fact('unknown-action', 'test_unknown_spell', {
      effects: [{ kind: 'resource_change', resourceName: 'charge' }],
    })
    expect(
      matchMechanicFactInteractions({
        sourceFacts: [exactOwner(provider, 'player-1')],
        candidateFacts: [exactOwner(unknownAction, 'player-1')],
      }),
    ).toEqual([])
  })

  it('matches an exact granted ability only for the same player', () => {
    const grantor = fact('grantor', 'test_grantor', {
      effects: [{ kind: 'ability_grant', abilityName: 'test_sub_ability' }],
    })
    const granted = fact('granted', 'test_sub_ability')
    const unrelated = fact('unrelated', 'test_other_ability')
    const own = (mechanicalFact: MechanicalFact, ownerId: string) => ({
      fact: mechanicalFact,
      ownerSide: 'friendly' as const,
      ownerId,
      ownerRole: 'self' as const,
    })
    const matches = matchMechanicFactInteractions({
      sourceFacts: [own(grantor, 'player-1')],
      candidateFacts: [own(granted, 'player-1'), own(unrelated, 'player-1')],
    })
    expect(matches).toHaveLength(1)
    expect(matches[0]).toMatchObject({
      kind: 'ability_grant',
      grantedAbilityName: 'test_sub_ability',
    })
    expect(
      matchMechanicFactInteractions({
        sourceFacts: [own(grantor, 'player-1')],
        candidateFacts: [own(granted, 'player-2')],
      }),
    ).toEqual([])
  })

  it('matches explicit cooldown resets and lets exact reset exclusions veto the edge', () => {
    const resetter = fact('resetter', 'test_rearm', {
      effects: [{ kind: 'cooldown_interaction' }],
      relationships: [{ kind: 'resets', targetAbilityName: 'test_target' }],
    })
    const target = fact('target', 'test_target', {
      effects: [{ kind: 'cooldown_interaction' }],
    })
    const excludedTarget = fact('excluded-target', 'test_target', {
      effects: [{ kind: 'cooldown_interaction' }],
      relationships: [{ kind: 'excludes_reset', targetAbilityName: 'test_rearm' }],
    })
    const own = (mechanicalFact: MechanicalFact) => ({
      fact: mechanicalFact,
      ownerSide: 'friendly' as const,
      ownerId: 'player-1',
      ownerRole: 'self' as const,
    })
    expect(
      matchMechanicFactInteractions({
        sourceFacts: [own(resetter)],
        candidateFacts: [own(target)],
      }),
    ).toMatchObject([
      {
        kind: 'cooldown_interaction',
        cooldownResetterAbilityName: 'test_rearm',
        cooldownTargetAbilityName: 'test_target',
      },
    ])
    expect(
      matchMechanicFactInteractions({
        sourceFacts: [own(resetter)],
        candidateFacts: [own(excludedTarget)],
      }),
    ).toEqual([])
  })

})

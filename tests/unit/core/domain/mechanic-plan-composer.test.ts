import { describe, expect, it } from 'vitest'
import type { AbilityStatusFact } from '@core/domain/ability-effect-model'
import type { MechanicalFact } from '@core/domain/mechanic-fact-model'
import type { MechanicFactBinding } from '@core/domain/mechanic-fact-matcher'
import { composeMechanicPlans } from '@core/domain/mechanic-plan-composer'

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

function status(statusId: string): AbilityStatusFact {
  return {
    id: statusId,
    type: 'root',
    disposition: 'debuff',
    targetTeam: 'enemy',
    dispel: 'basic',
  }
}

function producer(id: string, name: string, statusId: string): MechanicalFact {
  return fact(id, name, {
    effects: [{ kind: 'status', status: status(statusId) }],
  })
}

function followUp(
  id: string,
  name: string,
  requiredStatusId: string,
  producedStatusId?: string,
): MechanicalFact {
  return fact(id, name, {
    relationships: [{ kind: 'requires', targetStatusId: requiredStatusId }],
    effects: producedStatusId
      ? [{ kind: 'status', status: status(producedStatusId) }]
      : [],
  })
}

describe('composeMechanicPlans', () => {
  it('composes a three-edge chain from facts instead of named ability pairs', () => {
    const result = composeMechanicPlans({
      draftedFacts: [binding(producer('root-fact', 'draft_root', 'status_a'))],
      candidateFacts: [
        binding(followUp('b-fact', 'ability_b', 'status_a', 'status_b')),
        binding(followUp('c-fact', 'ability_c', 'status_b', 'status_c')),
        binding(followUp('d-fact', 'ability_d', 'status_c')),
      ],
      maxDepth: 3,
    })

    const plan = result.plans.find(
      (candidate) =>
        candidate.steps.map((step) => step.abilityName).join(',') ===
        'ability_b,ability_c,ability_d',
    )
    expect(plan).toBeDefined()
    expect(plan?.matches).toHaveLength(3)
    expect(plan?.confidence).toBe('verified')
    expect(plan?.steps.map((step) => step.factIds)).toEqual([
      ['b-fact'],
      ['c-fact'],
      ['d-fact'],
    ])
    expect(result.truncated).toBe(false)
  })

  it('retains explanatory-only ability dependencies and their conditions in the composed plan', () => {
    const stickyNapalm = fact('sticky-napalm', 'batrider_sticky_napalm')
    const flamebreak = fact('flamebreak', 'batrider_flamebreak', {
      abilityDraftAvailability: 'unknown',
      conditions: [
        { kind: 'ability', abilityName: 'batrider_sticky_napalm', state: 'required' },
      ],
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

    const result = composeMechanicPlans({
      draftedFacts: [binding(stickyNapalm)],
      candidateFacts: [binding(flamebreak)],
      patch: '7.42a',
    })
    const plan = result.plans.find(
      (candidate) =>
        candidate.steps.some((step) => step.abilityName === 'batrider_flamebreak'),
    )

    expect(plan).toBeDefined()
    expect(plan?.confidence).toBe('possible')
    expect(plan?.matches).toHaveLength(1)
    expect(plan?.matches[0]).toMatchObject({
      kind: 'ability_dependency',
      requiredAbilityName: 'batrider_sticky_napalm',
      confidence: 'possible',
      numericBonusEligibility: 'explanatory_only',
    })
    expect(plan?.matches[0].conditions).toContainEqual({
      kind: 'hero_model',
      heroName: 'batrider',
      state: 'unknown',
    })
    expect(plan?.conditions).toContainEqual({
      kind: 'ability',
      abilityName: 'batrider_sticky_napalm',
      state: 'required',
    })
  })

  it('keeps multiple ability dependencies paired with their exact drafted sources', () => {
    const sourceA = fact('source-a', 'drafted_ability_a')
    const sourceB = fact('source-b', 'drafted_ability_b')
    const candidateA = fact('candidate-a', 'candidate_ability_a', {
      relationships: [{ kind: 'requires', targetAbilityName: 'drafted_ability_a' }],
    })
    const candidateB = fact('candidate-b', 'candidate_ability_b', {
      relationships: [{ kind: 'requires', targetAbilityName: 'drafted_ability_b' }],
    })

    const result = composeMechanicPlans({
      draftedFacts: [binding(sourceA), binding(sourceB)],
      candidateFacts: [binding(candidateA), binding(candidateB)],
      patch: '7.42a',
    })

    const dependencyPairs = result.plans
      .filter((plan) => plan.direction === 'draft_to_pool')
      .map((plan) => [plan.sourceAbilityName, plan.steps[0]?.abilityName])
      .sort((left, right) => String(left[0]).localeCompare(String(right[0])))

    expect(dependencyPairs).toEqual([
      ['drafted_ability_a', 'candidate_ability_a'],
      ['drafted_ability_b', 'candidate_ability_b'],
    ])
    expect(
      result.plans.every((plan) =>
        plan.matches.every(
          (match) =>
            match.kind !== 'ability_dependency' ||
            match.requiredAbilityName === match.sourceAbilityName,
        ),
      ),
    ).toBe(true)
  })

  it('retains friendly teammate ownership on a cross-owner ability dependency', () => {
    const teammateSource: MechanicFactBinding = {
      fact: fact('teammate-source', 'teammate_dependency'),
      ownerSide: 'friendly',
      ownerId: 'ally-1',
      ownerRole: 'teammate',
    }
    const selfCandidate: MechanicFactBinding = {
      fact: fact('self-candidate', 'self_follow_up', {
        relationships: [{ kind: 'requires', targetAbilityName: 'teammate_dependency' }],
      }),
      ownerSide: 'friendly',
      ownerId: 'self',
      ownerRole: 'self',
    }

    const result = composeMechanicPlans({
      draftedFacts: [teammateSource],
      candidateFacts: [selfCandidate],
      patch: '7.42a',
    })
    const match = result.plans.flatMap((plan) => plan.matches).find(
      (candidate) => candidate.kind === 'ability_dependency',
    )

    expect(match).toMatchObject({
      kind: 'ability_dependency',
      sourceOwnerId: 'ally-1',
      sourceOwnerRole: 'teammate',
      candidateOwnerId: 'self',
      candidateOwnerRole: 'self',
      numericBonusEligibility: 'explanatory_only',
    })
  })

  it('respects the configured maximum chain depth', () => {
    const result = composeMechanicPlans({
      draftedFacts: [binding(producer('root-fact', 'draft_root', 'status_a'))],
      candidateFacts: [
        binding(followUp('b-fact', 'ability_b', 'status_a', 'status_b')),
        binding(followUp('c-fact', 'ability_c', 'status_b', 'status_c')),
        binding(followUp('d-fact', 'ability_d', 'status_c')),
      ],
      maxDepth: 2,
    })

    expect(
      result.plans.some(
        (plan) =>
          plan.steps.map((step) => step.abilityName).join(',') ===
          'ability_b,ability_c,ability_d',
      ),
    ).toBe(false)
    expect(result.plans.every((plan) => plan.steps.length <= 2)).toBe(true)
  })

  it('does not repeat a candidate ability when a path would cycle', () => {
    const result = composeMechanicPlans({
      draftedFacts: [binding(producer('root-fact', 'draft_root', 'status_a'))],
      candidateFacts: [
        binding(followUp('b-fact', 'ability_b', 'status_a', 'status_b')),
        binding(followUp('c-fact', 'ability_c', 'status_b', 'status_a')),
      ],
      maxDepth: 5,
    })

    expect(
      result.plans.every((plan) => {
        const names = plan.steps.map((step) => step.abilityName)
        return new Set(names).size === names.length
      }),
    ).toBe(true)
  })

  it('does not recommend an ability that is already drafted', () => {
    const drafted = producer('drafted-fact', 'drafted_ability', 'status_a')
    const duplicateCandidate = followUp('duplicate-fact', 'drafted_ability', 'status_a')
    const result = composeMechanicPlans({
      draftedFacts: [binding(drafted)],
      candidateFacts: [binding(duplicateCandidate)],
    })

    expect(result.plans).toEqual([])
  })

  it('does not use enemy-owned abilities as friendly candidate picks', () => {
    const result = composeMechanicPlans({
      draftedFacts: [binding(producer('root-fact', 'draft_root', 'status_a'))],
      candidateFacts: [binding(followUp('enemy-fact', 'enemy_ability', 'status_a'), 'enemy')],
    })

    expect(result.plans).toEqual([])
  })

  it('downgrades plans that contain unknown owner-side context', () => {
    const result = composeMechanicPlans({
      draftedFacts: [binding(producer('root-fact', 'draft_root', 'status_a'))],
      candidateFacts: [binding(followUp('unknown-fact', 'candidate_ability', 'status_a'), 'unknown')],
    })

    expect(result.plans).toHaveLength(1)
    expect(result.plans[0].confidence).toBe('possible')
  })

  it('allows enemy picks to seed only typed dispel counters', () => {
    const enemyDebuff = fact('enemy-debuff', 'enemy_ability', {
      effects: [
        {
          kind: 'status',
          status: {
            id: 'enemy_silence',
            type: 'silence',
            disposition: 'debuff',
            targetTeam: 'enemy',
            dispel: 'basic',
          },
        },
      ],
    })
    const followUpCandidate = fact('followup', 'followup_ability', {
      relationships: [{ kind: 'requires', targetStatusId: 'enemy_silence' }],
    })
    const dependencyCandidate = fact('dependency', 'dependency_candidate', {
      relationships: [{ kind: 'requires', targetAbilityName: 'enemy_ability' }],
    })
    const cleanseCandidate = fact('cleanse', 'cleanse_ability', {
      effects: [
        {
          kind: 'dispel',
          dispel: { strength: 'basic' },
          target: { team: 'ally' },
        },
      ],
    })

    const result = composeMechanicPlans({
      draftedFacts: [binding(enemyDebuff, 'enemy')],
      candidateFacts: [
        binding(followUpCandidate),
        binding(cleanseCandidate),
        binding(dependencyCandidate),
      ],
    })

    expect(result.plans).toHaveLength(1)
    expect(result.plans[0].matches[0].kind).toBe('dispel_counter')
    expect(result.plans.flatMap((plan) => plan.matches).some(
      (match) => match.kind === 'ability_dependency',
    )).toBe(false)
    expect(result.plans[0].steps[0].abilityName).toBe('cleanse_ability')
  })

  it('retains every observed matcher result when the returned plan list is capped', () => {
    const result = composeMechanicPlans({
      draftedFacts: [binding(producer('root-fact', 'draft_root', 'status_a'))],
      candidateFacts: [
        binding(followUp('candidate-a', 'candidate_a', 'status_a')),
        binding(followUp('candidate-b', 'candidate_b', 'status_a')),
        binding(followUp('candidate-c', 'candidate_c', 'status_a')),
      ],
      maxPlans: 1,
    })

    expect(result.plans).toHaveLength(1)
    expect(result.truncated).toBe(true)
    expect(result.matcherResultsTruncated).toBe(false)
    expect(result.matches.map((match) => match.candidateAbilityName).sort()).toEqual([
      'candidate_a',
      'candidate_b',
      'candidate_c',
    ])
  })

  it('rejects unsafe depth and result limits', () => {
    const input = {
      draftedFacts: [binding(producer('root-fact', 'draft_root', 'status_a'))],
      candidateFacts: [binding(followUp('candidate-fact', 'candidate', 'status_a'))],
    }

    expect(() => composeMechanicPlans({ ...input, maxDepth: 0 })).toThrow(RangeError)
    expect(() => composeMechanicPlans({ ...input, maxPlans: 501 })).toThrow(RangeError)
  })
})

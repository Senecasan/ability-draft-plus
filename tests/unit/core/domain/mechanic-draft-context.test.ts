import { describe, expect, it } from 'vitest'
import type { AbilityStatusFact } from '@core/domain/ability-effect-model'
import type { MechanicalFact } from '@core/domain/mechanic-fact-model'
import { matchMechanicFactInteractions } from '@core/domain/mechanic-fact-matcher'
import {
  composeMechanicPlansFromContext,
  normalizeMechanicDraftContext,
  type DraftContextActor,
  type NormalizeMechanicDraftContextInput,
} from '@core/domain/mechanic-draft-context'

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

function actor(id: string, facts: MechanicalFact[] = []): DraftContextActor {
  return {
    id,
    heroName: { state: 'known', value: `hero_${id}` },
    modelName: { state: 'known', value: null },
    facts,
  }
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

function context(overrides: Partial<NormalizeMechanicDraftContextInput> = {}) {
  return normalizeMechanicDraftContext({
    patch: { state: 'known', value: '7.42a' },
    self: {
      state: 'known',
      value: actor('self', [
        fact('own-root', 'own_root', {
          effects: [{ kind: 'status', status: status('rooted') }],
        }),
        fact('own-follow-up', 'own_follow_up', {
          relationships: [{ kind: 'requires', targetStatusId: 'pool_status' }],
          effects: [{ kind: 'status', status: status('chain_status') }],
        }),
      ]),
    },
    teammates: { state: 'known', items: [] },
    opponents: { state: 'known', items: [] },
    candidatePool: {
      state: 'known',
      items: [
        {
          abilityName: 'pool_enabler',
          facts: [
            fact('pool-status', 'pool_enabler', {
              effects: [{ kind: 'status', status: status('pool_status') }],
            }),
          ],
        },
        {
          abilityName: 'pool_follow_up',
          facts: [
            fact('pool-follow-up-fact', 'pool_follow_up', {
              relationships: [{ kind: 'requires', targetStatusId: 'rooted' }],
            }),
          ],
        },
      ],
    },
    ...overrides,
  })
}

describe('normalizeMechanicDraftContext', () => {
  it('creates owner-aware bindings and preserves incomplete team/pool context', () => {
    const normalized = normalizeMechanicDraftContext({
      patch: { state: 'known', value: '7.42a' },
      self: {
        state: 'known',
        value: actor('self', [fact('self-fact', 'self_ability')]),
      },
      teammates: {
        state: 'partial',
        items: [actor('ally', [fact('ally-fact', 'ally_ability')])],
      },
      opponents: { state: 'unknown', items: [] },
      candidatePool: { state: 'partial', items: [] },
    })

    expect(normalized.draftedFacts.map((binding) => [binding.ownerId, binding.ownerRole])).toEqual([
      ['self', 'self'],
      ['ally', 'teammate'],
    ])
    expect(normalized.completeness).toMatchObject({
      teammates: 'partial',
      opponents: 'unknown',
      candidatePool: 'partial',
    })
  })

  it('does not activate model-bound facts while the actor model is unknown', () => {
    const modelFact = fact('model-innate', 'hero_innate_example', {
      source: { kind: 'hero_innate', name: 'hero_innate_example', heroName: 'npc_dota_hero_test' },
    })
    const unknownModelActor = {
      ...actor('self', [modelFact]),
      modelName: { state: 'unknown' as const, reason: 'model not identified' },
    }

    const normalized = normalizeMechanicDraftContext({
      patch: { state: 'known', value: '7.42a' },
      self: { state: 'known', value: unknownModelActor },
      teammates: { state: 'known', items: [] },
      opponents: { state: 'known', items: [] },
      candidatePool: { state: 'known', items: [] },
    })

    expect(normalized.draftedFacts).toEqual([])
  })

  it('rejects duplicate actor IDs and duplicate fact IDs', () => {
    expect(() =>
      normalizeMechanicDraftContext({
        patch: { state: 'known', value: '7.42a' },
        self: { state: 'known', value: actor('same') },
        teammates: { state: 'known', items: [actor('same')] },
        opponents: { state: 'known', items: [] },
        candidatePool: { state: 'known', items: [] },
      }),
    ).toThrow(/Duplicate draft actor id/)

    expect(() =>
      normalizeMechanicDraftContext({
        patch: { state: 'known', value: '7.42a' },
        self: {
          state: 'known',
          value: actor('self', [fact('duplicate', 'ability_a')]),
        },
        teammates: { state: 'known', items: [actor('ally', [fact('duplicate', 'ability_b')])] },
        opponents: { state: 'known', items: [] },
        candidatePool: { state: 'known', items: [] },
      }),
    ).toThrow(/Duplicate mechanic fact id/)
  })

  it('rejects candidate fact ownership/name mismatches', () => {
    expect(() =>
      normalizeMechanicDraftContext({
        patch: { state: 'known', value: '7.42a' },
        self: { state: 'known', value: actor('self') },
        teammates: { state: 'known', items: [] },
        opponents: { state: 'known', items: [] },
        candidatePool: {
          state: 'known',
          items: [{ abilityName: 'expected_name', facts: [fact('wrong-name', 'other_name')] }],
        },
      }),
    ).toThrow(/belongs to/)
  })
})

describe('composeMechanicPlansFromContext', () => {
  it('resolves status target teams against the owner side, not equal relative labels', () => {
    const enemyStatus = fact('enemy-status', 'enemy_root', {
      effects: [{ kind: 'status', status: status('status_x') }],
    })
    const wrongSideFollowUp = fact('wrong-side', 'wrong_side_follow_up', {
      relationships: [
        { kind: 'requires', targetStatusId: 'status_x', targetStatusTeam: 'enemy' },
      ],
    })
    const matchingFollowUp = fact('right-side', 'right_side_follow_up', {
      relationships: [
        { kind: 'requires', targetStatusId: 'status_x', targetStatusTeam: 'ally' },
      ],
    })
    const [match] = matchMechanicFactInteractions({
      sourceFacts: [{ fact: enemyStatus, ownerSide: 'enemy', ownerId: 'opponent', ownerRole: 'opponent' }],
      candidateFacts: [
        { fact: wrongSideFollowUp, ownerSide: 'friendly', ownerId: 'self', ownerRole: 'candidate' },
        { fact: matchingFollowUp, ownerSide: 'friendly', ownerId: 'self', ownerRole: 'candidate' },
      ],
      patch: '7.42a',
    })

    expect(match.candidateFactId).toBe('right-side')
    expect(match.sourceOwnerId).toBe('opponent')
    expect(match.candidateOwnerRole).toBe('candidate')
  })

  it('does not treat a teammate-controlled summon as the candidate owner self', () => {
    const summon = fact('ally-summon', 'ally_summon', {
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
    const selfAura = fact('self-aura', 'self_aura', {
      effects: [
        {
          kind: 'attack_speed',
          target: { team: 'self', unitTypes: ['controlled_summon'] },
        },
      ],
    })
    const normalized = normalizeMechanicDraftContext({
      patch: { state: 'known', value: '7.42a' },
      self: { state: 'known', value: actor('self') },
      teammates: { state: 'known', items: [actor('ally', [summon])] },
      opponents: { state: 'known', items: [] },
      candidatePool: {
        state: 'known',
        items: [{ abilityName: 'self_aura', facts: [selfAura] }],
      },
    })
    const result = composeMechanicPlansFromContext(normalized)

    expect(
      result.plans.some((plan) => plan.matches.some((match) => match.kind === 'unit_recipient')),
    ).toBe(false)

    const selfSummon = fact('self-summon', 'self_summon', {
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
    const selfContext = normalizeMechanicDraftContext({
      patch: { state: 'known', value: '7.42a' },
      self: { state: 'known', value: actor('self', [selfSummon]) },
      teammates: { state: 'known', items: [] },
      opponents: { state: 'known', items: [] },
      candidatePool: {
        state: 'known',
        items: [{ abilityName: 'self_aura', facts: [selfAura] }],
      },
    })
    const selfResult = composeMechanicPlansFromContext(selfContext)
    expect(
      selfResult.plans.some((plan) => plan.matches.some((match) => match.kind === 'unit_recipient')),
    ).toBe(true)
  })

  it('generates both existing-pick-to-pool and pool-to-existing-pick directions', () => {
    const normalized = context()
    const result = composeMechanicPlansFromContext(normalized)

    expect(
      result.plans.some(
        (plan) =>
          plan.direction === 'draft_to_pool' &&
          plan.steps.some((step) => step.abilityName === 'pool_follow_up'),
      ),
    ).toBe(true)
    expect(
      result.plans.some(
        (plan) =>
          plan.direction === 'pool_to_draft' &&
          plan.steps.some((step) => step.abilityName === 'pool_enabler'),
      ),
    ).toBe(true)
  })

  it('keeps the reverse edge as an enabler step and can continue through the existing pick', () => {
    const normalized = context({
      candidatePool: {
        state: 'known',
        items: [
          {
            abilityName: 'pool_enabler',
            facts: [
              fact('pool-status', 'pool_enabler', {
                effects: [{ kind: 'status', status: status('pool_status') }],
              }),
            ],
          },
          {
            abilityName: 'pool_chain',
            facts: [
              fact('pool-chain-fact', 'pool_chain', {
                relationships: [{ kind: 'requires', targetStatusId: 'chain_status' }],
              }),
            ],
          },
        ],
      },
    })
    const result = composeMechanicPlansFromContext(normalized)
    const plan = result.plans.find(
      (candidate) =>
        candidate.direction === 'pool_to_draft' &&
        candidate.steps.map((step) => step.abilityName).join(',') === 'pool_enabler,pool_chain',
    )

    expect(plan).toBeDefined()
    expect(plan?.steps.map((step) => step.role)).toEqual(['enabler', 'follow_up'])
  })

  it('downgrades all results when patch context is unknown', () => {
    const normalized = context({ patch: { state: 'unknown', reason: 'patch not detected' } })
    const result = composeMechanicPlansFromContext(normalized)

    expect(result.contextCompleteness.patch).toBe('unknown')
    expect(result.plans.every((plan) => plan.confidence === 'possible')).toBe(true)
  })

  it('keeps unknown enemy/team completeness visible without inventing actors', () => {
    const normalized = context({
      opponents: { state: 'unknown', items: [] },
      teammates: { state: 'partial', items: [actor('ally')] },
    })
    const result = composeMechanicPlansFromContext(normalized)

    expect(result.contextCompleteness).toMatchObject({
      opponents: 'unknown',
      teammates: 'partial',
    })
    expect(normalized.draftedFacts.some((binding) => binding.ownerRole === 'opponent')).toBe(false)
  })
})

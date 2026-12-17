import { describe, expect, it } from 'vitest'
import { evaluateAbilityInteractions } from '@core/domain/ability-interaction-engine'
import { ABILITY_INTERACTION_RULES } from '@core/domain/ability-interaction-rules'
import { adaptAbilityInteractionRule } from '@core/domain/ability-interaction-fact-adapter'
import {
  normalizeLegacyAbilityInteractionResult,
  projectCanonicalAbilityInteractionResults,
} from '@core/domain/ability-interaction-result-contract'
import { adaptLegacyAbilityMechanics } from '@core/domain/legacy-mechanic-adapter'
import { composeMechanicPlans } from '@core/domain/mechanic-plan-composer'
import {
  getInnateAbilityMechanics,
  INNATE_ABILITY_MECHANICS,
  type InnateAbilityMechanic,
} from '@core/domain/innate-ability-mechanics'
import type { UpgradeKind } from '@core/domain/ability-tags'
import {
  matchMechanicFactInteractions,
  type MechanicFactBinding,
  type MechanicFactOwnerSide,
  type MechanicFactOwnerRole,
} from '@core/domain/mechanic-fact-matcher'

const reviewedEventProperties = {
  hp_removal: false,
  no_reflection: false,
  item_source: false,
} as const

const eligibleDamage: InnateAbilityMechanic = {
  kind: 'damage',
  trigger: 'damage_dealt',
  damageType: 'magical',
  damageMechanism: 'periodic',
  damageAttribution: 'ability_owner',
  damageEventProperties: reviewedEventProperties,
  targetTeam: 'enemy',
  verifiedPatch: '7.42a',
  evidence: 'https://liquipedia.net/dota2/Test — reviewed Ability Draft parity fixture.',
}

const draftStates = [
  'neither_drafted',
  'source_only',
  'listener_only',
  'both_drafted',
] as const

type DraftState = (typeof draftStates)[number]
type PairRule = (typeof ABILITY_INTERACTION_RULES)[number]

interface ReviewedDamageRecord {
  abilityName: string
  mechanic: InnateAbilityMechanic
}

function isReviewedDamageSource(mechanic: InnateAbilityMechanic): boolean {
  return (
    mechanic.kind === 'damage' &&
    mechanic.trigger === 'damage_dealt' &&
    mechanic.damageAttribution === 'ability_owner' &&
    mechanic.targetTeam === 'enemy' &&
    mechanic.damageType !== undefined &&
    mechanic.damageMechanism !== undefined &&
    mechanic.damageEventProperties?.hp_removal === false &&
    mechanic.damageEventProperties?.no_reflection === false &&
    mechanic.damageEventProperties?.item_source === false
  )
}

const reviewedDamageRecords: ReviewedDamageRecord[] = Object.entries(
  INNATE_ABILITY_MECHANICS,
).flatMap(([abilityName, mechanics]) =>
  mechanics.filter(isReviewedDamageSource).map((mechanic) => ({ abilityName, mechanic })),
)

function bindFacts(
  abilityName: string,
  mechanics: readonly InnateAbilityMechanic[],
  ownerSide: MechanicFactOwnerSide = 'friendly',
  owner: { ownerId?: string; ownerRole?: MechanicFactOwnerRole } = {},
): MechanicFactBinding[] {
  return adaptLegacyAbilityMechanics(abilityName, mechanics).map((fact) => ({
    fact,
    ownerSide,
    ...owner,
  }))
}

function draftedNamesForState(
  rule: PairRule,
  sourceAbilityName: string,
  state: DraftState,
): string[] {
  const listenerAbilityName = rule.reactorAbilityNames[0]
  const pairPicks =
    state === 'source_only'
      ? [sourceAbilityName]
      : state === 'listener_only'
        ? [listenerAbilityName]
        : state === 'both_drafted'
          ? [sourceAbilityName, listenerAbilityName]
          : []
  return [...new Set([...pairPicks, ...(rule.requiredAbilities ?? [])])]
}

function legacyPairResults(
  rule: PairRule,
  sourceAbilityName: string,
  sourceMechanic: InnateAbilityMechanic,
  draftedAbilityNames: readonly string[],
  ownedUpgrades?: readonly UpgradeKind[],
) {
  const listenerAbilityName = rule.reactorAbilityNames[0]
  const candidateNames = [
    ...new Set([listenerAbilityName, sourceAbilityName, ...(rule.requiredAbilities ?? [])]),
  ]
  const candidates = candidateNames.map((abilityName) => ({
    abilityName,
    displayName: abilityName,
    mechanics:
      abilityName === sourceAbilityName
        ? [sourceMechanic]
        : getInnateAbilityMechanics(abilityName),
  }))
  return evaluateAbilityInteractions({
    candidates,
    rules: [rule],
    draftedAbilityNames,
    ...(ownedUpgrades !== undefined ? { ownedUpgrades } : {}),
  }).filter(
    (match) =>
      match.ruleId === rule.id &&
      match.sourceAbilityName === sourceAbilityName &&
      match.candidateAbilityName === listenerAbilityName,
  )
}

function canonicalPairMatches(
  rule: PairRule,
  sourceAbilityName: string,
  sourceMechanic: InnateAbilityMechanic,
  draftedAbilityNames: readonly string[],
) {
  const listenerAbilityName = rule.reactorAbilityNames[0]
  const sourceDrafted = draftedAbilityNames.includes(sourceAbilityName)
  const listenerDrafted = draftedAbilityNames.includes(listenerAbilityName)
  const sourceFacts = bindFacts(sourceAbilityName, [sourceMechanic])
  const listenerFacts = adaptAbilityInteractionRule(rule).map((fact) => ({
    fact,
    ownerSide: 'friendly' as const,
  }))

  const draftedFacts = sourceDrafted
    ? sourceFacts
    : listenerDrafted
      ? listenerFacts
      : []
  const candidateFacts = sourceDrafted
    ? listenerFacts
    : listenerDrafted
      ? sourceFacts
      : [...sourceFacts, ...listenerFacts]

  const composition = composeMechanicPlans({
    draftedFacts,
    candidateFacts,
    draftedAbilityNames,
    patch: '7.42a',
  })
  return composition.plans.flatMap((plan) =>
    plan.matches.filter(
      (match) =>
        match.kind === 'event_reaction' &&
        match.sourceAbilityName === sourceAbilityName &&
        match.candidateAbilityName === listenerAbilityName,
    ),
  )
}

function projectedCanonicalResults(
  rule: PairRule,
  matches: ReturnType<typeof canonicalPairMatches>,
  sourceAbilityName: string,
  draftedAbilityNames: readonly string[],
  ownedUpgrades?: readonly UpgradeKind[],
) {
  const listenerAbilityName = rule.reactorAbilityNames[0]
  return projectCanonicalAbilityInteractionResults({
    rule,
    matches,
    draftedAbilityNames,
    ...(ownedUpgrades !== undefined ? { ownedUpgrades } : {}),
    displayNameByAbilityName: {
      [sourceAbilityName]: sourceAbilityName,
      [listenerAbilityName]: listenerAbilityName,
    },
  })
}

describe('Batrider/Jakiro pair parity matrix', () => {
  it('compares every reviewed damage fact against both listeners in every feasible draft state', () => {
    let verifiedCaseCount = 0

    for (const rule of ABILITY_INTERACTION_RULES) {
      const listenerAbilityName = rule.reactorAbilityNames[0]
      for (const { abilityName: sourceAbilityName, mechanic } of reviewedDamageRecords) {
        if (sourceAbilityName === listenerAbilityName) continue

        for (const state of draftStates) {
          // Jakiro's Liquid Fire is both a damage source and a required unlock.
          // A listener-only state without drafting that source cannot satisfy the rule.
          if (
            state === 'listener_only' &&
            rule.requiredAbilities?.includes(sourceAbilityName)
          ) {
            continue
          }

          const draftedAbilityNames = draftedNamesForState(rule, sourceAbilityName, state)
          const legacy = legacyPairResults(
            rule,
            sourceAbilityName,
            mechanic,
            draftedAbilityNames,
          )
          const canonical = canonicalPairMatches(
            rule,
            sourceAbilityName,
            mechanic,
            draftedAbilityNames,
          )
          const projected = projectedCanonicalResults(
            rule,
            canonical,
            sourceAbilityName,
            draftedAbilityNames,
          )

          expect(
            projected,
            rule.id + ' / ' + sourceAbilityName + ' / ' + state,
          ).toEqual(legacy.map(normalizeLegacyAbilityInteractionResult))
          verifiedCaseCount += 1
        }
      }
    }

    expect(reviewedDamageRecords).toHaveLength(13)
    // 13 Batrider source facts × 4 states, plus 12 Jakiro source facts × 4
    // states, less the impossible listener-only case where Liquid Fire itself
    // is the required companion and source.
    expect(verifiedCaseCount).toBe(99)
  })


  it('compares upgrade readiness for unknown, missing and owned inventory snapshots across draft states', () => {
    const inventoryStates: {
      label: string
      ownedUpgrades: readonly UpgradeKind[] | undefined
    }[] = [
      { label: 'inventory not supplied', ownedUpgrades: undefined },
      { label: 'known empty inventory', ownedUpgrades: [] },
      { label: 'Scepter only', ownedUpgrades: ['scepter'] },
      { label: 'Shard owned', ownedUpgrades: ['shard'] },
    ]
    let verifiedCaseCount = 0

    for (const rule of ABILITY_INTERACTION_RULES) {
      for (const inventory of inventoryStates) {
        for (const state of draftStates) {
          const sourceAbilityName = 'inventory_source_' + rule.id
          const draftedAbilityNames = draftedNamesForState(rule, sourceAbilityName, state)
          const legacy = legacyPairResults(
            rule,
            sourceAbilityName,
            eligibleDamage,
            draftedAbilityNames,
            inventory.ownedUpgrades,
          )
          const canonical = canonicalPairMatches(
            rule,
            sourceAbilityName,
            eligibleDamage,
            draftedAbilityNames,
          )
          const projected = projectedCanonicalResults(
            rule,
            canonical,
            sourceAbilityName,
            draftedAbilityNames,
            inventory.ownedUpgrades,
          )

          expect(
            projected,
            rule.id + ' / ' + inventory.label + ' / ' + state,
          ).toEqual(legacy.map(normalizeLegacyAbilityInteractionResult))
          expect(projected).toHaveLength(
            state === 'neither_drafted' ? 0 : state === 'both_drafted' ? 2 : 1,
          )

          const expectedReadiness =
            rule.requiredUpgrade === undefined || inventory.ownedUpgrades === undefined
              ? undefined
              : inventory.ownedUpgrades.includes(rule.requiredUpgrade)
                ? 'available'
                : 'missing'
          for (const result of projected) {
            expect(result.conditional).toBe(true)
            expect(result.draftReady).toBe(
              rule.requiredUpgrade === undefined || expectedReadiness === 'available',
            )
            if (expectedReadiness) {
              expect(result.upgradeReadiness).toBe(expectedReadiness)
            } else {
              expect(result).not.toHaveProperty('upgradeReadiness')
            }
          }
          verifiedCaseCount += 1
        }
      }
    }

    expect(verifiedCaseCount).toBe(32)
  })

  it('covers every damage mechanism explicitly accepted by both pair rules', () => {
    const mechanisms = [...new Set(ABILITY_INTERACTION_RULES.flatMap((rule) => rule.sourceDamageMechanisms))]

    expect(mechanisms.sort()).toEqual(['attack_modifier', 'conditional', 'direct', 'periodic'])

    for (const rule of ABILITY_INTERACTION_RULES) {
      for (const mechanism of rule.sourceDamageMechanisms) {
        const sourceAbilityName = 'matrix_source_' + rule.id + '_' + mechanism
        const sourceMechanic: InnateAbilityMechanic = {
          ...eligibleDamage,
          damageMechanism: mechanism,
        }

        for (const state of ['source_only', 'listener_only', 'both_drafted'] as const) {
          const draftedAbilityNames = draftedNamesForState(rule, sourceAbilityName, state)
          const legacy = legacyPairResults(
            rule,
            sourceAbilityName,
            sourceMechanic,
            draftedAbilityNames,
          )
          const canonical = canonicalPairMatches(
            rule,
            sourceAbilityName,
            sourceMechanic,
            draftedAbilityNames,
          )
          const projected = projectedCanonicalResults(
            rule,
            canonical,
            sourceAbilityName,
            draftedAbilityNames,
          )

          expect(legacy, rule.id + ' / ' + mechanism + ' / ' + state).toHaveLength(
            state === 'both_drafted' ? 2 : 1,
          )
          expect(projected, rule.id + ' / ' + mechanism + ' / ' + state).toEqual(
            legacy.map(normalizeLegacyAbilityInteractionResult),
          )
        }
      }
    }
  })

  it('rejects source trigger, target-team and attribution variants rejected by legacy', () => {
    const invalidVariants: Array<{ label: string; mechanic: InnateAbilityMechanic }> = [
      {
        label: 'ability-cast trigger',
        mechanic: { ...eligibleDamage, trigger: 'cast' },
      },
      {
        label: 'ally-or-enemy target scope',
        mechanic: { ...eligibleDamage, targetTeam: 'ally_or_enemy' },
      },
      {
        label: 'environment-attributed damage',
        mechanic: { ...eligibleDamage, damageAttribution: 'environment' },
      },
    ]

    for (const rule of ABILITY_INTERACTION_RULES) {
      for (const variant of invalidVariants) {
        const sourceAbilityName = 'invalid_source_' + rule.id + '_' + variant.label.replaceAll(' ', '_')
        const draftedAbilityNames = draftedNamesForState(rule, sourceAbilityName, 'source_only')
        const legacy = legacyPairResults(
          rule,
          sourceAbilityName,
          variant.mechanic,
          draftedAbilityNames,
        )
        const canonical = canonicalPairMatches(
          rule,
          sourceAbilityName,
          variant.mechanic,
          draftedAbilityNames,
        )

        expect(legacy, 'legacy rejects ' + rule.id + ' / ' + variant.label).toEqual([])
        expect(canonical, 'canonical rejects ' + rule.id + ' / ' + variant.label).toEqual([])
      }
    }
  })

  it('does not cross actor ownership for ability-owner damage reactions', () => {
    const rule = ABILITY_INTERACTION_RULES[0]
    const listenerAbilityName = rule.reactorAbilityNames[0]
    const requiredNames = rule.requiredAbilities ?? []
    const listenerFacts = adaptAbilityInteractionRule(rule).map((fact) => ({
      fact,
      ownerSide: 'friendly' as const,
      ownerId: 'player-self',
      ownerRole: 'self' as const,
    }))
    const teammateSource = bindFacts('teammate_damage', [eligibleDamage], 'friendly', {
      ownerId: 'player-teammate',
      ownerRole: 'teammate',
    })
    const mismatchedOwner = matchMechanicFactInteractions({
      sourceFacts: teammateSource,
      candidateFacts: listenerFacts,
      draftedAbilityNames: [listenerAbilityName, ...requiredNames],
      patch: '7.42a',
    })
    expect(mismatchedOwner.filter((match) => match.kind === 'event_reaction')).toEqual([])

    const selfSource = bindFacts('self_damage', [eligibleDamage], 'friendly', {
      ownerId: 'player-self',
      ownerRole: 'self',
    })
    const selfCandidateListener = adaptAbilityInteractionRule(rule).map((fact) => ({
      fact,
      ownerSide: 'friendly' as const,
      ownerId: 'player-self',
      ownerRole: 'candidate' as const,
    }))
    const sameOwner = matchMechanicFactInteractions({
      sourceFacts: selfSource,
      candidateFacts: selfCandidateListener,
      draftedAbilityNames: [listenerAbilityName, ...requiredNames],
      patch: '7.42a',
    })
    expect(sameOwner.filter((match) => match.kind === 'event_reaction')).toHaveLength(1)
  })
})

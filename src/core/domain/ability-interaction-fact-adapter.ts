import type { AbilityInteractionRule } from './ability-interaction-engine'
import type {
  MechanicCondition,
  MechanicEffect,
  MechanicEvidenceSourceType,
  MechanicalFact,
} from './mechanic-fact-model'

function sourceTypeForUrl(url: string): MechanicEvidenceSourceType {
  if (/dota2\.com|valvesoftware\.com|github\.com\/ValveSoftware/i.test(url)) {
    return 'official_game_data'
  }
  if (/liquipedia\.net|dotafire\.com|dotabuff\.com/i.test(url)) {
    return 'secondary_reference'
  }
  if (/reddit\.com|steamcommunity\.com|youtube\.com/i.test(url)) {
    return 'community_report'
  }
  return 'internal_note'
}

function extractEvidenceSources(evidence: string) {
  const urls = [...evidence.matchAll(/https?:\/\/[^\s)]+/g)]
    .map((match) => match[0].replace(/[.,]+$/, ''))
    .filter((url, index, values) => values.indexOf(url) === index)

  return urls.length > 0
    ? urls.map((url) => ({
        url,
        sourceType: sourceTypeForUrl(url),
        notes: evidence,
      }))
    : [{ sourceType: 'internal_note' as const, notes: evidence }]
}

function buildProcEffects(rule: AbilityInteractionRule): MechanicEffect[] {
  const effects: MechanicEffect[] = []

  if (rule.procDamagePerEventByLevel) {
    effects.push({
      kind: 'other',
      magnitude: {
        valuesByLevel: rule.procDamagePerEventByLevel,
        unit: 'damage',
        operation: 'add',
      },
      notes:
        'Additional proc damage per eligible damage event. The legacy rule does not specify the proc damage type.',
    })
  }

  if (rule.procDamagePerStackByLevel) {
    effects.push({
      kind: 'other',
      magnitude: {
        valuesByLevel: rule.procDamagePerStackByLevel,
        unit: 'damage',
        operation: 'add',
        perStack: true,
        ...(rule.maxStacks !== undefined ? { maximumStacks: rule.maxStacks } : {}),
      },
      notes:
        'Additional proc damage per active stack. The legacy rule does not specify the proc damage type.',
    })
  }

  if (effects.length === 0) {
    effects.push({
      kind: 'other',
      notes: 'Reactive damage proc; numeric output is not specified in the legacy rule.',
    })
  }

  return effects
}

/**
 * Converts a name-based legacy reactive pair rule into one canonical listener
 * fact per accepted source damage mechanism. The rule remains independently
 * active in the legacy engine until parity is complete.
 */
export function adaptAbilityInteractionRule(rule: AbilityInteractionRule): MechanicalFact[] {
  if (rule.sourceDamageMechanisms.length === 0 || rule.sourceTargetTeams.length === 0) {
    throw new RangeError(`Interaction rule "${rule.id}" requires damage mechanisms and target teams.`)
  }
  if (rule.targetDebuffRequired && (rule.targetStatusIdsRequired?.length ?? 0) === 0) {
    throw new RangeError(
      `Interaction rule "${rule.id}" requires an exact target status when targetDebuffRequired is true.`,
    )
  }

  const evidenceSources = extractEvidenceSources(rule.evidence)
  const evidenceState =
    evidenceSources.some(
      (source) =>
        source.sourceType === 'official_game_data' || source.sourceType === 'secondary_reference',
    ) && rule.verifiedPatch.length > 0
      ? 'verified'
      : 'reviewed'
  const facts: MechanicalFact[] = []

  for (const reactorAbilityName of rule.reactorAbilityNames) {
    for (const damageMechanism of rule.sourceDamageMechanisms) {
      const conditions: MechanicCondition[] = [
        ...(rule.requiredAbilities ?? []).map((abilityName) => ({
          kind: 'ability' as const,
          abilityName,
          state: 'required' as const,
        })),
        ...(rule.requiredUpgrade
          ? [
              {
                kind: 'upgrade' as const,
                upgrade: rule.requiredUpgrade,
                state: 'required' as const,
              },
            ]
          : []),
      ]

      facts.push({
        id: `${rule.id}:${reactorAbilityName}:${damageMechanism}`,
        source: { kind: 'ability', name: reactorAbilityName },
        patch: { verifiedFrom: rule.verifiedPatch },
        abilityDraftAvailability: 'available',
        trigger: {
          event: rule.sourceTrigger,
          sourceAttribution: rule.sourceDamageAttribution,
          damageEventFilter: {
            sourceAttribution: rule.sourceDamageAttribution,
            damageMechanisms: [damageMechanism],
            targetTeams: rule.sourceTargetTeams,
            ...(rule.targetStatusIdsRequired?.length
              ? { requiredTargetStatusIds: rule.targetStatusIdsRequired }
              : {}),
            ...(rule.requiredAbilities?.length
              ? { requiredDraftedAbilityNames: rule.requiredAbilities }
              : {}),
            ...(rule.excludedSourceAbilityNames?.length
              ? { excludedSourceAbilityNames: rule.excludedSourceAbilityNames }
              : {}),
            ...(rule.excludedDamageProperties?.length
              ? { excludedDamageProperties: rule.excludedDamageProperties }
              : {}),
          },
        },
        effects: buildProcEffects(rule),
        ...(conditions.length > 0 ? { conditions } : {}),
        notes: [
          `Adapted from legacy interaction rule "${rule.id}".`,
          rule.reason,
        ].join(' '),
        evidence: {
          state: evidenceState,
          confidence: evidenceState === 'verified' ? 'high' : 'unknown',
          sources: evidenceSources,
        },
      })
    }
  }

  return facts
}

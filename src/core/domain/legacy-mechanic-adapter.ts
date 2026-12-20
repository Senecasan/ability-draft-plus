import type { AbilityStatusFact } from './ability-effect-model'
import { getInnateAbilityMechanicMatchKey } from './innate-engine'
import type {
  MechanicCondition,
  MechanicEffect,
  MechanicEffectKind,
  MechanicEventType,
  MechanicFactSource,
  MechanicRelationship,
  MechanicSourceKind,
  MechanicUnitOwnership,
  MechanicUnitType,
  MechanicalFact,
} from './mechanic-fact-model'
import type {
  AbilityMechanicEffect,
  AbilityMechanicKind,
  AbilityMechanicTrigger,
  InnateAbilityMechanic,
} from './innate-ability-mechanics'

const TRIGGER_MAP: Record<AbilityMechanicTrigger, MechanicEventType> = {
  cast: 'ability_cast',
  attack: 'attack_landed',
  on_hit: 'on_hit_proc',
  on_death: 'unit_died',
  damage_taken: 'damage_received',
  damage_dealt: 'damage_dealt',
  status_applied: 'status_applied',
  status_removed: 'status_removed',
  status_expired: 'status_expired',
  unit_created: 'unit_created',
  unit_killed: 'unit_died',
  attack_landed: 'attack_landed',
  attack_missed: 'attack_missed',
  incoming_attack_counted: 'incoming_attack_counted',
  cast_interrupted: 'ability_cast_interrupted',
  channel_interrupted: 'channel_interrupted',
  resource_gained: 'resource_gained',
  resource_spent: 'resource_spent',
  cooldown_reset: 'cooldown_reset',
  aura_tick: 'aura_tick',
  channel_tick: 'channel_tick',
  channel_complete: 'channel_completed',
  crossing_wall: 'unit_crossed_terrain',
}

const EFFECT_MAP: Partial<Record<AbilityMechanicEffect, MechanicEffectKind>> = {
  movement_speed: 'movement_speed',
  attack_speed: 'attack_speed',
  critical_strike: 'critical_strike',
  attack_damage: 'attack_damage',
  attack_range: 'attack_range',
  lifesteal: 'lifesteal',
  spell_amplification: 'spell_amplification',
  damage_amplification: 'damage_amplification',
  survivability: 'survivability',
  cooldown_reduction: 'cooldown_interaction',
  heal: 'heal',
  barrier: 'shield',
  displacement: 'forced_movement',
  resource_gain: 'resource_change',
  resource_drain: 'resource_change',
  vision: 'vision',
}

function sourceKind(kind: AbilityMechanicKind): MechanicSourceKind {
  return kind === 'ability_grant' ? 'ability_grant' : 'ability'
}

function effectKind(kind: AbilityMechanicKind): MechanicEffectKind | null {
  switch (kind) {
    case 'damage':
      return 'damage'
    case 'illusion':
    case 'summon':
    case 'clone':
      return 'unit_creation'
    case 'attack_modifier':
      return 'attack_modifier'
    case 'aura':
      return 'aura'
    case 'buff':
    case 'debuff':
      return 'other'
    case 'heal':
      return 'heal'
    case 'shield':
      return 'shield'
    case 'dispel':
      return 'dispel'
    case 'reposition':
      return 'reposition'
    case 'projectile':
      return 'projectile'
    case 'channel':
      return 'channel'
    case 'transformation':
      return 'transformation'
    case 'ability_grant':
      return 'ability_grant'
    case 'ability_dependency':
      return null
    case 'resource_interaction':
      return 'resource_change'
    case 'cooldown_interaction':
      return 'cooldown_interaction'
    default:
      return 'other'
  }
}

/**
 * Preserve ownership only when the legacy unit class states it explicitly.
 * Generic illusions and other ambiguous units remain unknown.
 */
function ownershipForUnitType(unitType: MechanicUnitType): MechanicUnitOwnership | undefined {
  switch (unitType) {
    case 'hero_illusion':
    case 'strong_illusion':
    case 'hero_clone':
    case 'controlled_summon':
    case 'controlled_creep':
    case 'familiar':
      return 'caster_controlled'
    case 'neutral_creep':
      return 'neutral'
    default:
      return undefined
  }
}

function statusTarget(status: AbilityStatusFact) {
  return {
    ...(status.targetTeam ? { team: status.targetTeam } : {}),
    ...(status.targetScope ? { scope: status.targetScope } : {}),
  }
}

function sourceTypeFromEvidence(evidence: string): MechanicFactSource['sourceType'] {
  if (/dota2\.com|valvesoftware|npc_abilities/i.test(evidence)) return 'official_game_data'
  if (/liquipedia|dota2\.fandom|dota2wiki/i.test(evidence)) return 'secondary_reference'
  if (/reddit|steamcommunity|youtube/i.test(evidence)) return 'community_report'
  if (/replay|match id|private lobby|reproduced/i.test(evidence)) return 'reproduced_test'
  if (/windrun|dotabuff|opendota|stratz/i.test(evidence)) return 'statistical_observation'
  return 'internal_note'
}

/**
 * Loss-aware adapter from the current curated ability mechanic index into the
 * canonical fact contract. Any legacy field without an equivalent is omitted;
 * it is never filled with an inferred default.
 */
export function adaptLegacyAbilityMechanics(
  abilityName: string,
  mechanics: readonly InnateAbilityMechanic[],
): MechanicalFact[] {
  return mechanics.map((mechanic, index) => {
    const conditions: MechanicCondition[] = []
    for (const ability of mechanic.requiredAbilities ?? []) {
      conditions.push({ kind: 'ability', abilityName: ability, state: 'required' })
    }
    if (mechanic.requiredHeroModel) {
      conditions.push({
        kind: 'hero_model',
        heroName: mechanic.requiredHeroModel,
        state: 'required',
      })
    }
    if (
      mechanic.modelRestrictedBehavior &&
      mechanic.modelRestrictedBehavior.requiredHeroModel !== mechanic.requiredHeroModel
    ) {
      conditions.push({
        kind: 'hero_model',
        heroName: mechanic.modelRestrictedBehavior.requiredHeroModel,
        state: 'required',
      })
    }
    if (mechanic.upgrade) {
      conditions.push({ kind: 'upgrade', upgrade: mechanic.upgrade, state: 'required' })
    }

    const relationships: MechanicRelationship[] = [
      ...(mechanic.requiredAbilities ?? []).map((requiredAbility) => ({
        kind: 'requires' as const,
        targetAbilityName: requiredAbility,
      })),
      ...(mechanic.cooldownResetExclusions ?? []).map((targetAbilityName) => ({
        kind: 'excludes_reset' as const,
        targetAbilityName,
      })),
      ...(mechanic.targetStatusInteractions ?? []).map((interaction) => ({
        kind:
          interaction.relationship === 'requires'
            ? ('requires' as const)
            : ('benefits_from' as const),
        ...(interaction.statusId ? { targetStatusId: interaction.statusId } : {}),
        ...(interaction.statusType ? { targetStatusType: interaction.statusType } : {}),
        ...(interaction.statusFamily ? { targetStatusFamily: interaction.statusFamily } : {}),
        ...(interaction.disposition ? { targetStatusDisposition: interaction.disposition } : {}),
        ...(interaction.targetTeam ? { targetStatusTeam: interaction.targetTeam } : {}),
      })),
    ]

    const legacyTarget = {
      ...(mechanic.targetTeam ? { team: mechanic.targetTeam } : {}),
      ...(mechanic.affectedUnitTypes?.length ? { unitTypes: mechanic.affectedUnitTypes } : {}),
    }
    const hasLegacyTarget = Object.keys(legacyTarget).length > 0
    const effects: MechanicEffect[] = []
    const mappedKind = effectKind(mechanic.kind)

    if (mappedKind === 'damage') {
      if (mechanic.damageType && mechanic.damageMechanism) {
        effects.push({
          kind: 'damage',
          damage: {
            type: mechanic.damageType,
            mechanism: mechanic.damageMechanism,
            attribution: mechanic.damageAttribution ?? 'unknown',
            ...(mechanic.targetTeam ? { targetTeam: mechanic.targetTeam } : {}),
            ...(mechanic.damageEventProperties
              ? { properties: mechanic.damageEventProperties }
              : {}),
          },
          ...(hasLegacyTarget ? { target: legacyTarget } : {}),
        })
      } else {
        effects.push({
          kind: 'other',
          notes: 'Legacy damage mechanic has no complete typed damage descriptor.',
          ...(hasLegacyTarget ? { target: legacyTarget } : {}),
        })
      }
    } else if (mappedKind === 'unit_creation') {
      const unitType: MechanicUnitType | undefined =
        mechanic.unitType ??
        (mechanic.kind === 'illusion'
          ? mechanic.strong === true
            ? 'strong_illusion'
            : mechanic.strong === false
              ? 'hero_illusion'
              : 'illusion'
          : undefined)
      if (unitType) {
        const unitOwnership = mechanic.unitOwnership ?? ownershipForUnitType(unitType)
        effects.push({
          kind: 'unit_creation',
          unitCreation: {
            unitType,
            ...(unitOwnership ? { ownership: unitOwnership } : {}),
            ...(mechanic.copySource ? { copySource: mechanic.copySource } : {}),
            ...(mechanic.strong !== undefined ? { strong: mechanic.strong } : {}),
          },
          ...(hasLegacyTarget ? { target: legacyTarget } : {}),
        })
      } else {
        effects.push({
          kind: 'other',
          notes: 'Legacy unit-creation mechanic does not identify the created unit type.',
          ...(hasLegacyTarget ? { target: legacyTarget } : {}),
        })
      }
    } else if (mappedKind === 'other') {
      effects.push({
        kind: 'other',
        ...(mechanic.effects?.length
          ? { notes: `Legacy effect group: ${mechanic.effects.join(', ')}` }
          : { notes: `Legacy ${mechanic.kind} fact has no more specific typed output.` }),
        ...(hasLegacyTarget ? { target: legacyTarget } : {}),
      })
    } else if (
      mappedKind !== null &&
      mechanic.kind !== 'dispel' &&
      (mechanic.kind !== 'resource_interaction' || !mechanic.resourceName)
    ) {
      effects.push({
        kind: mappedKind,
        ...(mechanic.kind === 'transformation' &&
        mechanic.transformationId &&
        mechanic.transformationState
          ? {
              transformation: {
                id: mechanic.transformationId,
                state: mechanic.transformationState,
              },
            }
          : {}),
        ...(hasLegacyTarget ? { target: legacyTarget } : {}),
        ...(mechanic.kind === 'transformation' &&
        (!mechanic.transformationId || !mechanic.transformationState)
          ? {
              notes:
                'Legacy transformation has no explicit target state; direction remains unknown.',
            }
          : {}),
      })
    }

    for (const effect of mechanic.effects ?? []) {
      if (effect === 'cleanse' || effect === 'purge') {
        effects.push({
          kind: 'dispel',
          dispel: { strength: 'unknown' },
          notes: `Legacy ${effect} effect does not specify dispel strength.`,
          ...(hasLegacyTarget ? { target: legacyTarget } : {}),
        })
        continue
      }
      const mappedEffect = EFFECT_MAP[effect]
      effects.push({
        kind: mappedEffect ?? 'other',
        ...(!mappedEffect
          ? { notes: `Legacy effect label: ${effect}; not promoted to a specific mechanic.` }
          : {}),
        ...(hasLegacyTarget ? { target: legacyTarget } : {}),
      })
    }

    for (const status of mechanic.statusEffects ?? []) {
      effects.push({
        kind: 'status',
        status,
        target: statusTarget(status),
      })
    }

    if (mechanic.resourceName) {
      effects.push({
        kind: 'resource_change',
        resourceName: mechanic.resourceName,
        ...(mechanic.resourceOperation ? { resourceOperation: mechanic.resourceOperation } : {}),
      })
    }
    if (mechanic.kind === 'dispel') {
      effects.push({
        kind: 'dispel',
        dispel: { strength: mechanic.dispelStrength ?? 'unknown' },
        ...(hasLegacyTarget ? { target: legacyTarget } : {}),
      })
    }
    if (mechanic.kind === 'ability_grant' && mechanic.variantAbilityName) {
      effects.push({ kind: 'ability_grant', abilityName: mechanic.variantAbilityName })
    }

    const evidenceText = mechanic.evidence.trim()
    const sourceUrl = evidenceText.match(/https?:\/\/[^\s)]+/)?.[0]
    const evidenceSourceType = sourceTypeFromEvidence(evidenceText)
    const evidenceSource: MechanicFactSource = {
      sourceType: evidenceSourceType,
      ...(sourceUrl ? { url: sourceUrl.replace(/[.,]+$/, '') } : {}),
      notes: evidenceText,
    }
    const patchAndEvidencePresent = mechanic.verifiedPatch.length > 0 && evidenceText.length > 0
    const evidenceState =
      !patchAndEvidencePresent ||
      evidenceSourceType === 'community_report' ||
      evidenceSourceType === 'statistical_observation'
        ? 'discovered'
        : evidenceSourceType === 'internal_note'
          ? 'reviewed'
          : 'verified'

    return {
      id: `${abilityName}:${index}:${mechanic.kind}`,
      source: {
        kind: sourceKind(mechanic.kind),
        name: abilityName,
        ...(mechanic.variantAbilityName ? { variantId: mechanic.variantAbilityName } : {}),
      },
      legacyKind: mechanic.kind,
      legacyTrigger: mechanic.trigger,
      ...(mechanic.unitType ? { legacyUnitType: mechanic.unitType } : {}),
      ...(mechanic.variantDisplayName
        ? { legacyVariantDisplayName: mechanic.variantDisplayName }
        : {}),
      ...(mechanic.requiredHeroModel
        ? { legacyRequiredHeroModel: mechanic.requiredHeroModel }
        : {}),
      ...(mechanic.strong !== undefined ? { legacyStrong: mechanic.strong } : {}),
      ...(mechanic.copySource ? { legacyCopySource: mechanic.copySource } : {}),
      ...(mechanic.targetTeam ? { legacyTargetTeam: mechanic.targetTeam } : {}),
      ...(mechanic.resourceName ? { legacyResourceName: mechanic.resourceName } : {}),
      ...(mechanic.resourceOperation
        ? { legacyResourceOperation: mechanic.resourceOperation }
        : {}),
      ...(mechanic.triggersOnCastEffect !== undefined
        ? { legacyTriggersOnCastEffect: mechanic.triggersOnCastEffect }
        : {}),
      ...(mechanic.damageType ? { legacyDamageType: mechanic.damageType } : {}),
      ...(mechanic.damageMechanism ? { legacyDamageMechanism: mechanic.damageMechanism } : {}),
      ...(mechanic.upgrade ? { legacyUpgrade: mechanic.upgrade } : {}),
      ...(mechanic.variantAbilityName
        ? { legacyVariantAbilityName: mechanic.variantAbilityName }
        : {}),
      ...(mechanic.requiredAbilities
        ? { legacyRequiredAbilities: [...mechanic.requiredAbilities] }
        : {}),
      ...(mechanic.damageTickIntervalSeconds !== undefined
        ? { legacyDamageTickIntervalSeconds: mechanic.damageTickIntervalSeconds }
        : {}),
      ...(mechanic.damageTickCountByLevel
        ? { legacyDamageTickCountByLevel: [...mechanic.damageTickCountByLevel] }
        : {}),
      legacySelectorIdentity: getInnateAbilityMechanicMatchKey(mechanic),
      patch: { verifiedFrom: mechanic.verifiedPatch },
      abilityDraftAvailability:
        mechanic.availableInAbilityDraft === false
          ? 'unavailable'
          : mechanic.availableInAbilityDraft === true
            ? 'available'
            : 'unknown',
      trigger: {
        event: TRIGGER_MAP[mechanic.trigger],
        ...(mechanic.damageAttribution ? { sourceAttribution: mechanic.damageAttribution } : {}),
        ...(mechanic.damageType && mechanic.damageMechanism
          ? {
              damage: {
                type: mechanic.damageType,
                mechanism: mechanic.damageMechanism,
                attribution: mechanic.damageAttribution ?? 'unknown',
                ...(mechanic.targetTeam ? { targetTeam: mechanic.targetTeam } : {}),
                ...(mechanic.damageEventProperties
                  ? { properties: mechanic.damageEventProperties }
                  : {}),
              },
            }
          : {}),
        ...(mechanic.triggersOnCastEffect !== undefined
          ? { triggersOnCastEffect: mechanic.triggersOnCastEffect }
          : {}),
        ...(mechanic.damageTickIntervalSeconds !== undefined
          ? { damageTickIntervalSeconds: mechanic.damageTickIntervalSeconds }
          : {}),
        ...(mechanic.damageTickFirstIntervalSeconds !== undefined
          ? { damageTickFirstIntervalSeconds: mechanic.damageTickFirstIntervalSeconds }
          : {}),
        ...(mechanic.damageTickCountByLevel
          ? { damageTickCountByLevel: mechanic.damageTickCountByLevel }
          : {}),
        ...(mechanic.eventCounters?.length
          ? {
              eventCounters: mechanic.eventCounters.map((counter) => ({
                events: counter.events.map((event) => ({
                  event: TRIGGER_MAP[event.event],
                  ...(event.sourceAttribution
                    ? { sourceAttribution: event.sourceAttribution }
                    : {}),
                  ...(event.countedMissReasons
                    ? { countedMissReasons: event.countedMissReasons }
                    : {}),
                  ...(event.requiredUpgrade ? { requiredUpgrade: event.requiredUpgrade } : {}),
                })),
                ...(counter.requiredCountByLevel
                  ? { requiredCountByLevel: counter.requiredCountByLevel }
                  : {}),
                ...(counter.resetsAfterTrigger !== undefined
                  ? { resetsAfterTrigger: counter.resetsAfterTrigger }
                  : {}),
              })),
            }
          : {}),
      },
      ...(hasLegacyTarget ? { target: legacyTarget } : {}),
      effects,
      ...(conditions.length > 0 ? { conditions } : {}),
      ...(relationships.length > 0 ? { relationships } : {}),
      ...((mechanic.kind === 'ability_dependency' && relationships.length === 0) ||
      mechanic.modelRestrictedBehavior
        ? {
            notes: [
              mechanic.kind === 'ability_dependency' && relationships.length === 0
                ? 'Legacy record identifies an ability dependency but does not ' +
                  'identify the required ability.'
                : '',
              mechanic.modelRestrictedBehavior?.description ?? '',
            ]
              .filter(Boolean)
              .join(' '),
          }
        : {}),
      evidence: {
        state: evidenceState,
        confidence:
          evidenceState === 'verified'
            ? 'high'
            : evidenceSourceType === 'community_report'
              ? 'low'
              : 'unknown',
        sources: [evidenceSource],
      },
    }
  })
}

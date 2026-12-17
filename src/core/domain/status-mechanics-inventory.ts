// @DEV-GUIDE: Flatten curated status producers, exact consumers and dispel sources without
// converting omitted fields into explicit unknowns or inferring unrecorded relationships.

import type {
  AbilityDebuffImmunityInteraction,
  AbilityDispelClass,
  AbilityStatusFact,
  AbilityStatusTargetScope,
  AbilityStatusTargetTeam,
  AbilityTargetStatusInteraction,
} from './ability-effect-model'
import { INNATE_ABILITY_MECHANICS, type InnateAbilityMechanic } from './innate-ability-mechanics'

type Omitted<T> = T | 'omitted'

export interface StatusMechanicsInventoryRecord {
  abilityName: string
  sourceFactIndex: number
  sourceFactKind: InnateAbilityMechanic['kind']
  sourceTrigger: InnateAbilityMechanic['trigger']
  verifiedPatch: string
  evidence: string
  statusIndex: number
  status: AbilityStatusFact
  /** The status-level field, before any ability-fact fallback is considered. */
  statusTargetTeam: Omitted<AbilityStatusTargetTeam>
  /** The parent mechanic field, retained separately from the status-level field. */
  mechanicTargetTeam: Omitted<AbilityStatusTargetTeam>
  /** Status target team wins; a missing status and mechanic target stays unknown. */
  effectiveTargetTeam: AbilityStatusTargetTeam | 'unknown'
  targetScope: Omitted<AbilityStatusTargetScope>
  /** Explicit unknown and an omitted dispel field are deliberately distinct. */
  dispel: Omitted<AbilityDispelClass>
  debuffImmunity: Omitted<AbilityDebuffImmunityInteraction>
}

export interface StatusRelationshipInventoryRecord {
  abilityName: string
  sourceFactIndex: number
  sourceFactKind: InnateAbilityMechanic['kind']
  sourceTrigger: InnateAbilityMechanic['trigger']
  interactionIndex: number
  selectorKind: 'id' | 'type' | 'family'
  interaction: AbilityTargetStatusInteraction
}

export interface DispelMechanicInventoryRecord {
  abilityName: string
  sourceFactIndex: number
  sourceTrigger: InnateAbilityMechanic['trigger']
  targetTeam: Omitted<AbilityStatusTargetTeam>
  strength: 'basic' | 'strong' | 'omitted'
  verifiedPatch: string
  evidence: string
}

export interface StatusMechanicsInventory {
  statusBearingFactCount: number
  statusCount: number
  distinctStatusIdCount: number
  statuses: readonly StatusMechanicsInventoryRecord[]
  relationshipCount: number
  relationships: readonly StatusRelationshipInventoryRecord[]
  dispelFactCount: number
  dispelMechanics: readonly DispelMechanicInventoryRecord[]
}

function getSelectorKind(
  interaction: AbilityTargetStatusInteraction,
): StatusRelationshipInventoryRecord['selectorKind'] {
  if ('statusId' in interaction) return 'id'
  if ('statusType' in interaction) return 'type'
  return 'family'
}

/**
 * Builds a loss-aware, machine-readable view of the current status registry.
 * Fact/status indexes are zero-based and refer to their source arrays.
 */
export function buildStatusMechanicsInventory(): StatusMechanicsInventory {
  const sourceFacts = Object.entries(INNATE_ABILITY_MECHANICS).flatMap(
    ([abilityName, mechanics]) =>
      mechanics.map((mechanic, sourceFactIndex) => ({
        abilityName,
        mechanic,
        sourceFactIndex,
      })),
  )

  const statusFacts = sourceFacts.filter(
    ({ mechanic }) => (mechanic.statusEffects?.length ?? 0) > 0,
  )
  const statuses = statusFacts.flatMap(({ abilityName, mechanic, sourceFactIndex }) =>
    (mechanic.statusEffects ?? []).map((status, statusIndex) => ({
      abilityName,
      sourceFactIndex,
      sourceFactKind: mechanic.kind,
      sourceTrigger: mechanic.trigger,
      verifiedPatch: mechanic.verifiedPatch,
      evidence: mechanic.evidence,
      statusIndex,
      status,
      statusTargetTeam: status.targetTeam ?? ('omitted' as const),
      mechanicTargetTeam: mechanic.targetTeam ?? ('omitted' as const),
      effectiveTargetTeam: status.targetTeam ?? mechanic.targetTeam ?? ('unknown' as const),
      targetScope: status.targetScope ?? ('omitted' as const),
      dispel: status.dispel ?? ('omitted' as const),
      debuffImmunity: status.debuffImmunity ?? ('omitted' as const),
    })),
  )

  const relationships = sourceFacts.flatMap(({ abilityName, mechanic, sourceFactIndex }) =>
    (mechanic.targetStatusInteractions ?? []).map((interaction, interactionIndex) => ({
      abilityName,
      sourceFactIndex,
      sourceFactKind: mechanic.kind,
      sourceTrigger: mechanic.trigger,
      interactionIndex,
      selectorKind: getSelectorKind(interaction),
      interaction,
    })),
  )

  const dispelMechanics = sourceFacts.flatMap(
    ({ abilityName, mechanic, sourceFactIndex }) =>
      mechanic.kind === 'dispel'
        ? [
            {
              abilityName,
              sourceFactIndex,
              sourceTrigger: mechanic.trigger,
              targetTeam: mechanic.targetTeam ?? ('omitted' as const),
              strength: mechanic.dispelStrength ?? ('omitted' as const),
              verifiedPatch: mechanic.verifiedPatch,
              evidence: mechanic.evidence,
            },
          ]
        : [],
  )

  return {
    statusBearingFactCount: statusFacts.length,
    statusCount: statuses.length,
    distinctStatusIdCount: new Set(statuses.map(({ status }) => status.id)).size,
    statuses,
    relationshipCount: relationships.length,
    relationships,
    dispelFactCount: dispelMechanics.length,
    dispelMechanics,
  }
}

import type { ScanResult } from '@shared/types'
import type { AbilityDraftMechanicSnapshot } from './mechanic-snapshot-contract'
import { isUnidentifiedModel } from './hero-identification'
import type { IdentifiedHeroModel, MechanicFactsLookup } from './types'
import {
  composeMechanicPlansFromContext,
  normalizeMechanicDraftContext,
  type DraftContextActor,
  type DraftContextCollection,
  type DraftContextValue,
  type MechanicDraftContextPlanResult,
  type NormalizedMechanicDraftContext,
} from './mechanic-draft-context'
import { adaptLegacyAbilityMechanics } from './legacy-mechanic-adapter'
import type { MechanicalFact } from './mechanic-fact-model'
import type { ModelAssignment } from './model-pick-attribution'
import { getInnateAbilityMechanics } from './innate-ability-mechanics'

const DRAFT_SEAT_COUNT = 10

export interface BuildMechanicDraftContextInput {
  /** Accepted pick-slot snapshot after the scan processor's rescan merge/guard. */
  selectedAbilities: readonly ScanResult[]
  candidatePool: {
    standard: readonly ScanResult[]
    ultimates: readonly ScanResult[]
  }
  identifiedHeroModels: readonly IdentifiedHeroModel[]
  mySelectedSpotHeroOrder: number | null
  mySelectedModelDbHeroId: number | null
  mySelectedModelHeroOrder: number | null
  /** OCR-derived pool-tile to player-seat mapping; absent rows remain unknown. */
  modelAssignments?: readonly ModelAssignment[]
  /** Validated local-player source of truth from the accepted scan. */
  mechanicSnapshot?: AbilityDraftMechanicSnapshot
  facts?: MechanicFactsLookup
}

export interface RuntimeMechanicDraftContextCoverage {
  /** The built-in mechanic registry is a reviewed subset, not a complete dossier. */
  abilityFacts: 'legacy_curated_subset' | 'injected_with_legacy_fallback'
  /** Hero-model facts are only active when a canonical model-fact lookup is injected. */
  heroModelFacts: 'injected' | 'unavailable'
  patch: 'known' | 'unknown'
}

export interface RuntimeMechanicDraftContext {
  context: NormalizedMechanicDraftContext
  composition: MechanicDraftContextPlanResult
  coverage: RuntimeMechanicDraftContextCoverage
}

interface CollectionCoverage {
  state: 'known' | 'partial' | 'unknown'
  unknownCount?: number
}

function abilityFacts(
  abilityName: string,
  lookup: MechanicFactsLookup | undefined,
  cache: Map<string, readonly MechanicalFact[]>,
): readonly MechanicalFact[] {
  const cached = cache.get(abilityName)
  if (cached) return cached

  const supplied = lookup?.getAbilityFacts?.(abilityName)
  const facts = (
    supplied ?? adaptLegacyAbilityMechanics(abilityName, getInnateAbilityMechanics(abilityName))
  ).filter((fact) => fact.source.name === abilityName)

  cache.set(abilityName, facts)
  return facts
}

function resolveModelName(
  actorRole: 'self' | 'teammate' | 'opponent',
  playerIndex: number | null,
  input: BuildMechanicDraftContextInput,
): DraftContextValue<string | null> {
  if (actorRole === 'self' && input.mechanicSnapshot !== undefined) {
    const model = input.mechanicSnapshot.model
    if (
      model.recognition.state === 'recognized' &&
      model.modelHeroId.state === 'known' &&
      model.heroName.state === 'known'
    ) {
      if (
        input.mySelectedModelDbHeroId !== null &&
        model.modelHeroId.value !== input.mySelectedModelDbHeroId
      ) {
        return {
          state: 'unknown',
          reason: 'The typed model snapshot conflicts with the selected model identity.',
        }
      }
      return { state: 'known', value: model.heroName.value }
    }

    if (model.recognition.state === 'unknown') {
      return {
        state: 'unknown',
        reason: model.recognition.reason,
      }
    }
    if (
      model.recognition.state === 'recognized' ||
      (model.modelHeroId.state === 'known' && model.heroName.state === 'known')
    ) {
      return {
        state: 'unknown',
        reason: 'The typed model snapshot is incomplete despite its recognized state.',
      }
    }
    if (
      model.modelHeroId.state === 'known' &&
      input.mySelectedModelDbHeroId !== null &&
      model.modelHeroId.value !== input.mySelectedModelDbHeroId
    ) {
      return {
        state: 'unknown',
        reason: 'The typed model snapshot conflicts with the selected model identity.',
      }
    }
    // An ambiguous snapshot may be resolved by an explicit model selection
    // or a unique OCR seat assignment, but only when the player seat is known.
  }

  const assignments =
    playerIndex === null
      ? []
      : (input.modelAssignments ?? []).filter(
          (assignment) => assignment.playerIndex === playerIndex,
        )
  if (assignments.length > 1) {
    return {
      state: 'unknown',
      reason: 'Multiple model assignments claim the same player seat.',
    }
  }

  let model: IdentifiedHeroModel | undefined
  const assignment = assignments[0]
  if (assignment) {
    const duplicateOwners = (input.modelAssignments ?? []).filter(
      (candidate) => candidate.poolHeroOrder === assignment.poolHeroOrder,
    )
    if (duplicateOwners.length > 1) {
      return {
        state: 'unknown',
        reason: 'Multiple player seats claim the same model-pool tile.',
      }
    }
    const poolModels = input.identifiedHeroModels.filter(
      (candidate) => candidate.heroOrder === assignment.poolHeroOrder,
    )
    if (poolModels.length !== 1) {
      return {
        state: 'unknown',
        reason: 'The OCR model assignment does not resolve to one identified pool model.',
      }
    }
    model = poolModels[0]
  } else if (
    actorRole === 'self' &&
    playerIndex !== null &&
    input.mySelectedModelDbHeroId !== null
  ) {
    const ownModels = input.identifiedHeroModels.filter(
      (candidate) =>
        candidate.dbHeroId === input.mySelectedModelDbHeroId &&
        (input.mySelectedModelHeroOrder === null ||
          candidate.heroOrder === input.mySelectedModelHeroOrder),
    )
    if (ownModels.length !== 1) {
      return {
        state: 'unknown',
        reason: 'The selected model identity is missing or ambiguous in the model scan.',
      }
    }
    model = ownModels[0]
  } else {
    return {
      state: 'unknown',
      reason: 'No positive model assignment is available for this player seat.',
    }
  }

  if (
    !model ||
    model.dbHeroId === null ||
    isUnidentifiedModel(model.heroName) ||
    (actorRole === 'self' &&
      input.mySelectedModelDbHeroId !== null &&
      model.dbHeroId !== input.mySelectedModelDbHeroId) ||
    (actorRole === 'self' &&
      input.mySelectedModelHeroOrder !== null &&
      model.heroOrder !== input.mySelectedModelHeroOrder)
  ) {
    return {
      state: 'unknown',
      reason: "Assigned model identity is missing or conflicts with the user's selection.",
    }
  }

  return { state: 'known', value: model.heroName }
}

function namespaceModelFacts(facts: readonly MechanicalFact[], actorId: string): MechanicalFact[] {
  const idMap = new Map(facts.map((fact) => [fact.id, `${actorId}:${fact.id}`]))
  return facts.map((fact) => ({
    ...fact,
    id: idMap.get(fact.id)!,
    ...(fact.relationships
      ? {
          relationships: fact.relationships.map((relationship) => ({
            ...relationship,
            ...(relationship.targetFactId && idMap.has(relationship.targetFactId)
              ? { targetFactId: idMap.get(relationship.targetFactId)! }
              : {}),
          })),
        }
      : {}),
  }))
}

function getExpectedSlotCount(selectedAbilities: readonly ScanResult[]): number {
  const slotCounts = new Map<number, number>()
  for (const slot of selectedAbilities) {
    slotCounts.set(slot.hero_order, (slotCounts.get(slot.hero_order) ?? 0) + 1)
  }
  return Math.max(0, ...slotCounts.values())
}

function getRowCoverage(
  selectedAbilities: readonly ScanResult[],
  heroOrder: number,
): CollectionCoverage {
  if (selectedAbilities.length === 0) return { state: 'unknown', unknownCount: 1 }

  const expectedSlotCount = getExpectedSlotCount(selectedAbilities)
  if (expectedSlotCount === 0) return { state: 'unknown', unknownCount: 1 }

  const rowSlots = selectedAbilities.filter((slot) => slot.hero_order === heroOrder)
  const unresolvedSlots = rowSlots.filter(
    (slot) => slot.name === null && (slot.rejectedMatch !== undefined || slot.confidence > 0),
  ).length
  const missingSlots = Math.max(0, expectedSlotCount - rowSlots.length)
  const unknownCount = unresolvedSlots + missingSlots

  if (rowSlots.length === 0) return { state: 'unknown', unknownCount: expectedSlotCount }
  return unknownCount === 0 ? { state: 'known' } : { state: 'partial', unknownCount }
}

function getSnapshotRowCoverage(snapshot: AbilityDraftMechanicSnapshot): CollectionCoverage {
  const observedSlots = snapshot.abilities.filter(
    (slot) =>
      slot.state === 'empty_unselected' ||
      (slot.state === 'picked' &&
        slot.recognition.state === 'recognized' &&
        slot.abilityName.state === 'known'),
  ).length
  const unknownCount = snapshot.abilities.length - observedSlots
  if (unknownCount === 0) return { state: 'known' }
  if (observedSlots === 0) return { state: 'unknown', unknownCount }
  return { state: 'partial', unknownCount }
}

function buildActor(
  heroOrder: number | null,
  actorRole: 'self' | 'teammate' | 'opponent',
  input: BuildMechanicDraftContextInput,
  abilityFactCache: Map<string, readonly MechanicalFact[]>,
  modelFactCache: Map<string, readonly MechanicalFact[]>,
): DraftContextActor {
  const actorId = heroOrder === null ? 'self' : `seat:${heroOrder}`
  const selfSnapshot = actorRole === 'self' ? input.mechanicSnapshot : undefined
  const pickedNames = new Set<string>()
  if (selfSnapshot !== undefined) {
    for (const slot of selfSnapshot.abilities) {
      if (
        slot.state === 'picked' &&
        slot.recognition.state === 'recognized' &&
        slot.abilityName.state === 'known'
      ) {
        pickedNames.add(slot.abilityName.value)
      }
    }
  }
  if (heroOrder !== null) {
    for (const slot of input.selectedAbilities) {
      if (slot.hero_order !== heroOrder || slot.name === null) continue
      const snapshotSlot = selfSnapshot?.abilities[slot.ability_order]
      if (snapshotSlot?.state === 'empty_unselected') continue
      if (
        snapshotSlot?.state === 'picked' &&
        snapshotSlot.abilityName.state === 'known' &&
        snapshotSlot.abilityName.value !== slot.name
      ) {
        continue
      }
      pickedNames.add(slot.name)
    }
  }
  const facts = [...pickedNames].flatMap((name) =>
    abilityFacts(name, input.facts, abilityFactCache),
  )
  const modelName = resolveModelName(actorRole, heroOrder, input)

  if (modelName.state === 'known' && modelName.value !== null) {
    let modelFacts = modelFactCache.get(modelName.value)
    if (!modelFacts) {
      modelFacts = input.facts?.getHeroModelFacts?.(modelName.value) ?? []
      modelFactCache.set(modelName.value, modelFacts)
    }
    facts.push(...namespaceModelFacts(modelFacts, actorId))
  }

  return {
    id: actorId,
    // Actor hero identity and picked hero-model identity are separate concepts.
    heroName: {
      state: 'unknown',
      reason: 'A separate actor hero identity is not present in the scan snapshot.',
    },
    modelName,
    ...(modelName.state === 'known' && modelName.value !== null
      ? {
          modelDisplayName: input.identifiedHeroModels.find(
            (model) => model.heroName === modelName.value,
          )?.heroDisplayName,
        }
      : {}),
    pickedAbilityNames: [...pickedNames],
    facts,
    factsState: selfSnapshot
      ? getSnapshotRowCoverage(selfSnapshot).state
      : heroOrder === null
        ? 'unknown'
        : getRowCoverage(input.selectedAbilities, heroOrder).state,
  }
}

function getCollectionCoverage(
  selectedAbilities: readonly ScanResult[],
  expectedRows: readonly number[],
): CollectionCoverage {
  if (selectedAbilities.length === 0) {
    return { state: 'unknown', unknownCount: expectedRows.length }
  }

  const expectedSlotCount = getExpectedSlotCount(selectedAbilities)
  if (expectedSlotCount === 0) {
    return { state: 'unknown', unknownCount: expectedRows.length }
  }

  const expectedSet = new Set(expectedRows)
  const unresolvedSlots = selectedAbilities.filter(
    (slot) =>
      expectedSet.has(slot.hero_order) &&
      slot.name === null &&
      (slot.rejectedMatch !== undefined || slot.confidence > 0),
  ).length
  const missingSlots = expectedRows.reduce((total, heroOrder) => {
    const rowCount = selectedAbilities.filter((slot) => slot.hero_order === heroOrder).length
    return total + Math.max(0, expectedSlotCount - rowCount)
  }, 0)
  const unknownCount = unresolvedSlots + missingSlots
  const observedRows = expectedRows.filter((heroOrder) =>
    selectedAbilities.some((slot) => slot.hero_order === heroOrder),
  ).length

  if (observedRows === 0) return { state: 'unknown', unknownCount: expectedRows.length }
  return unknownCount === 0 ? { state: 'known' } : { state: 'partial', unknownCount }
}

function toCollection<T>(
  coverage: CollectionCoverage,
  items: readonly T[],
  reason: string,
): DraftContextCollection<T> {
  if (coverage.state === 'unknown') return { state: 'unknown', items, reason }
  if (coverage.state === 'partial') {
    return { state: 'partial', items, unknownCount: coverage.unknownCount }
  }
  return { state: 'known', items }
}

/**
 * Builds the runtime mechanic context from the scan processor's accepted draft
 * snapshot. Unrecognized picks and unobserved model choices remain unknown;
 * only positively identified ability/model facts are bound to an owner.
 */
export function buildRuntimeMechanicDraftContext(
  input: BuildMechanicDraftContextInput,
): RuntimeMechanicDraftContext {
  const abilityFactCache = new Map<string, readonly MechanicalFact[]>()
  const modelFactCache = new Map<string, readonly MechanicalFact[]>()
  const patch =
    input.mechanicSnapshot !== undefined
      ? input.mechanicSnapshot.patch.state === 'known'
        ? input.mechanicSnapshot.patch.version
        : null
      : input.facts?.getCurrentPatch?.()
  const patchValue: DraftContextValue<string> =
    patch && patch.trim().length > 0
      ? { state: 'known', value: patch }
      : {
          state: 'unknown',
          reason:
            input.mechanicSnapshot !== undefined
              ? 'The typed mechanic snapshot does not contain an authoritative current patch.'
              : 'The current Dota patch is not supplied by the scan pipeline.',
        }

  const candidateNames = new Set<string>()
  const poolSlots = [...input.candidatePool.ultimates, ...input.candidatePool.standard]
  const unreadableCandidates = poolSlots.filter((slot) => slot.name === null).length
  const candidateItems = poolSlots
    .filter((slot): slot is ScanResult & { name: string } => slot.name !== null)
    .filter((slot) => {
      if (candidateNames.has(slot.name)) return false
      candidateNames.add(slot.name)
      return true
    })
    .map((slot) => ({
      abilityName: slot.name,
      facts: [...abilityFacts(slot.name, input.facts, abilityFactCache)],
    }))

  let candidateCoverage: CollectionCoverage
  if (poolSlots.length === 0) {
    candidateCoverage = { state: 'unknown', unknownCount: 1 }
  } else if (unreadableCandidates === 0) {
    candidateCoverage = { state: 'known' }
  } else {
    candidateCoverage = { state: 'partial', unknownCount: unreadableCandidates }
  }

  const selfOrder = input.mySelectedSpotHeroOrder
  const self =
    selfOrder === null || selfOrder < 0 || selfOrder >= DRAFT_SEAT_COUNT
      ? {
          state: 'unknown' as const,
          reason: 'The drafter seat has not been identified.',
        }
      : {
          state: 'known' as const,
          value: buildActor(selfOrder, 'self', input, abilityFactCache, modelFactCache),
        }

  const teammates: DraftContextActor[] = []
  const opponents: DraftContextActor[] = []
  let teammateCoverage: CollectionCoverage = { state: 'unknown' }
  let opponentCoverage: CollectionCoverage = { state: 'unknown' }

  if (selfOrder !== null && selfOrder >= 0 && selfOrder < DRAFT_SEAT_COUNT) {
    const ownHalf = selfOrder < DRAFT_SEAT_COUNT / 2
    const teammateOrders = Array.from({ length: DRAFT_SEAT_COUNT }, (_, index) => index).filter(
      (heroOrder) => heroOrder !== selfOrder && heroOrder < DRAFT_SEAT_COUNT / 2 === ownHalf,
    )
    const opponentOrders = Array.from({ length: DRAFT_SEAT_COUNT }, (_, index) => index).filter(
      (heroOrder) => heroOrder < DRAFT_SEAT_COUNT / 2 !== ownHalf,
    )

    teammates.push(
      ...teammateOrders.map((heroOrder) =>
        buildActor(heroOrder, 'teammate', input, abilityFactCache, modelFactCache),
      ),
    )
    opponents.push(
      ...opponentOrders.map((heroOrder) =>
        buildActor(heroOrder, 'opponent', input, abilityFactCache, modelFactCache),
      ),
    )
    teammateCoverage = getCollectionCoverage(input.selectedAbilities, teammateOrders)
    opponentCoverage = getCollectionCoverage(input.selectedAbilities, opponentOrders)
  }

  const context = normalizeMechanicDraftContext({
    patch: patchValue,
    self,
    teammates: toCollection(
      teammateCoverage,
      teammates,
      'Teammate seats are not fully represented in the accepted scan snapshot.',
    ),
    opponents: toCollection(
      opponentCoverage,
      opponents,
      'Opponent seats are not fully represented in the accepted scan snapshot.',
    ),
    candidatePool: toCollection(
      candidateCoverage,
      candidateItems,
      'Candidate pool was not scanned.',
    ),
  })

  return {
    context,
    composition: composeMechanicPlansFromContext(context),
    coverage: {
      abilityFacts: input.facts?.getAbilityFacts
        ? 'injected_with_legacy_fallback'
        : 'legacy_curated_subset',
      heroModelFacts: input.facts?.getHeroModelFacts ? 'injected' : 'unavailable',
      patch: patchValue.state,
    },
  }
}

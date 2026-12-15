import type { ScanResult, SlotCoordinate } from '@shared/types'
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
import { getInnateAbilityMechanics } from './innate-ability-mechanics'

const DRAFT_SEAT_COUNT = 10

export interface BuildMechanicDraftContextInput {
  selectedAbilities: readonly ScanResult[]
  candidatePool: {
    standard: readonly ScanResult[]
    ultimates: readonly ScanResult[]
  }
  modelCoords: readonly SlotCoordinate[]
  identifiedHeroModels: readonly IdentifiedHeroModel[]
  mySelectedSpotHeroOrder: number | null
  mySelectedModelDbHeroId: number | null
  mySelectedModelHeroOrder: number | null
  pickedModelHeroOrders: readonly number[]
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
  const facts = (supplied ?? adaptLegacyAbilityMechanics(
    abilityName,
    getInnateAbilityMechanics(abilityName),
  )).filter((fact) => fact.source.name === abilityName)

  cache.set(abilityName, facts)
  return facts
}

function resolveModelName(
  heroOrder: number,
  input: BuildMechanicDraftContextInput,
): DraftContextValue<string | null> {
  const model =
    input.identifiedHeroModels.find((candidate) => candidate.heroOrder === heroOrder) ??
    (input.mySelectedModelDbHeroId !== null
      ? input.identifiedHeroModels.find(
          (candidate) => candidate.dbHeroId === input.mySelectedModelDbHeroId,
        )
      : undefined)
  const myModelConfirmed =
    input.mySelectedModelDbHeroId !== null &&
    (input.mySelectedModelHeroOrder === heroOrder || model?.dbHeroId === input.mySelectedModelDbHeroId)
  const modelWasPicked = myModelConfirmed || input.pickedModelHeroOrders.includes(heroOrder)

  if (!modelWasPicked) {
    return {
      state: 'unknown',
      reason: 'No positive model-pick observation is available for this seat.',
    }
  }

  if (!model || model.dbHeroId === null || isUnidentifiedModel(model.heroName)) {
    return {
      state: 'unknown',
      reason: 'A model pick was observed, but its hero identity was not confidently identified.',
    }
  }

  return { state: 'known', value: model.heroName }
}

function namespaceModelFacts(
  facts: readonly MechanicalFact[],
  actorId: string,
): MechanicalFact[] {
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

function buildActor(
  heroOrder: number,
  role: 'self' | 'teammate' | 'opponent',
  input: BuildMechanicDraftContextInput,
  abilityFactCache: Map<string, readonly MechanicalFact[]>,
  modelFactCache: Map<string, readonly MechanicalFact[]>,
): DraftContextActor {
  const actorId = `seat:${heroOrder}`
  const pickedNames = new Set(
    input.selectedAbilities
      .filter((slot) => slot.hero_order === heroOrder && slot.name !== null)
      .map((slot) => slot.name as string),
  )
  const facts = [...pickedNames].flatMap((name) =>
    abilityFacts(name, input.facts, abilityFactCache),
  )
  const modelName = resolveModelName(heroOrder, input)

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
    // The scan pipeline identifies model-pool entries, not a separate actor
    // identity. Do not copy modelName into heroName or imply those are equivalent.
    heroName: {
      state: 'unknown',
      reason: 'A separate actor hero identity is not present in the scan snapshot.',
    },
    modelName,
    facts,
  }
}

function getCollectionCoverage(
  selectedAbilities: readonly ScanResult[],
  expectedRows: readonly number[],
  modelCoords: readonly SlotCoordinate[],
): CollectionCoverage {
  if (selectedAbilities.length === 0) return { state: 'unknown', unknownCount: expectedRows.length }

  const slotCounts = new Map<number, number>()
  for (const slot of selectedAbilities) {
    slotCounts.set(slot.hero_order, (slotCounts.get(slot.hero_order) ?? 0) + 1)
  }
  const expectedSlotCount = Math.max(0, ...slotCounts.values())
  if (expectedSlotCount === 0) return { state: 'unknown', unknownCount: expectedRows.length }

  const unresolvedSlots = selectedAbilities.filter(
    (slot) => slot.name === null && (slot.rejectedMatch !== undefined || slot.confidence > 0),
  ).length
  const missingOrPartialRows = expectedRows.filter(
    (heroOrder) => (slotCounts.get(heroOrder) ?? 0) < expectedSlotCount,
  ).length
  const modelRows = new Set(modelCoords.map((coord) => coord.hero_order))
  const missingModelRows = expectedRows.filter((heroOrder) => !modelRows.has(heroOrder)).length
  const unknownCount = unresolvedSlots + missingOrPartialRows + missingModelRows

  return unknownCount === 0
    ? { state: 'known' }
    : { state: 'partial', unknownCount }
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
  const patch = input.facts?.getCurrentPatch?.()
  const patchValue: DraftContextValue<string> =
    patch && patch.trim().length > 0
      ? { state: 'known', value: patch }
      : { state: 'unknown', reason: 'The current Dota patch is not supplied by the scan pipeline.' }

  const candidateNames = new Set<string>()
  const unreadableCandidates = [
    ...input.candidatePool.ultimates,
    ...input.candidatePool.standard,
  ].filter((slot) => slot.name === null).length
  const candidateItems = [...input.candidatePool.ultimates, ...input.candidatePool.standard]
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

  const candidateCoverage: CollectionCoverage =
    unreadableCandidates === 0
      ? { state: 'known' }
      : { state: 'partial', unknownCount: unreadableCandidates }

  const selfOrder = input.mySelectedSpotHeroOrder
  const self =
    selfOrder === null || selfOrder < 0 || selfOrder >= DRAFT_SEAT_COUNT
      ? {
          state: 'unknown' as const,
          reason: 'The drafter seat has not been identified.',
        }
      : {
          state: 'known' as const,
          value: buildActor(
            selfOrder,
            'self',
            input,
            abilityFactCache,
            modelFactCache,
          ),
        }

  const teammates: DraftContextActor[] = []
  const opponents: DraftContextActor[] = []
  let teammateCoverage: CollectionCoverage = { state: 'unknown' }
  let opponentCoverage: CollectionCoverage = { state: 'unknown' }

  if (selfOrder !== null && selfOrder >= 0 && selfOrder < DRAFT_SEAT_COUNT) {
    const ownHalf = selfOrder < DRAFT_SEAT_COUNT / 2
    const teammateOrders = Array.from({ length: DRAFT_SEAT_COUNT }, (_, index) => index).filter(
      (heroOrder) => heroOrder !== selfOrder && (heroOrder < DRAFT_SEAT_COUNT / 2) === ownHalf,
    )
    const opponentOrders = Array.from({ length: DRAFT_SEAT_COUNT }, (_, index) => index).filter(
      (heroOrder) => (heroOrder < DRAFT_SEAT_COUNT / 2) !== ownHalf,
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
    teammateCoverage = getCollectionCoverage(
      input.selectedAbilities,
      teammateOrders,
      input.modelCoords,
    )
    opponentCoverage = getCollectionCoverage(
      input.selectedAbilities,
      opponentOrders,
      input.modelCoords,
    )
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

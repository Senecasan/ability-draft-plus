import type { AbilityDetail, ScanResult, SlotCoordinate } from '@shared/types'
import { PICK_TEMPLATE_EMPTY_STD } from '@shared/constants/thresholds'
import type { AbilityTagsLookup, HeroMeta } from './ability-tags'
import type { MechanicalFact } from './mechanic-fact-model'
import {
  MECHANIC_ABILITY_SLOT_INDEXES,
  mechanicSnapshotPatchFromCurrentPatch,
  type AbilityDraftMechanicSnapshot,
  type MechanicAbilitySlotIndex,
  type MechanicDraftAbilitySlot,
  type MechanicDraftAbilitySlots,
  type MechanicDraftModelSnapshot,
  type MechanicModelBaseStats,
  type MechanicModelInnate,
  type MechanicModelRecognition,
  type MechanicSnapshotQuarantine,
  type MechanicSnapshotValue,
} from './mechanic-snapshot-contract'
import type { IdentifiedHeroModel, HeroLookup, MechanicFactsLookup } from './types'
import type { ModelAssignment } from './model-pick-attribution'

export interface BuildAbilityDraftMechanicSnapshotInput {
  /** Accepted player pick scan after rescan merge and contamination guard. */
  selectedAbilities: readonly ScanResult[]
  /** Four layout coordinates for each player row, including empty slots. */
  selectedAbilitySlotCoords: readonly SlotCoordinate[]
  identifiedHeroModels: readonly IdentifiedHeroModel[]
  mySelectedSpotHeroOrder: number | null
  mySelectedModelDbHeroId: number | null
  mySelectedModelHeroOrder: number | null
  modelAssignments?: readonly ModelAssignment[]
  heroes: Pick<HeroLookup, 'getByAbilityName'>
  abilityDetails: ReadonlyMap<string, AbilityDetail>
  heroMetaLookup?: Pick<AbilityTagsLookup, 'getHeroMeta' | 'getHeroAttackType'>
  mechanicFacts?: Pick<
    MechanicFactsLookup,
    'getHeroModelFacts' | 'getCurrentPatchSnapshot'
  >
}

const known = <T>(value: T): MechanicSnapshotValue<T> => ({ state: 'known', value })
const unknown = <T>(reason: string): MechanicSnapshotValue<T> => ({ state: 'unknown', reason })
const notApplicable = <T = never>(): MechanicSnapshotValue<T> => ({ state: 'not_applicable' })

function isValidConfidence(value: number): boolean {
  return Number.isFinite(value) && value > 0 && value <= 1
}

function isValidHeroId(value: number | null | undefined): value is number {
  return Number.isInteger(value) && Number(value) > 0
}

function isHttpsUrl(value: string | undefined): value is string {
  if (!value) return false
  try {
    return new URL(value).protocol === 'https:'
  } catch {
    return false
  }
}

function unknownModel(reason: string): MechanicDraftModelSnapshot {
  const numeric = (): MechanicSnapshotValue<number> => unknown(reason)
  return {
    modelHeroId: unknown(reason),
    heroName: unknown(reason),
    recognition: { state: 'unknown', reason },
    baseStats: {
      primaryAttribute: unknown(reason),
      strength: numeric(),
      agility: numeric(),
      intelligence: numeric(),
      strengthGain: numeric(),
      agilityGain: numeric(),
      intelligenceGain: numeric(),
      baseArmor: numeric(),
      baseHealth: numeric(),
      baseMana: numeric(),
      baseAttackMin: numeric(),
      baseAttackMax: numeric(),
      attackRate: numeric(),
      projectileSpeed: numeric(),
      moveSpeed: numeric(),
    },
    attack: {
      attackType: unknown(reason),
      attackRange: numeric(),
    },
    innate: { state: 'unknown', reason },
  }
}

interface ResolvedModel {
  model: IdentifiedHeroModel | null
  recognition: MechanicModelRecognition
  quarantine: MechanicSnapshotQuarantine[]
}

function resolveModel(input: BuildAbilityDraftMechanicSnapshotInput): ResolvedModel {
  const quarantine: MechanicSnapshotQuarantine[] = []
  const selectedModelId = input.mySelectedModelDbHeroId

  if (selectedModelId !== null) {
    const matches = input.identifiedHeroModels.filter(
      (candidate) =>
        candidate.dbHeroId === selectedModelId &&
        (input.mySelectedModelHeroOrder === null ||
          candidate.heroOrder === input.mySelectedModelHeroOrder),
    )
    if (matches.length === 1 && isValidHeroId(matches[0].dbHeroId)) {
      return {
        model: matches[0],
        recognition: { state: 'recognized', confidence: 1, source: 'manual_review' },
        quarantine,
      }
    }
    const reason =
      'The manually selected model does not resolve to exactly one matching model-pool entry.'
    quarantine.push({
      target: { scope: 'model' },
      reasonCode: 'model_identity_conflict',
      reason,
      source: 'manual_review',
    })
    return {
      model: null,
      recognition: { state: 'unknown', reason },
      quarantine,
    }
  }

  const playerOrder = input.mySelectedSpotHeroOrder
  if (playerOrder === null || playerOrder < 0 || playerOrder >= 10) {
    return {
      model: null,
      recognition: {
        state: 'unknown',
        reason: 'The drafter seat is not known, so no model assignment can be attributed.',
      },
      quarantine,
    }
  }

  const assignments = (input.modelAssignments ?? []).filter(
    (assignment) => assignment.playerIndex === playerOrder,
  )
  if (assignments.length === 0) {
    return {
      model: null,
      recognition: {
        state: 'unknown',
        reason: 'No positive OCR/GSI model assignment is available for the drafter seat.',
      },
      quarantine,
    }
  }
  if (assignments.length !== 1) {
    const reason = 'Multiple model assignments claim the drafter seat.'
    quarantine.push({
      target: { scope: 'model' },
      reasonCode: 'model_identity_conflict',
      reason,
      source: 'mechanic_validator',
    })
    return {
      model: null,
      recognition: { state: 'unknown', reason },
      quarantine,
    }
  }

  const assignment = assignments[0]
  const duplicateOwners = (input.modelAssignments ?? []).filter(
    (candidate) => candidate.poolHeroOrder === assignment.poolHeroOrder,
  )
  if (duplicateOwners.length !== 1) {
    const reason = 'Multiple player seats claim the same model-pool tile.'
    quarantine.push({
      target: { scope: 'model' },
      reasonCode: 'model_identity_conflict',
      reason,
      source: 'mechanic_validator',
    })
    return {
      model: null,
      recognition: { state: 'unknown', reason },
      quarantine,
    }
  }

  const models = input.identifiedHeroModels.filter(
    (candidate) => candidate.heroOrder === assignment.poolHeroOrder,
  )
  if (models.length !== 1 || !isValidHeroId(models[0]?.dbHeroId)) {
    const reason = 'The assigned model pool tile does not resolve to one identified hero.'
    quarantine.push({
      target: { scope: 'model' },
      reasonCode: 'model_identity_conflict',
      reason,
      source: 'mechanic_validator',
    })
    return {
      model: null,
      recognition: { state: 'unknown', reason },
      quarantine,
    }
  }

  const model = models[0]
  const source = model.identificationSource
  if (!source || !isValidConfidence(model.identificationConfidence)) {
    return {
      model,
      recognition: {
        state: 'unknown',
        reason: 'The cached model identity has no reliable recognition provenance.',
      },
      quarantine,
    }
  }

  return {
    model,
    recognition: {
      state: 'recognized',
      confidence: model.identificationConfidence,
      source,
    },
    quarantine,
  }
}

function toModelStats(meta: HeroMeta | undefined, reason: string): MechanicModelBaseStats {
  const numeric = (value: number | undefined, field: string): MechanicSnapshotValue<number> =>
    typeof value === 'number' && Number.isFinite(value) && value >= 0
      ? known(value)
      : unknown(meta ? 'Model metadata does not contain a valid ' + field + ' value.' : reason)

  return {
    primaryAttribute: meta?.primaryAttr
      ? known(meta.primaryAttr)
      : unknown(meta ? 'Model metadata does not contain a primary attribute.' : reason),
    strength: numeric(meta?.baseStr, 'strength'),
    agility: numeric(meta?.baseAgi, 'agility'),
    intelligence: numeric(meta?.baseInt, 'intelligence'),
    strengthGain: numeric(meta?.strGain, 'strength gain'),
    agilityGain: numeric(meta?.agiGain, 'agility gain'),
    intelligenceGain: numeric(meta?.intGain, 'intelligence gain'),
    baseArmor: numeric(meta?.baseArmor, 'base armor'),
    baseHealth: numeric(meta?.baseHealth, 'base health'),
    baseMana: numeric(meta?.baseMana, 'base mana'),
    baseAttackMin: numeric(meta?.baseAttackMin, 'minimum base attack'),
    baseAttackMax: numeric(meta?.baseAttackMax, 'maximum base attack'),
    attackRate: numeric(meta?.attackRate, 'base attack time'),
    projectileSpeed: numeric(meta?.projectileSpeed, 'projectile speed'),
    moveSpeed: numeric(meta?.moveSpeed, 'movement speed'),
  }
}

function toModelInnate(
  heroName: string,
  patch: AbilityDraftMechanicSnapshot['patch'],
  facts: readonly MechanicalFact[] | undefined,
): MechanicModelInnate {
  if (patch.state !== 'known') {
    return { state: 'unknown', reason: 'The authoritative current gameplay patch is unknown.' }
  }

  const verified = (facts ?? []).filter(
    (fact) =>
      fact.source.kind === 'hero_innate' &&
      fact.source.heroName === heroName &&
      fact.evidence.state === 'verified' &&
      fact.patch.verifiedFrom === patch.version &&
      (fact.patch.verifiedThrough === undefined ||
        fact.patch.verifiedThrough === patch.version),
  )
  if (verified.length !== 1) {
    return {
      state: 'unknown',
      reason:
        verified.length === 0
          ? 'No model innate fact is verified for this hero on the current patch.'
          : 'Multiple model innate facts are verified for this hero on the current patch.',
    }
  }

  const fact = verified[0]
  const sourceUrl = fact.evidence.sources.find((source) => isHttpsUrl(source.url))?.url
  if (!sourceUrl) {
    return {
      state: 'unknown',
      reason: 'The verified model innate has no HTTPS evidence URL.',
    }
  }

  return {
    state: 'known',
    name: fact.source.name,
    verifiedPatch: patch.version,
    sourceUrl,
  }
}

function unknownSlot(
  slotIndex: MechanicAbilitySlotIndex,
  reason: string,
): MechanicDraftAbilitySlot & { slotIndex: MechanicAbilitySlotIndex } {
  return {
    slotIndex,
    state: 'unknown',
    abilityId: unknown(reason),
    abilityName: unknown(reason),
    sourceHeroId: unknown(reason),
    recognition: { state: 'unknown', reason },
  }
}

function notScannedSlot(
  slotIndex: MechanicAbilitySlotIndex,
): MechanicDraftAbilitySlot & { slotIndex: MechanicAbilitySlotIndex } {
  const reason = 'This ability slot was not observed by the current scan.'
  return {
    slotIndex,
    state: 'not_scanned',
    abilityId: unknown(reason),
    abilityName: unknown(reason),
    sourceHeroId: unknown(reason),
    recognition: { state: 'unknown', reason },
  }
}

function emptySlot(
  slotIndex: MechanicAbilitySlotIndex,
): MechanicDraftAbilitySlot & { slotIndex: MechanicAbilitySlotIndex } {
  return {
    slotIndex,
    state: 'empty_unselected',
    abilityId: notApplicable(),
    abilityName: notApplicable(),
    sourceHeroId: notApplicable(),
    recognition: { state: 'not_applicable' },
  }
}

function scannedSlot(
  slotIndex: MechanicAbilitySlotIndex,
  scan: ScanResult,
  input: BuildAbilityDraftMechanicSnapshotInput,
  quarantine: MechanicSnapshotQuarantine[],
): MechanicDraftAbilitySlot & { slotIndex: MechanicAbilitySlotIndex } {
  if (scan.name === null || scan.name.trim().length === 0) {
    const isConfirmedEmpty =
      scan.rejectedMatch === undefined &&
      typeof scan.boxStd === 'number' &&
      Number.isFinite(scan.boxStd) &&
      scan.boxStd < PICK_TEMPLATE_EMPTY_STD
    if (isConfirmedEmpty) return emptySlot(slotIndex)

    const reason = scan.rejectedMatch
      ? 'The picked-ability icon did not pass the recognition confidence/margin gate.'
      : 'The slot was scanned but no reliable ability identity was produced.'
    quarantine.push({
      target: { scope: 'ability_slot', slotIndex },
      reasonCode: 'ocr_ambiguity',
      reason,
      source: 'scanner',
    })
    return unknownSlot(slotIndex, reason)
  }

  if (!isValidConfidence(scan.confidence)) {
    const reason = 'The recognized ability has an invalid confidence value.'
    quarantine.push({
      target: { scope: 'ability_slot', slotIndex },
      reasonCode: 'ocr_ambiguity',
      reason,
      source: 'scanner',
    })
    return unknownSlot(slotIndex, reason)
  }

  const abilityId = input.abilityDetails.get(scan.name)?.abilityId
  const abilityOwner = input.heroes.getByAbilityName(scan.name)
  const sourceHeroId = abilityOwner?.heroId

  return {
    slotIndex,
    state: 'picked',
    abilityId: isValidHeroId(abilityId)
      ? known(abilityId)
      : unknown('Ability catalog ID is unavailable.'),
    abilityName: known(scan.name),
    sourceHeroId: isValidHeroId(sourceHeroId)
      ? known(sourceHeroId)
      : unknown('The ability owner hero is unresolved in the hero catalog.'),
    recognition: {
      state: 'recognized',
      confidence: scan.confidence,
      source: 'template_match',
    },
  }
}

function coordinatesForPlayer(
  playerOrder: number | null,
  expected: readonly SlotCoordinate[],
): SlotCoordinate[] | null {
  if (playerOrder === null || playerOrder < 0 || playerOrder >= 10) return null

  const coordinates = expected
    .filter((coordinate) => coordinate.hero_order === playerOrder)
    .slice()
    .sort((left, right) => left.x - right.x || left.y - right.y)
  if (
    coordinates.length !== MECHANIC_ABILITY_SLOT_INDEXES.length ||
    new Set(coordinates.map((coordinate) => coordinate.x + ',' + coordinate.y)).size !==
      MECHANIC_ABILITY_SLOT_INDEXES.length
  ) {
    return null
  }
  return coordinates
}

export function buildAbilityDraftMechanicSnapshot(
  input: BuildAbilityDraftMechanicSnapshotInput,
): AbilityDraftMechanicSnapshot {
  const quarantine: MechanicSnapshotQuarantine[] = []
  const currentPatch = input.mechanicFacts?.getCurrentPatchSnapshot?.()
  const patch =
    currentPatch !== undefined
      ? mechanicSnapshotPatchFromCurrentPatch(currentPatch)
      : {
          state: 'unknown' as const,
          reason: 'The scan pipeline has no authoritative current-patch snapshot.',
        }

  const resolved = resolveModel(input)
  quarantine.push(...resolved.quarantine)
  const modelName =
    resolved.model &&
    resolved.model.dbHeroId !== null &&
    !resolved.model.heroName.startsWith('unknown_model_')
      ? resolved.model.heroName
      : null

  let model: MechanicDraftModelSnapshot
  if (modelName && resolved.model) {
    const meta = input.heroMetaLookup?.getHeroMeta(modelName)
    const attackType = meta?.attackType ?? input.heroMetaLookup?.getHeroAttackType(modelName)
    const attackRange = meta?.attackRange
    model = {
      modelHeroId: isValidHeroId(resolved.model.dbHeroId)
        ? known(resolved.model.dbHeroId)
        : unknown('The selected model hero ID is unavailable.'),
      heroName: known(modelName),
      recognition: resolved.recognition,
      baseStats: toModelStats(meta, 'The selected model metadata lookup is unavailable.'),
      attack: {
        attackType: attackType
          ? known(attackType)
          : unknown('The selected model attack type is unavailable.'),
        attackRange:
          typeof attackRange === 'number' && Number.isFinite(attackRange) && attackRange >= 0
            ? known(attackRange)
            : unknown('The selected model attack range is unavailable.'),
      },
      innate: toModelInnate(
        modelName,
        patch,
        input.mechanicFacts?.getHeroModelFacts?.(modelName),
      ),
    }
  } else {
    model = unknownModel(
      resolved.recognition.state === 'unknown'
        ? resolved.recognition.reason
        : 'The selected model identity is unavailable.',
    )
  }

  const coordinates = coordinatesForPlayer(
    input.mySelectedSpotHeroOrder,
    input.selectedAbilitySlotCoords,
  )
  const slots = MECHANIC_ABILITY_SLOT_INDEXES.map((slotIndex) => {
    if (!coordinates) return notScannedSlot(slotIndex)
    const coordinate = coordinates[slotIndex]
    const matches = input.selectedAbilities.filter(
      (scan) =>
        scan.hero_order === input.mySelectedSpotHeroOrder &&
        scan.coord.x === coordinate.x &&
        scan.coord.y === coordinate.y,
    )
    if (matches.length === 0) return notScannedSlot(slotIndex)
    if (matches.length > 1) {
      const reason = 'Multiple scan results claim the same picked-ability slot coordinate.'
      quarantine.push({
        target: { scope: 'ability_slot', slotIndex },
        reasonCode: 'ability_catalog_mismatch',
        reason,
        source: 'mechanic_validator',
      })
      return unknownSlot(slotIndex, reason)
    }
    return scannedSlot(slotIndex, matches[0], input, quarantine)
  })

  return {
    schemaVersion: 1,
    mode: 'ability_draft',
    patch,
    model,
    abilities: slots as unknown as MechanicDraftAbilitySlots,
    quarantine,
  }
}

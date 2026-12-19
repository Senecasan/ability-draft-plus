// @DEV-GUIDE: Stable input contract for the Ability Draft mechanical layer.
// Keep model identity separate from ability ownership. Unknown values stay
// explicit; quarantine is scoped to the model, one slot, or one exact pair.
// This module is pure domain code and must not depend on Electron or renderers.

import type { CurrentDotaPatchSnapshot } from './current-dota-patch'

export const MECHANIC_DRAFT_SNAPSHOT_SCHEMA_VERSION = 1 as const
export const MECHANIC_ABILITY_SLOT_INDEXES = [0, 1, 2, 3] as const

export type MechanicAbilitySlotIndex = (typeof MECHANIC_ABILITY_SLOT_INDEXES)[number]

/** Unknown is deliberately not represented by zero, null, or NaN. */
export type MechanicSnapshotValue<T> =
  | { state: 'known'; value: T }
  | { state: 'unknown'; reason: string }
  | { state: 'not_applicable' }

export type MechanicSnapshotNumber = MechanicSnapshotValue<number>

export type MechanicModelRecognition =
  | {
      state: 'recognized'
      confidence: number
      source: 'hero_defining_ability' | 'model_tile' | 'manual_review'
    }
  | {
      state: 'ambiguous'
      confidence: number
      source: 'hero_defining_ability' | 'model_tile' | 'manual_review'
      reason: string
    }
  | { state: 'unknown'; reason: string }

export type MechanicAbilityRecognition =
  | {
      state: 'recognized'
      confidence: number
      source: 'classifier' | 'template_match' | 'manual_review'
    }
  | {
      state: 'ambiguous'
      confidence: number
      source: 'classifier' | 'template_match' | 'manual_review'
      reason: string
    }
  | { state: 'unknown'; reason: string }
  | { state: 'not_applicable' }

export type MechanicSnapshotPatch =
  | {
      state: 'known'
      version: string
      source: 'steam-news' | 'mechanic-fact-manifest'
      sourceUrl: string
      publishedAt: string
    }
  | { state: 'unknown'; reason: string }

export interface MechanicModelBaseStats {
  primaryAttribute: MechanicSnapshotValue<'str' | 'agi' | 'int' | 'all'>
  strength: MechanicSnapshotNumber
  agility: MechanicSnapshotNumber
  intelligence: MechanicSnapshotNumber
  strengthGain: MechanicSnapshotNumber
  agilityGain: MechanicSnapshotNumber
  intelligenceGain: MechanicSnapshotNumber
  baseArmor: MechanicSnapshotNumber
  baseHealth: MechanicSnapshotNumber
  baseMana: MechanicSnapshotNumber
  baseAttackMin: MechanicSnapshotNumber
  baseAttackMax: MechanicSnapshotNumber
  attackRate: MechanicSnapshotNumber
  projectileSpeed: MechanicSnapshotNumber
  moveSpeed: MechanicSnapshotNumber
}

export interface MechanicModelAttackProfile {
  attackType: MechanicSnapshotValue<'Melee' | 'Ranged'>
  attackRange: MechanicSnapshotNumber
}

export type MechanicModelInnate =
  | {
      state: 'known'
      name: string
      verifiedPatch: string
      sourceUrl: string
    }
  | { state: 'unknown'; reason: string }

export interface MechanicDraftModelSnapshot {
  /** Database hero ID for the selected MODEL, never an ability's source hero. */
  modelHeroId: MechanicSnapshotValue<number>
  /** Internal hero name for the selected MODEL, never an ability's source hero. */
  heroName: MechanicSnapshotValue<string>
  recognition: MechanicModelRecognition
  baseStats: MechanicModelBaseStats
  attack: MechanicModelAttackProfile
  innate: MechanicModelInnate
}

export type MechanicAbilitySlotState = 'picked' | 'empty_unselected' | 'unknown' | 'not_scanned'

export interface MechanicDraftAbilitySlot {
  slotIndex: MechanicAbilitySlotIndex
  state: MechanicAbilitySlotState
  abilityId: MechanicSnapshotValue<number>
  abilityName: MechanicSnapshotValue<string>
  /** The hero that owns the ability in the catalog; it may differ from the model. */
  sourceHeroId: MechanicSnapshotValue<number>
  recognition: MechanicAbilityRecognition
}

export type MechanicDraftAbilitySlots = readonly [
  MechanicDraftAbilitySlot & { slotIndex: 0 },
  MechanicDraftAbilitySlot & { slotIndex: 1 },
  MechanicDraftAbilitySlot & { slotIndex: 2 },
  MechanicDraftAbilitySlot & { slotIndex: 3 },
]

export type MechanicQuarantineReasonCode =
  | 'tooltip_occlusion'
  | 'ocr_ambiguity'
  | 'model_identity_conflict'
  | 'ability_catalog_mismatch'
  | 'dependency_unresolved'
  | 'manual_review'
  | 'other'

export type MechanicSnapshotQuarantineTarget =
  | { scope: 'model' }
  | { scope: 'ability_slot'; slotIndex: MechanicAbilitySlotIndex }
  | {
      scope: 'ability_pair'
      slotIndexes: readonly [MechanicAbilitySlotIndex, MechanicAbilitySlotIndex]
    }

export interface MechanicSnapshotQuarantine {
  target: MechanicSnapshotQuarantineTarget
  reasonCode: MechanicQuarantineReasonCode
  reason: string
  source: 'scanner' | 'catalog' | 'mechanic_validator' | 'manual_review'
}

/**
 * A complete per-player Ability Draft input. The model and the four picked
 * abilities are independent identities: no equality between modelHeroId and
 * any slot's sourceHeroId is implied or required.
 */
export interface AbilityDraftMechanicSnapshot {
  schemaVersion: typeof MECHANIC_DRAFT_SNAPSHOT_SCHEMA_VERSION
  mode: 'ability_draft'
  patch: MechanicSnapshotPatch
  model: MechanicDraftModelSnapshot
  abilities: MechanicDraftAbilitySlots
  quarantine: readonly MechanicSnapshotQuarantine[]
}

export type MechanicRuleAdApplicability =
  | {
      state: 'verified'
      adApplicable: true
      verifiedPatch: string
      sourceUrl: string
    }
  | {
      state: 'disabled'
      adApplicable: false
      reasonCode:
        | 'not_verified_for_ability_draft'
        | 'native_hero_requirement_unmet'
        | 'unsupported_ability_draft_variant'
        | 'known_incompatible'
      reason: string
    }
  | {
      state: 'needs_retest'
      adApplicable: false
      sourcePatch: string
      sourceUrl: string
      reason: string
    }
  | { state: 'unknown'; adApplicable: false; reason: string }

export interface MechanicNumericBonusEligibilityOptions {
  /** Set true only when the rule's effect depends on the selected hero model. */
  requiresModelIdentity: boolean
  /** Set true when the numeric effect specifically comes from the model's innate. */
  requiresModelInnate?: boolean
  /** Set true only when this rule depends on the ability's native owner hero. */
  requiresAbilitySourceHeroIdentity?: boolean
  /** Slots participating in the rule; model-only rules (including innates) use []. */
  slotIndexes: readonly MechanicAbilitySlotIndex[]
}

export interface MechanicSnapshotValidationIssue {
  path: string
  message: string
}

export interface MechanicSnapshotValidationResult {
  valid: boolean
  issues: readonly MechanicSnapshotValidationIssue[]
}

export function mechanicSnapshotPatchFromCurrentPatch(
  patch: CurrentDotaPatchSnapshot,
): MechanicSnapshotPatch {
  if (patch.state === 'unknown') {
    return { state: 'unknown', reason: patch.reason }
  }
  return {
    state: 'known',
    version: patch.version,
    source: 'steam-news',
    sourceUrl: patch.sourceUrl,
    publishedAt: patch.publishedAt,
  }
}

/** Rules are disabled unless an Ability Draft-specific verification opts in. */
export function defaultMechanicRuleAdApplicability(
  reason = 'This rule has not been explicitly verified for Ability Draft.',
): MechanicRuleAdApplicability {
  return {
    state: 'disabled',
    adApplicable: false,
    reasonCode: 'not_verified_for_ability_draft',
    reason,
  }
}

export function isMechanicRuleAdApplicable(applicability: MechanicRuleAdApplicability): boolean {
  return (
    applicability.state === 'verified' &&
    applicability.adApplicable === true &&
    isNonEmptyString(applicability.verifiedPatch) &&
    isHttpsUrl(applicability.sourceUrl)
  )
}

function pairMatches(
  left: readonly [MechanicAbilitySlotIndex, MechanicAbilitySlotIndex],
  right: readonly MechanicAbilitySlotIndex[],
): boolean {
  return (
    right.length === 2 &&
    ((left[0] === right[0] && left[1] === right[1]) ||
      (left[0] === right[1] && left[1] === right[0]))
  )
}

/**
 * Fail-closed numerical gate. Unknown patch/model/slot identity blocks only a
 * rule that depends on that information. Slot and pair quarantines do not
 * poison unrelated abilities elsewhere in the same build.
 */
function isMechanicSnapshotContextEligible(
  snapshot: AbilityDraftMechanicSnapshot,
  options: MechanicNumericBonusEligibilityOptions,
): boolean {
  if (snapshot.patch.state !== 'known') return false
  if (options.requiresModelInnate && !options.requiresModelIdentity) return false

  if (options.requiresModelIdentity) {
    if (
      snapshot.model.recognition.state !== 'recognized' ||
      snapshot.model.modelHeroId.state !== 'known' ||
      snapshot.model.heroName.state !== 'known'
    ) {
      return false
    }
    if (snapshot.quarantine.some((entry) => entry.target.scope === 'model')) return false
  }

  if (options.requiresModelInnate) {
    const innate = snapshot.model.innate
    if (
      innate.state !== 'known' ||
      innate.verifiedPatch !== snapshot.patch.version ||
      !isHttpsUrl(innate.sourceUrl)
    ) {
      return false
    }
  }

  const uniqueSlots = [...new Set(options.slotIndexes)]
  if (
    uniqueSlots.length !== options.slotIndexes.length ||
    uniqueSlots.length > 2 ||
    (uniqueSlots.length === 0 && !options.requiresModelIdentity)
  ) {
    return false
  }

  for (const slotIndex of uniqueSlots) {
    if (!MECHANIC_ABILITY_SLOT_INDEXES.includes(slotIndex)) return false
    const slot = snapshot.abilities[slotIndex]
    if (
      slot.state !== 'picked' ||
      slot.recognition.state !== 'recognized' ||
      slot.abilityId.state !== 'known' ||
      slot.abilityName.state !== 'known' ||
      (options.requiresAbilitySourceHeroIdentity && slot.sourceHeroId.state !== 'known')
    ) {
      return false
    }
    if (
      snapshot.quarantine.some(
        (entry) => entry.target.scope === 'ability_slot' && entry.target.slotIndex === slotIndex,
      )
    ) {
      return false
    }
  }

  if (uniqueSlots.length === 2) {
    const pair = uniqueSlots as [MechanicAbilitySlotIndex, MechanicAbilitySlotIndex]
    if (
      snapshot.quarantine.some(
        (entry) =>
          entry.target.scope === 'ability_pair' && pairMatches(entry.target.slotIndexes, pair),
      )
    ) {
      return false
    }
  }

  return true
}

/**
 * The only public gate for a numeric rule bonus. Ability Draft applicability
 * must be explicitly verified for the exact patch in the input snapshot.
 */
export function isMechanicNumericBonusEligible(
  applicability: MechanicRuleAdApplicability,
  snapshot: AbilityDraftMechanicSnapshot,
  options: MechanicNumericBonusEligibilityOptions,
): boolean {
  if (
    applicability.state !== 'verified' ||
    applicability.adApplicable !== true ||
    !isNonEmptyString(applicability.verifiedPatch) ||
    !isHttpsUrl(applicability.sourceUrl) ||
    snapshot.patch.state !== 'known' ||
    applicability.verifiedPatch !== snapshot.patch.version
  ) {
    return false
  }

  return isMechanicSnapshotContextEligible(snapshot, options)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function isHttpsUrl(value: unknown): value is string {
  return typeof value === 'string' && /^https:\/\/[a-z0-9.-]+(?:\/|$)/i.test(value)
}

function fieldState(value: unknown): unknown {
  return isRecord(value) ? value.state : undefined
}

function isKnownValue<T>(
  value: unknown,
  predicate: (candidate: unknown) => candidate is T,
): value is { state: 'known'; value: T } {
  return isRecord(value) && value.state === 'known' && predicate(value.value)
}

function validateSnapshotValue(
  value: unknown,
  path: string,
  predicate: (candidate: unknown) => boolean,
  issues: MechanicSnapshotValidationIssue[],
): void {
  if (!isRecord(value)) {
    issues.push({ path, message: 'Value must be an explicit known/unknown/not_applicable object.' })
    return
  }
  if (value.state === 'known') {
    if (!predicate(value.value)) {
      issues.push({ path, message: 'Known value is malformed.' })
    }
    return
  }
  if (value.state === 'unknown') {
    if (!isNonEmptyString(value.reason)) {
      issues.push({ path: `${path}.reason`, message: 'Unknown values require a reason.' })
    }
    return
  }
  if (value.state !== 'not_applicable') {
    issues.push({ path: `${path}.state`, message: 'Unknown value state.' })
  }
}

function validateRecognition(
  value: unknown,
  path: string,
  allowedSources: readonly string[],
  allowNotApplicable: boolean,
  issues: MechanicSnapshotValidationIssue[],
): void {
  if (!isRecord(value) || typeof value.state !== 'string') {
    issues.push({ path, message: 'Recognition status is required.' })
    return
  }
  if (value.state === 'unknown') {
    if (!isNonEmptyString(value.reason)) {
      issues.push({ path: `${path}.reason`, message: 'Unknown recognition requires a reason.' })
    }
    return
  }
  if (value.state === 'not_applicable') {
    if (!allowNotApplicable) {
      issues.push({ path, message: 'Recognition cannot be not_applicable here.' })
    }
    return
  }
  if (value.state !== 'recognized' && value.state !== 'ambiguous') {
    issues.push({ path: `${path}.state`, message: 'Unknown recognition state.' })
    return
  }
  if (!isFiniteNumber(value.confidence) || value.confidence <= 0 || value.confidence > 1) {
    issues.push({
      path: `${path}.confidence`,
      message: 'Recognition confidence must be a finite value between 0 and 1.',
    })
  }
  if (typeof value.source !== 'string' || !allowedSources.includes(value.source)) {
    issues.push({ path: `${path}.source`, message: 'Recognition source is unsupported.' })
  }
  if (value.state === 'ambiguous' && !isNonEmptyString(value.reason)) {
    issues.push({ path: `${path}.reason`, message: 'Ambiguous recognition requires a reason.' })
  }
}

function validatePatch(value: unknown, issues: MechanicSnapshotValidationIssue[]): void {
  if (!isRecord(value) || typeof value.state !== 'string') {
    issues.push({ path: 'patch', message: 'Patch context is required.' })
    return
  }
  if (value.state === 'unknown') {
    if (!isNonEmptyString(value.reason)) {
      issues.push({ path: 'patch.reason', message: 'Unknown patch requires a reason.' })
    }
    return
  }
  if (value.state !== 'known') {
    issues.push({ path: 'patch.state', message: 'Unknown patch state.' })
    return
  }
  if (!isNonEmptyString(value.version) || !/^\d+\.\d+[a-z]?$/i.test(value.version)) {
    issues.push({ path: 'patch.version', message: 'Patch version is required.' })
  }
  if (value.source !== 'steam-news' && value.source !== 'mechanic-fact-manifest') {
    issues.push({ path: 'patch.source', message: 'Patch source must be authoritative.' })
  }
  if (
    !isHttpsUrl(value.sourceUrl) ||
    !isNonEmptyString(value.publishedAt) ||
    !Number.isFinite(Date.parse(value.publishedAt))
  ) {
    issues.push({ path: 'patch', message: 'Known patch requires sourceUrl and publishedAt.' })
  }
}

function validateModel(value: unknown, issues: MechanicSnapshotValidationIssue[]): void {
  if (!isRecord(value)) {
    issues.push({ path: 'model', message: 'Hero model snapshot is required.' })
    return
  }
  validateSnapshotValue(
    value.modelHeroId,
    'model.modelHeroId',
    (candidate) => Number.isInteger(candidate) && Number(candidate) > 0,
    issues,
  )
  validateSnapshotValue(value.heroName, 'model.heroName', isNonEmptyString, issues)
  validateRecognition(
    value.recognition,
    'model.recognition',
    ['hero_defining_ability', 'model_tile', 'manual_review'],
    false,
    issues,
  )

  if (
    isRecord(value.recognition) &&
    value.recognition.state === 'recognized' &&
    (!isKnownValue(
      value.modelHeroId,
      (candidate): candidate is number => Number.isInteger(candidate) && Number(candidate) > 0,
    ) ||
      !isKnownValue(value.heroName, isNonEmptyString))
  ) {
    issues.push({
      path: 'model',
      message: 'A recognized model must have a known hero ID and internal name.',
    })
  }

  if (!isRecord(value.baseStats)) {
    issues.push({ path: 'model.baseStats', message: 'Model base stats are required.' })
  } else {
    validateSnapshotValue(
      value.baseStats.primaryAttribute,
      'model.baseStats.primaryAttribute',
      (candidate) =>
        candidate === 'str' || candidate === 'agi' || candidate === 'int' || candidate === 'all',
      issues,
    )
    for (const field of [
      'strength',
      'agility',
      'intelligence',
      'strengthGain',
      'agilityGain',
      'intelligenceGain',
      'baseArmor',
      'baseHealth',
      'baseMana',
      'baseAttackMin',
      'baseAttackMax',
      'attackRate',
      'projectileSpeed',
      'moveSpeed',
    ] as const) {
      validateSnapshotValue(
        value.baseStats[field],
        `model.baseStats.${field}`,
        (candidate) => isFiniteNumber(candidate) && candidate >= 0,
        issues,
      )
    }
  }

  if (!isRecord(value.attack)) {
    issues.push({ path: 'model.attack', message: 'Attack profile is required.' })
  } else {
    validateSnapshotValue(
      value.attack.attackType,
      'model.attack.attackType',
      (candidate) => candidate === 'Melee' || candidate === 'Ranged',
      issues,
    )
    validateSnapshotValue(
      value.attack.attackRange,
      'model.attack.attackRange',
      (candidate) => isFiniteNumber(candidate) && candidate >= 0,
      issues,
    )
  }

  if (!isRecord(value.innate) || typeof value.innate.state !== 'string') {
    issues.push({ path: 'model.innate', message: 'Innate identity must be explicit.' })
  } else if (value.innate.state === 'known') {
    if (
      !isNonEmptyString(value.innate.name) ||
      !isNonEmptyString(value.innate.verifiedPatch) ||
      !isHttpsUrl(value.innate.sourceUrl)
    ) {
      issues.push({
        path: 'model.innate',
        message: 'Known innate requires a name, reviewed patch and evidence URL.',
      })
    }
  } else if (value.innate.state === 'unknown') {
    if (!isNonEmptyString(value.innate.reason)) {
      issues.push({ path: 'model.innate.reason', message: 'Unknown innate requires a reason.' })
    }
  } else {
    issues.push({ path: 'model.innate.state', message: 'Unknown innate state.' })
  }
}

function validateAbilitySlot(
  value: unknown,
  expectedIndex: MechanicAbilitySlotIndex,
  issues: MechanicSnapshotValidationIssue[],
): void {
  const path = `abilities[${expectedIndex}]`
  if (!isRecord(value)) {
    issues.push({ path, message: 'Ability slot must be an object.' })
    return
  }
  if (value.slotIndex !== expectedIndex) {
    issues.push({ path: `${path}.slotIndex`, message: 'Slots must be ordered from 0 to 3.' })
  }
  if (
    value.state !== 'picked' &&
    value.state !== 'empty_unselected' &&
    value.state !== 'unknown' &&
    value.state !== 'not_scanned'
  ) {
    issues.push({ path: `${path}.state`, message: 'Unknown ability-slot state.' })
  }

  validateSnapshotValue(
    value.abilityId,
    `${path}.abilityId`,
    (candidate) => Number.isInteger(candidate) && Number(candidate) > 0,
    issues,
  )
  validateSnapshotValue(value.abilityName, `${path}.abilityName`, isNonEmptyString, issues)
  validateSnapshotValue(
    value.sourceHeroId,
    `${path}.sourceHeroId`,
    (candidate) => Number.isInteger(candidate) && Number(candidate) > 0,
    issues,
  )
  validateRecognition(
    value.recognition,
    `${path}.recognition`,
    ['classifier', 'template_match', 'manual_review'],
    true,
    issues,
  )

  if (value.state === 'picked') {
    if (
      !isKnownValue(value.abilityName, isNonEmptyString) ||
      !isRecord(value.recognition) ||
      (value.recognition.state !== 'recognized' && value.recognition.state !== 'ambiguous') ||
      fieldState(value.abilityId) === 'not_applicable' ||
      fieldState(value.sourceHeroId) === 'not_applicable'
    ) {
      issues.push({
        path,
        message: 'Picked slots require a recognized ability name and applicable identity fields.',
      })
    }
  } else if (value.state === 'empty_unselected') {
    if (
      fieldState(value.abilityId) !== 'not_applicable' ||
      fieldState(value.abilityName) !== 'not_applicable' ||
      fieldState(value.sourceHeroId) !== 'not_applicable' ||
      !isRecord(value.recognition) ||
      value.recognition.state !== 'not_applicable'
    ) {
      issues.push({
        path,
        message: 'Empty unselected slots must not carry a guessed ability identity.',
      })
    }
  } else if (value.state === 'not_scanned') {
    if (
      fieldState(value.abilityId) !== 'unknown' ||
      fieldState(value.abilityName) !== 'unknown' ||
      fieldState(value.sourceHeroId) !== 'unknown' ||
      !isRecord(value.recognition) ||
      value.recognition.state !== 'unknown'
    ) {
      issues.push({
        path,
        message: 'Not-scanned slots must remain explicitly unknown.',
      })
    }
  } else if (
    !isRecord(value.recognition) ||
    (value.recognition.state !== 'unknown' && value.recognition.state !== 'ambiguous')
  ) {
    issues.push({
      path,
      message: 'Unknown slots require unknown or ambiguous recognition.',
    })
  }
}

function validateQuarantine(
  value: unknown,
  index: number,
  issues: MechanicSnapshotValidationIssue[],
): void {
  const path = `quarantine[${index}]`
  if (
    !isRecord(value) ||
    !isRecord(value.target) ||
    !isNonEmptyString(value.reasonCode) ||
    !isNonEmptyString(value.reason) ||
    ![
      'tooltip_occlusion',
      'ocr_ambiguity',
      'model_identity_conflict',
      'ability_catalog_mismatch',
      'dependency_unresolved',
      'manual_review',
      'other',
    ].includes(String(value.reasonCode)) ||
    !['scanner', 'catalog', 'mechanic_validator', 'manual_review'].includes(String(value.source))
  ) {
    issues.push({ path, message: 'Quarantine record is malformed.' })
    return
  }
  const target = value.target
  if (target.scope === 'model') return
  if (target.scope === 'ability_slot') {
    if (!MECHANIC_ABILITY_SLOT_INDEXES.includes(target.slotIndex as MechanicAbilitySlotIndex)) {
      issues.push({ path: `${path}.target.slotIndex`, message: 'Unknown ability slot.' })
    }
    return
  }
  if (target.scope === 'ability_pair') {
    const slots = target.slotIndexes
    if (
      !Array.isArray(slots) ||
      slots.length !== 2 ||
      slots[0] === slots[1] ||
      !slots.every((slot) =>
        MECHANIC_ABILITY_SLOT_INDEXES.includes(slot as MechanicAbilitySlotIndex),
      )
    ) {
      issues.push({
        path: `${path}.target.slotIndexes`,
        message: 'Ability-pair quarantine requires two distinct valid slot indexes.',
      })
    }
    return
  }
  issues.push({ path: `${path}.target.scope`, message: 'Unknown quarantine scope.' })
}

export function validateAbilityDraftMechanicSnapshot(
  value: unknown,
): MechanicSnapshotValidationResult {
  const issues: MechanicSnapshotValidationIssue[] = []
  if (!isRecord(value)) {
    return { valid: false, issues: [{ path: '$', message: 'Snapshot must be an object.' }] }
  }
  if (value.schemaVersion !== MECHANIC_DRAFT_SNAPSHOT_SCHEMA_VERSION) {
    issues.push({ path: 'schemaVersion', message: 'Unsupported mechanic snapshot schema version.' })
  }
  if (value.mode !== 'ability_draft') {
    issues.push({ path: 'mode', message: 'Snapshot mode must be ability_draft.' })
  }

  validatePatch(value.patch, issues)
  validateModel(value.model, issues)

  const abilities = value.abilities
  if (!Array.isArray(abilities) || abilities.length !== 4) {
    issues.push({ path: 'abilities', message: 'Exactly four ability slots are required.' })
  } else {
    MECHANIC_ABILITY_SLOT_INDEXES.forEach((slotIndex) =>
      validateAbilitySlot(abilities[slotIndex], slotIndex, issues),
    )
  }

  const quarantine = value.quarantine
  if (!Array.isArray(quarantine)) {
    issues.push({ path: 'quarantine', message: 'Quarantine must be an array.' })
  } else {
    quarantine.forEach((entry, index) => validateQuarantine(entry, index, issues))
  }

  return { valid: issues.length === 0, issues }
}

export function isAbilityDraftMechanicSnapshot(
  value: unknown,
): value is AbilityDraftMechanicSnapshot {
  return validateAbilityDraftMechanicSnapshot(value).valid
}

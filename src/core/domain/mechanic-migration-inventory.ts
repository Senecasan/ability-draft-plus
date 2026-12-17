import { ABILITY_INTERACTION_RULES } from './ability-interaction-rules'
import type { AbilityInteractionRule } from './ability-interaction-engine'
import { DRAFT_PLAN_KINDS, type DraftPlanKind } from './draft-plan-engine'
import { INNATE_RULES } from './innate-rules'
import type { InnateRule } from './innate-engine'
import type { AbilityStatusFact } from './ability-effect-model'
import {
  INNATE_ABILITY_MECHANICS,
  type AbilityMechanicKind,
  type InnateAbilityMechanic,
} from './innate-ability-mechanics'
import {
  buildLegacyParityAudit,
  type LegacyParitySourceFamily,
  type LegacyParityStatus,
} from './legacy-mechanic-parity-audit'

// @DEV-GUIDE: Build an evidence-first inventory of legacy mechanics and parity.
// Unknown fields remain unknown; this report never activates canonical matching.

// Keep this closed list aligned with AbilityMechanicKind. Missing fact kinds
// are research gaps, not assertions that the game has no such mechanics.
const MECHANIC_KINDS: readonly AbilityMechanicKind[] = [
  'illusion',
  'summon',
  'clone',
  'damage',
  'attack_modifier',
  'aura',
  'buff',
  'debuff',
  'heal',
  'shield',
  'dispel',
  'reposition',
  'projectile',
  'channel',
  'transformation',
  'ability_grant',
  'ability_dependency',
  'resource_interaction',
  'cooldown_interaction',
]

const FACT_FIELDS = [
  'copySource',
  'targetTeam',
  'dispelStrength',
  'unitType',
  'affectedUnitTypes',
  'effects',
  'statusEffects',
  'targetStatusInteractions',
  'resourceName',
  'cooldownResetExclusions',
  'triggersOnCastEffect',
  'damageType',
  'damageMechanism',
  'damageAttribution',
  'damageEventProperties',
  'damageTickIntervalSeconds',
  'damageTickFirstIntervalSeconds',
  'damageTickCountByLevel',
  'eventCounters',
  'strong',
  'upgrade',
  'variantAbilityName',
  'requiredHeroModel',
  'modelRestrictedBehavior',
  'transformationId',
  'transformationState',
  'requiredAbilities',
  'availableInAbilityDraft',
] as const satisfies readonly (keyof InnateAbilityMechanic)[]

export type MechanicFactField = (typeof FACT_FIELDS)[number]
export type InnateRuleScope = NonNullable<InnateRule['scope']> | 'hero_model'

export type MechanicCoverageStatus = 'documented' | 'partial' | 'unknown' | 'not_applicable'

export const LEGACY_RULE_DIMENSIONS = [
  'trigger',
  'effect',
  'target',
  'attribution',
  'ownership',
  'dependencies',
  'upgradeGate',
  'exceptions',
  'patchMode',
  'evidence',
] as const

export type LegacyRuleDimension = (typeof LEGACY_RULE_DIMENSIONS)[number]

const COVERAGE_STATUSES: readonly MechanicCoverageStatus[] = [
  'documented',
  'partial',
  'unknown',
  'not_applicable',
]

export interface MechanicDimensionCoverage {
  status: MechanicCoverageStatus
  /** Values copied or summarized from a typed registry field or reviewed rule. */
  values: readonly string[]
  /** Explicit limits; an omitted source field is never interpreted as false. */
  limitations: readonly string[]
}

export type LegacyRuleDimensionCoverage = Readonly<
  Record<LegacyRuleDimension, MechanicDimensionCoverage>
>

export interface AbilityInteractionRuleInventoryItem {
  id: string
  reactorAbilityNames: readonly string[]
  interactionNameKey: string
  sourceTrigger: AbilityInteractionRule['sourceTrigger']
  sourceDamageAttribution: AbilityInteractionRule['sourceDamageAttribution']
  sourceDamageMechanisms: AbilityInteractionRule['sourceDamageMechanisms']
  sourceTargetTeams: AbilityInteractionRule['sourceTargetTeams']
  targetDebuffRequired: boolean | null
  targetStatusIdsRequired: readonly string[]
  requiredAbilities: readonly string[]
  requiredUpgrade: AbilityInteractionRule['requiredUpgrade'] | null
  excludedDamageProperties: NonNullable<AbilityInteractionRule['excludedDamageProperties']>
  excludedSourceAbilityNames: readonly string[]
  procDamagePerEventByLevel: readonly number[] | null
  procDamagePerStackByLevel: readonly number[] | null
  maxStacks: number | null
  verifiedPatch: string
  evidence: string
}

export interface InnateRuleInventoryItem {
  id: string
  heroName: string
  innateName: string
  effect: InnateRule['effect']
  scope: InnateRuleScope
  selectionKinds: readonly (
    | 'exact_ability'
    | 'ability_tags'
    | 'mechanic_selector'
    | 'rule_level_only'
  )[]
  abilityNames: readonly string[]
  allTags: readonly string[]
  anyTags: readonly string[]
  excludedAbilityNames: readonly string[]
  mechanicSelectorKinds: readonly AbilityMechanicKind[]
  mechanicSelectors: NonNullable<InnateRule['mechanicSelectors']>
  grantedByAbilityNames: readonly string[]
  verifiedPatch: string
  hasEvidence: boolean
}

export interface AbilityMechanicFactInventoryItem {
  abilityName: string
  factIndex: number
  factId: string
  kind: AbilityMechanicKind
  trigger: InnateAbilityMechanic['trigger']
  verifiedPatch: string
  availableInAbilityDraft: boolean | null
  populatedFields: readonly MechanicFactField[]
  hasEvidence: boolean
  evidence: string
}

export type InventorySourceField<T> =
  | { state: 'present'; value: T }
  | { state: 'omitted' }

export interface StatusMechanicInventoryItem {
  abilityName: string
  factIndex: number
  factId: string
  statusIndex: number
  sourceFactKind: AbilityMechanicKind
  trigger: InnateAbilityMechanic['trigger']
  verifiedPatch: string
  availableInAbilityDraft: boolean | null
  statusId: string
  statusType: AbilityStatusFact['type']
  disposition: AbilityStatusFact['disposition']
  /** Status-level side; omitted remains distinct from the parent fact's target. */
  targetTeam: InventorySourceField<NonNullable<AbilityStatusFact['targetTeam']>>
  /** Parent mechanic side is retained separately and is not copied into targetTeam. */
  sourceFactTargetTeam: InventorySourceField<
    NonNullable<InnateAbilityMechanic['targetTeam']>
  >
  targetScope: InventorySourceField<NonNullable<AbilityStatusFact['targetScope']>>
  dispel: InventorySourceField<NonNullable<AbilityStatusFact['dispel']>>
  debuffImmunity: InventorySourceField<NonNullable<AbilityStatusFact['debuffImmunity']>>
  statusResistanceAffectsDuration: InventorySourceField<boolean>
  stacking: InventorySourceField<NonNullable<AbilityStatusFact['stacking']>>
  durationSecondsByLevel: InventorySourceField<readonly number[]>
  magnitude: InventorySourceField<NonNullable<AbilityStatusFact['magnitude']>>
  conditions: InventorySourceField<NonNullable<AbilityStatusFact['conditions']>>
  evidence: string
}

export interface StatusRelationshipInventoryItem {
  abilityName: string
  factIndex: number
  factId: string
  sourceFactKind: AbilityMechanicKind
  trigger: InnateAbilityMechanic['trigger']
  selectorKind: 'status_id' | 'status_type' | 'status_family'
  selectorValue: string
  relationship: NonNullable<InnateAbilityMechanic['targetStatusInteractions']>[number]['relationship']
  targetTeam: InventorySourceField<
    NonNullable<NonNullable<InnateAbilityMechanic['targetStatusInteractions']>[number]['targetTeam']>
  >
  disposition: InventorySourceField<
    NonNullable<NonNullable<InnateAbilityMechanic['targetStatusInteractions']>[number]['disposition']>
  >
  evidence: string
}

export interface DispelMechanicInventoryItem {
  abilityName: string
  factIndex: number
  factId: string
  trigger: InnateAbilityMechanic['trigger']
  targetTeam: InventorySourceField<NonNullable<InnateAbilityMechanic['targetTeam']>>
  dispelStrength: InventorySourceField<NonNullable<InnateAbilityMechanic['dispelStrength']>>
  verifiedPatch: string
  availableInAbilityDraft: boolean | null
  evidence: string
}

export interface StatusMechanicsInventory {
  statusBearingFactCount: number
  statusRecordCount: number
  uniqueStatusIdCount: number
  records: readonly StatusMechanicInventoryItem[]
  relationshipCount: number
  relationships: readonly StatusRelationshipInventoryItem[]
  dispelFactCount: number
  dispelFacts: readonly DispelMechanicInventoryItem[]
}

export interface DraftPlanFamilyMechanicsInventory {
  id: DraftPlanKind
  title: string
  description: string
  sourceFacts: readonly string[]
  candidateFacts: readonly string[]
  matchSemantics: readonly string[]
  gates: readonly string[]
  confidencePolicy: readonly string[]
  failClosedBehavior: readonly string[]
  knownGaps: readonly string[]
  parityStatus: LegacyParityStatus
  implementationRefs: readonly string[]
  testRefs: readonly string[]
}

export interface LegacyRuleInventoryMatrixEntry {
  family: LegacyParitySourceFamily
  id: string
  label: string
  parityStatus: LegacyParityStatus
  dimensions: LegacyRuleDimensionCoverage
  evidenceRefs: readonly string[]
  sourceRefs: readonly string[]
  openQuestions: readonly string[]
}

export interface LegacyRuleInventoryMatrix {
  entryCount: number
  byFamily: {
    abilityInteractionRules: number
    innateRules: number
    draftPlanFamilies: number
  }
  dimensionStatusCounts: Readonly<
    Record<LegacyRuleDimension, Readonly<Record<MechanicCoverageStatus, number>>>
  >
  entries: readonly LegacyRuleInventoryMatrixEntry[]
  draftPlanFamilies: readonly DraftPlanFamilyMechanicsInventory[]
  reactiveDamageSourceCoverage: {
    damageFactCount: number
    fullyAnnotatedDamageFactCount: number
    incompleteDamageFactCount: number
    verifiedRuleSourceStateCases: number
    scope: 'current_curated_damage_facts_only_not_all_ability_sources'
  }
  nextFamilyCandidate: {
    family: 'statusFollowup_and_statusCounter'
    rationale: string
    caveat: string
  }
}

export interface MechanicMigrationInventory {
  abilityInteractions: {
    count: number
    rules: readonly AbilityInteractionRuleInventoryItem[]
  }
  innateRules: {
    count: number
    byScope: Readonly<Record<InnateRuleScope, number>>
    rules: readonly InnateRuleInventoryItem[]
  }
  abilityMechanics: {
    registryAbilityCount: number
    abilityDraftAbilityCount: number
    unavailableAbilityNames: readonly string[]
    factCount: number
    countsByKind: Readonly<Record<string, number>>
    fieldsPresentByFactCount: Readonly<Record<MechanicFactField, number>>
    facts: readonly AbilityMechanicFactInventoryItem[]
    kindsWithoutFacts: readonly AbilityMechanicKind[]
  }
  draftPlanKinds: readonly DraftPlanKind[]
  statusMechanics: StatusMechanicsInventory
  legacyRuleMatrix: LegacyRuleInventoryMatrix
}

function sourceField<T>(value: T | undefined): InventorySourceField<T> {
  return value === undefined ? { state: 'omitted' } : { state: 'present', value }
}

function buildStatusMechanicsInventory(): StatusMechanicsInventory {
  const sourceFacts = Object.entries(INNATE_ABILITY_MECHANICS).flatMap(
    ([abilityName, entries]) =>
      entries.map((mechanic, factIndex) => ({
        abilityName,
        mechanic,
        factIndex,
        factId: `${abilityName}:${factIndex}:${mechanic.kind}`,
      })),
  )
  const statusFacts = sourceFacts.filter(({ mechanic }) => mechanic.statusEffects !== undefined)
  const records = statusFacts.flatMap(({ abilityName, mechanic, factIndex, factId }) =>
    (mechanic.statusEffects ?? []).map((status, statusIndex) => ({
      abilityName,
      factIndex,
      factId,
      statusIndex,
      sourceFactKind: mechanic.kind,
      trigger: mechanic.trigger,
      verifiedPatch: mechanic.verifiedPatch,
      availableInAbilityDraft: mechanic.availableInAbilityDraft ?? null,
      statusId: status.id,
      statusType: status.type,
      disposition: status.disposition,
      targetTeam: sourceField(status.targetTeam),
      sourceFactTargetTeam: sourceField(mechanic.targetTeam),
      targetScope: sourceField(status.targetScope),
      dispel: sourceField(status.dispel),
      debuffImmunity: sourceField(status.debuffImmunity),
      statusResistanceAffectsDuration: sourceField(status.statusResistanceAffectsDuration),
      stacking: sourceField(status.stacking),
      durationSecondsByLevel: sourceField(status.durationSecondsByLevel),
      magnitude: sourceField(status.magnitude),
      conditions: sourceField(status.conditions),
      evidence: mechanic.evidence,
    })),
  )
  const relationships = sourceFacts.flatMap(
    ({ abilityName, mechanic, factIndex, factId }) =>
      (mechanic.targetStatusInteractions ?? []).map((interaction) => {
        if (interaction.statusId !== undefined) {
          return {
            abilityName,
            factIndex,
            factId,
            sourceFactKind: mechanic.kind,
            trigger: mechanic.trigger,
            selectorKind: 'status_id' as const,
            selectorValue: interaction.statusId,
            relationship: interaction.relationship,
            targetTeam: sourceField(interaction.targetTeam),
            disposition: sourceField(interaction.disposition),
            evidence: mechanic.evidence,
          }
        }
        if (interaction.statusType !== undefined) {
          return {
            abilityName,
            factIndex,
            factId,
            sourceFactKind: mechanic.kind,
            trigger: mechanic.trigger,
            selectorKind: 'status_type' as const,
            selectorValue: interaction.statusType,
            relationship: interaction.relationship,
            targetTeam: sourceField(interaction.targetTeam),
            disposition: sourceField(interaction.disposition),
            evidence: mechanic.evidence,
          }
        }
        if (interaction.statusFamily !== undefined) {
          return {
            abilityName,
            factIndex,
            factId,
            sourceFactKind: mechanic.kind,
            trigger: mechanic.trigger,
            selectorKind: 'status_family' as const,
            selectorValue: interaction.statusFamily,
            relationship: interaction.relationship,
            targetTeam: sourceField(interaction.targetTeam),
            disposition: sourceField(interaction.disposition),
            evidence: mechanic.evidence,
          }
        }
        throw new Error(
          `Target-status interaction on ${factId} does not define an exact, type or family selector.`,
        )
      }),
  )
  const dispelFacts = sourceFacts
    .filter(({ mechanic }) => mechanic.kind === 'dispel')
    .map(({ abilityName, mechanic, factIndex, factId }) => ({
      abilityName,
      factIndex,
      factId,
      trigger: mechanic.trigger,
      targetTeam: sourceField(mechanic.targetTeam),
      dispelStrength: sourceField(mechanic.dispelStrength),
      verifiedPatch: mechanic.verifiedPatch,
      availableInAbilityDraft: mechanic.availableInAbilityDraft ?? null,
      evidence: mechanic.evidence,
    }))

  return {
    statusBearingFactCount: statusFacts.length,
    statusRecordCount: records.length,
    uniqueStatusIdCount: new Set(records.map(({ statusId }) => statusId)).size,
    records,
    relationshipCount: relationships.length,
    relationships,
    dispelFactCount: dispelFacts.length,
    dispelFacts,
  }
}

function unique<T>(values: readonly T[]): T[] {
  return [...new Set(values)]
}

function dimension(
  status: MechanicCoverageStatus,
  values: readonly string[] = [],
  limitations: readonly string[] = [],
): MechanicDimensionCoverage {
  return { status, values: unique(values), limitations }
}

function evidenceUrls(evidence: string): string[] {
  return unique(
    evidence.match(/https?:\/\/[^\s)]+/g)?.map((url) => url.replace(/[.,]+$/, '')) ?? [],
  )
}

function selectionKindsForRule(rule: InnateRule): InnateRuleInventoryItem['selectionKinds'] {
  const kinds: InnateRuleInventoryItem['selectionKinds'][number][] = []
  if (rule.abilityNames?.length) kinds.push('exact_ability')
  if (rule.allTags?.length || rule.anyTags?.length) kinds.push('ability_tags')
  if (rule.mechanicSelectors?.length) kinds.push('mechanic_selector')
  if (kinds.length === 0) kinds.push('rule_level_only')
  return kinds
}

function inventoryAbilityInteractionRule(
  rule: AbilityInteractionRule,
): AbilityInteractionRuleInventoryItem {
  return {
    id: rule.id,
    reactorAbilityNames: [...rule.reactorAbilityNames],
    interactionNameKey: rule.interactionNameKey,
    sourceTrigger: rule.sourceTrigger,
    sourceDamageAttribution: rule.sourceDamageAttribution,
    sourceDamageMechanisms: [...rule.sourceDamageMechanisms],
    sourceTargetTeams: [...rule.sourceTargetTeams],
    targetDebuffRequired: rule.targetDebuffRequired ?? null,
    targetStatusIdsRequired: [...(rule.targetStatusIdsRequired ?? [])],
    requiredAbilities: [...(rule.requiredAbilities ?? [])],
    requiredUpgrade: rule.requiredUpgrade ?? null,
    excludedDamageProperties: [...(rule.excludedDamageProperties ?? [])],
    excludedSourceAbilityNames: [...(rule.excludedSourceAbilityNames ?? [])],
    procDamagePerEventByLevel: rule.procDamagePerEventByLevel ?? null,
    procDamagePerStackByLevel: rule.procDamagePerStackByLevel ?? null,
    maxStacks: rule.maxStacks ?? null,
    verifiedPatch: rule.verifiedPatch,
    evidence: rule.evidence,
  }
}

function inventoryInnateRule(rule: InnateRule): InnateRuleInventoryItem {
  return {
    id: rule.id,
    heroName: rule.heroName,
    innateName: rule.innateName,
    effect: rule.effect,
    scope: rule.scope ?? 'hero_model',
    selectionKinds: selectionKindsForRule(rule),
    abilityNames: [...(rule.abilityNames ?? [])],
    allTags: [...(rule.allTags ?? [])],
    anyTags: [...(rule.anyTags ?? [])],
    excludedAbilityNames: [...(rule.excludedAbilityNames ?? [])],
    mechanicSelectorKinds: unique((rule.mechanicSelectors ?? []).map(({ kind }) => kind)),
    mechanicSelectors: [...(rule.mechanicSelectors ?? [])],
    grantedByAbilityNames: [...(rule.grantedByAbilityNames ?? [])],
    verifiedPatch: rule.verifiedPatch,
    hasEvidence: rule.evidence.trim().length > 0,
  }
}

function pairRuleDimensions(rule: AbilityInteractionRule): LegacyRuleDimensionCoverage {
  const hasProcValues =
    (rule.procDamagePerEventByLevel?.length ?? 0) > 0 ||
    (rule.procDamagePerStackByLevel?.length ?? 0) > 0
  const effectValues = [
    ...(rule.procDamagePerEventByLevel
      ? [`per-event damage by level: ${JSON.stringify(rule.procDamagePerEventByLevel)}`]
      : []),
    ...(rule.procDamagePerStackByLevel
      ? [`per-stack damage by level: ${JSON.stringify(rule.procDamagePerStackByLevel)}`]
      : []),
    ...(rule.maxStacks !== undefined ? [`maximum stacks: ${rule.maxStacks}`] : []),
  ]
  const targetValues = [
    ...rule.sourceTargetTeams.map((team) => `source target team: ${team}`),
    ...(rule.targetDebuffRequired === undefined
      ? []
      : [`target debuff required: ${rule.targetDebuffRequired}`]),
    ...(rule.targetStatusIdsRequired ?? []).map((status) => `required target status: ${status}`),
  ]
  const evidence = rule.evidence.trim()
  const urls = evidenceUrls(evidence)

  return {
    trigger: dimension('documented', [rule.sourceTrigger]),
    effect: dimension(
      hasProcValues ? 'documented' : 'unknown',
      effectValues,
      hasProcValues ? [] : ['No proc magnitude is recorded on this rule.'],
    ),
    target: dimension(
      rule.sourceTargetTeams.length > 0 &&
        (rule.targetDebuffRequired !== undefined || (rule.targetStatusIdsRequired?.length ?? 0) > 0)
        ? 'documented'
        : 'partial',
      targetValues,
      ['Other target eligibility restrictions must be evidenced separately; absence is unknown.'],
    ),
    attribution: dimension('documented', [rule.sourceDamageAttribution]),
    ownership: dimension(
      'partial',
      [`source event attribution: ${rule.sourceDamageAttribution}`],
      [
        'The rule identifies ability-owner damage attribution, but does not encode a complete controlled-unit, hero-seat or runtime owner-identity contract.',
      ],
    ),
    dependencies: dimension(
      rule.requiredAbilities?.length ? 'documented' : 'unknown',
      (rule.requiredAbilities ?? []).map((name) => `required companion ability: ${name}`),
      rule.requiredAbilities?.length
        ? []
        : [
            'No companion ability is listed; this inventory does not infer that no other gameplay dependency exists.',
          ],
    ),
    upgradeGate: dimension(
      rule.requiredUpgrade ? 'documented' : 'unknown',
      rule.requiredUpgrade ? [`required upgrade: ${rule.requiredUpgrade}`] : [],
      rule.requiredUpgrade ? [] : ['No requiredUpgrade value is recorded on this rule.'],
    ),
    exceptions: dimension(
      (rule.excludedDamageProperties?.length ?? 0) +
        (rule.excludedSourceAbilityNames?.length ?? 0) >
        0
        ? 'partial'
        : 'unknown',
      [
        ...(rule.excludedDamageProperties ?? []).map(
          (value) => `excluded event property: ${value}`,
        ),
        ...(rule.excludedSourceAbilityNames ?? []).map(
          (value) => `excluded source ability: ${value}`,
        ),
      ],
      [
        'Only enumerated exclusions are asserted; an absent exclusion is not treated as proof that no other exception exists.',
      ],
    ),
    patchMode: dimension(
      'partial',
      [`verified patch: ${rule.verifiedPatch}`, 'registry family: Ability Draft pair interaction'],
      [
        'The entry stores one verified patch, not a validity range or a runtime patch/mode predicate.',
      ],
    ),
    evidence: dimension(evidence.length > 0 && urls.length > 0 ? 'partial' : 'unknown', urls, [
      'Evidence is stored as free text; review date, reviewer, reproduction state and explicit negative evidence are not structured fields.',
    ]),
  }
}

function innateRuleDimensions(rule: InnateRule): LegacyRuleDimensionCoverage {
  const selectors = rule.mechanicSelectors ?? []
  const selectedTriggers = unique(selectors.flatMap((selector) => selector.triggers ?? []))
  const selectorTriggerCount = selectors.filter(
    (selector) => (selector.triggers?.length ?? 0) > 0,
  ).length
  const targetValues = selectors.flatMap((selector) => [
    ...(selector.unitTypes ?? []).map((value) => `unit type: ${value}`),
    ...(selector.copySources ?? []).map((value) => `copy source: ${value}`),
    ...(selector.targetTeams ?? []).map((value) => `target team: ${value}`),
    ...(selector.affectedTeams ?? []).map((value) => `affected team: ${value}`),
    ...(selector.damageTypes ?? []).map((value) => `damage type: ${value}`),
  ])
  const dependencyValues = [
    ...(rule.abilityNames ?? []).map((value) => `exact ability selector: ${value}`),
    ...(rule.grantedByAbilityNames ?? []).map((value) => `granting ability: ${value}`),
    ...selectors.flatMap((selector) =>
      (selector.abilityNames ?? []).map((value) => `selector ability: ${value}`),
    ),
    ...(rule.allTags ?? []).map((value) => `all-tag selector: ${value}`),
    ...(rule.anyTags ?? []).map((value) => `any-tag selector: ${value}`),
    ...(selectors.some((selector) => selector.requiresOnCastEffect)
      ? ['requires on-cast effect']
      : []),
  ]
  const scope = rule.scope ?? 'hero_model'
  const ownershipValues =
    scope === 'ability_granted'
      ? (rule.grantedByAbilityNames ?? []).map((name) => `granted by: ${name}`)
      : [`hero model: ${rule.heroName}`, `scope: ${scope}`]
  const hasExplicitOwner =
    scope === 'ability_granted' ? (rule.grantedByAbilityNames?.length ?? 0) > 0 : true
  const urls = evidenceUrls(rule.evidence)

  return {
    trigger: dimension(
      selectorTriggerCount === 0
        ? 'unknown'
        : selectorTriggerCount === selectors.length
          ? 'documented'
          : 'partial',
      selectedTriggers,
      selectorTriggerCount === selectors.length && selectors.length > 0
        ? []
        : [
            'At least one selector does not declare an explicit trigger; rule-level trigger semantics remain unknown.',
          ],
    ),
    effect: dimension(
      'partial',
      [`legacy effect category: ${rule.effect}`],
      [
        'The legacy effect enum is a category, not a typed sub-effect or complete magnitude/recipient contract; the parity audit records zero full typed effect mappings.',
      ],
    ),
    target: dimension(
      targetValues.length > 0 ? 'partial' : 'unknown',
      unique([...selectors.map((selector) => `selector kind: ${selector.kind}`), ...targetValues]),
      [
        'Selector target fields cover only the fields explicitly listed; exact affected units, team and exceptions remain incomplete where omitted.',
      ],
    ),
    attribution: dimension(
      'unknown',
      [],
      [
        'InnateRule selectors do not encode a complete event-source attribution or controlled-unit owner contract.',
      ],
    ),
    ownership: dimension(
      hasExplicitOwner ? 'documented' : 'unknown',
      ownershipValues,
      hasExplicitOwner
        ? []
        : ['Ability-granted scope has no explicit granting ability in this rule.'],
    ),
    dependencies: dimension(dependencyValues.length > 0 ? 'partial' : 'unknown', dependencyValues, [
      'Selectors and granting abilities describe match gates, but tag-only selectors remain discovery hints and do not establish verified mechanical dependencies.',
    ]),
    upgradeGate: dimension(
      'unknown',
      [],
      [
        'InnateRule has no per-rule required-upgrade field; no upgrade gate is inferred from its absence.',
      ],
    ),
    exceptions: dimension(
      (rule.excludedAbilityNames?.length ?? 0) > 0 ? 'documented' : 'unknown',
      (rule.excludedAbilityNames ?? []).map((name) => `excluded ability: ${name}`),
      (rule.excludedAbilityNames?.length ?? 0) > 0
        ? []
        : ['No excludedAbilityNames value is recorded; unlisted exceptions remain unknown.'],
    ),
    patchMode: dimension(
      'partial',
      [
        `verified patch: ${rule.verifiedPatch}`,
        `scope: ${scope}`,
        ...(rule.availableInAbilityDraft === undefined
          ? []
          : [`Ability Draft availability: ${rule.availableInAbilityDraft}`]),
      ],
      [
        'The entry records a verified patch and legacy scope, not a patch-validity range or complete mode predicate.',
      ],
    ),
    evidence: dimension(
      rule.evidence.trim().length > 0 && urls.length > 0 ? 'partial' : 'unknown',
      urls,
      [
        'Evidence is free text and is not a structured review record with date, reviewer, reproduction state and negative evidence.',
      ],
    ),
  }
}

const PLAN_FAMILY_DEFINITIONS: Readonly<
  Record<DraftPlanKind, Omit<DraftPlanFamilyMechanicsInventory, 'parityStatus'>>
> = {
  controlledUnits: {
    id: 'controlledUnits',
    title: 'Controlled-unit recipients',
    description:
      'Matches typed unit creation to drafted buffs/auras that affect the created unit class; a summon-tag fallback is surfaced only as a possible lead.',
    sourceFacts: [
      'Drafted buff/aura mechanics with both affectedUnitTypes and effects.',
      'Selected model innates whose legacy effect is mapped by the plan engine to attack speed, movement speed or survivability.',
    ],
    candidateFacts: [
      'Typed summon, illusion or clone mechanics are converted to controlled_summon, controlled_creep, familiar, hero_illusion, strong_illusion or hero_clone unit classes.',
      'When no typed created-unit class exists, a summon tag may produce a possible-only lead against controlled-unit source classes.',
    ],
    matchSemantics: [
      'Exact recipient unit-type intersection links source and candidate.',
      'Exact typed intersections return verified confidence; tag-only summon fallback returns possible confidence.',
    ],
    gates: [
      'Mechanic must not be explicitly unavailable in Ability Draft.',
      'requiredHeroModel must match the selected model and requiredAbilities must be drafted.',
      'Upgrade-tagged mechanics are excluded because this plan engine has no owned-upgrade snapshot.',
    ],
    confidencePolicy: [
      'verified for typed unit-class overlap.',
      'possible for tag-only summon fallback.',
    ],
    failClosedBehavior: [
      'No source/candidate unit-class intersection produces no exact plan.',
      'An unknown unit class is not promoted to a verified recipient.',
    ],
    knownGaps: [
      'The parity audit proves one typed controlled_summon path, not every controlled_summon, controlled_creep, familiar, illusion, strong_illusion and clone combination.',
      'Legacy model-innate buff sources are not supplied as canonical heroModelFacts in production.',
      'Owner/control exceptions and the complete negative matrix are not cross-engine tested.',
    ],
    implementationRefs: ['src/core/domain/draft-plan-engine.ts'],
    testRefs: [
      'tests/unit/core/domain/draft-plan-engine.test.ts',
      'tests/unit/core/domain/legacy-mechanic-parity.test.ts',
    ],
  },
  attackCarry: {
    id: 'attackCarry',
    title: 'Attack-carry heuristic',
    description:
      'Infers a right-click route from hero-affecting attack effects and a candidate steroid tag or typed attack_modifier.',
    sourceFacts: [
      'Drafted source effects must affect hero units and include critical_strike, attack_speed, attack_damage or lifesteal.',
      'Model-innate source effects are also considered when their legacy effect category maps to an attack-speed source.',
    ],
    candidateFacts: [
      'Candidate needs the steroid tag or a typed attack_modifier mechanic.',
      'spell_steroid alone is insufficient because it can describe spell-only or mixed steroids.',
    ],
    matchSemantics: [
      'A candidate is emitted when a right-click source exists and either the steroid tag or attack_modifier mechanic is present.',
      'The heuristic does not identify a fully typed attack event, recipient/owner relationship or quantitative attack effect.',
    ],
    gates: [
      'Source facts are read from the current drafted abilities and selected model.',
      'Typed mechanics still pass Ability Draft availability, model and required-ability gates.',
    ],
    confidencePolicy: ['Every emitted attackCarry result is inferred.'],
    failClosedBehavior: [
      'No hero-targeted attack effect means no plan.',
      'spell_steroid without steroid or attack_modifier does not produce a plan.',
    ],
    knownGaps: [
      'The canonical matcher has no attack_carry match kind or equivalent plan policy.',
      'The legacy path is a strategy heuristic, not a reviewed typed mechanical relationship.',
      'Mixed attack/spell steroid behavior and owner/target eligibility are not exhaustively represented.',
    ],
    implementationRefs: ['src/core/domain/draft-plan-engine.ts'],
    testRefs: ['tests/unit/core/domain/draft-plan-engine.test.ts'],
  },
  statusFollowup: {
    id: 'statusFollowup',
    title: 'Status follow-up',
    description:
      'Connects a drafted non-neutral status source to an unpicked candidate that explicitly requires or benefits from that status.',
    sourceFacts: [
      'Drafted ability statusEffects with a non-neutral disposition and a resolved ally/enemy target team.',
      'Status conditions are carried as condition notes.',
    ],
    candidateFacts: [
      'Candidate targetStatusInteractions select exactly one status ID, status type or status family.',
      'Candidate mechanics are filtered by Ability Draft availability, model and required-ability gates.',
    ],
    matchSemantics: [
      'Target team and optional status disposition must be compatible.',
      'Interaction relationship is retained as requires or benefits.',
      'Exact ID/type/family match kind is recorded; family matches are broader than exact IDs.',
    ],
    gates: [
      'Source status must have a non-neutral disposition and a known target team.',
      'Already drafted and enemy-held candidates are excluded.',
      'Upgrade-tagged mechanics are excluded when inventory is not available.',
    ],
    confidencePolicy: [
      'Verified for exact/type matching without condition notes.',
      'Inferred for family matching.',
      'Possible when source status conditions remain attached.',
    ],
    failClosedBehavior: [
      'Neutral statuses or statuses without a known team do not produce a follow-up.',
      'A different exact status ID is not treated as equivalent.',
    ],
    knownGaps: [
      'Cross-engine fixtures now cover exact IDs, status type and reviewed family selectors plus wrong type, family, polarity and target-side negatives; exhaustive equivalence for every active family selector and conditional-state combination remains open.',
      'Every active family selector still needs a reviewed equivalence decision.',
    ],
    implementationRefs: ['src/core/domain/draft-plan-engine.ts'],
    testRefs: [
      'tests/unit/core/domain/draft-plan-engine.test.ts',
      'tests/unit/core/domain/legacy-mechanic-parity.test.ts',
    ],
  },
  statusCounter: {
    id: 'statusCounter',
    title: 'Status counter / dispel',
    description:
      'Matches enemy-held, explicitly dispellable statuses with a candidate cleanse or purge of sufficient strength.',
    sourceFacts: [
      'Enemy-drafted facts with a debuff on the enemy team or a buff on the enemy ally team.',
      'Status must explicitly declare basic or strong dispel strength.',
    ],
    candidateFacts: [
      'Candidate mechanic kind must be dispel and must declare dispelStrength.',
      'Cleanse must target ally/ally_or_enemy; purge must target enemy/ally_or_enemy.',
    ],
    matchSemantics: [
      'Strong dispel removes basic- and strong-dispellable statuses; basic dispel removes only basic-dispellable statuses.',
      'Enemy debuffs map to cleanse; enemy-team buffs map to purge.',
    ],
    gates: [
      'Enemy source facts are checked against the enemy ability set.',
      'Candidate availability, selected-model and required-ability gates are checked against the current drafter.',
      'Enemy model-bound facts remain unknown when the enemy model is not known.',
    ],
    confidencePolicy: [
      'Verified when the status/counter relationship is explicit and has no condition notes.',
      'Possible when status conditions remain attached.',
    ],
    failClosedBehavior: [
      'Unknown dispel strength never produces an automatic counter recommendation.',
      'Wrong-team recipients and insufficient dispel strength are rejected.',
    ],
    knownGaps: [
      'Real cross-engine fixtures cover enemy stun and Hex cleaned by allied strong dispels, with Oracle basic-dispel rejection; synthetic cases cover omitted/unknown/death-only/undispellable classes, purge direction and wrong target side. Immunity interactions, status resistance, duration/timing and recipient-ownership exceptions remain incomplete.',
      'Status resistance and all recipient/ownership exceptions are not exhaustively compared.',
    ],
    implementationRefs: ['src/core/domain/draft-plan-engine.ts'],
    testRefs: [
      'tests/unit/core/domain/draft-plan-engine.test.ts',
      'tests/unit/core/domain/legacy-mechanic-parity.test.ts',
    ],
  },
}

function planFamilyDimensions(
  family: DraftPlanFamilyMechanicsInventory,
): LegacyRuleDimensionCoverage {
  return {
    trigger: dimension(
      'not_applicable',
      [],
      ['This is draft-time plan composition, not a runtime event listener.'],
    ),
    effect: dimension(
      'partial',
      [...family.sourceFacts, ...family.matchSemantics],
      [
        'Plan output is a recommendation relationship, not a complete numeric gameplay effect contract.',
      ],
    ),
    target: dimension(
      'documented',
      [...family.candidateFacts],
      [
        'Only the target/unit/status fields used by this plan are captured; unrelated target exceptions remain outside its contract.',
      ],
    ),
    attribution: dimension(
      'partial',
      [...family.sourceFacts],
      [
        'Source sides are represented by drafted/enemy ability sets, but full event-owner and controlled-unit attribution is not modeled by every plan.',
      ],
    ),
    ownership: dimension(
      'partial',
      [...family.gates],
      [
        'Model and pick-side gates exist, but owner identity for every recipient class is not fully represented.',
      ],
    ),
    dependencies: dimension(
      'documented',
      [...family.gates],
      [
        'The plan evaluates declared required-ability/model gates; undocumented game dependencies remain unknown.',
      ],
    ),
    upgradeGate: dimension(
      'partial',
      [
        'Upgrade-tagged facts are excluded by canUseMechanic when no owned-upgrade inventory is supplied.',
      ],
      [
        'The plan does not consume Stage 3.7 owned-upgrade state and cannot resolve owned upgrade readiness.',
      ],
    ),
    exceptions: dimension('partial', [...family.failClosedBehavior, ...family.knownGaps]),
    patchMode: dimension(
      'unknown',
      [],
      [
        'The plan API has no current-patch or game-mode argument; fact patch labels are not runtime-validated here.',
      ],
    ),
    evidence: dimension(
      'partial',
      [...family.implementationRefs, ...family.testRefs],
      [
        'Code/tests document matching policy; fact-level evidence is not propagated as a structured DraftPlanMatch field.',
      ],
    ),
  }
}

function getParityStatus(
  auditEntries: ReturnType<typeof buildLegacyParityAudit>['entries'],
  family: LegacyParitySourceFamily,
  id: string,
): LegacyParityStatus {
  const entry = auditEntries.find((candidate) => candidate.family === family && candidate.id === id)
  if (!entry) {
    throw new Error(`Missing legacy parity declaration for ${family}:${id}.`)
  }
  return entry.parityStatus
}

function buildLegacyRuleInventoryMatrix(): LegacyRuleInventoryMatrix {
  const audit = buildLegacyParityAudit()
  const entries: LegacyRuleInventoryMatrixEntry[] = []

  for (const rule of ABILITY_INTERACTION_RULES) {
    const coverage = pairRuleDimensions(rule)
    entries.push({
      family: 'ability_interaction_rule',
      id: rule.id,
      label: rule.interactionNameKey,
      parityStatus: getParityStatus(audit.entries, 'ability_interaction_rule', rule.id),
      dimensions: coverage,
      evidenceRefs: evidenceUrls(rule.evidence),
      sourceRefs: [
        'src/core/domain/ability-interaction-rules.ts',
        'src/core/domain/ability-interaction-engine.ts',
        'tests/unit/core/domain/ability-interaction-engine.test.ts',
        'tests/unit/core/domain/ability-interaction-parity-matrix.test.ts',
      ],
      openQuestions: LEGACY_RULE_DIMENSIONS.flatMap((key) => coverage[key].limitations),
    })
  }

  for (const rule of INNATE_RULES) {
    const coverage = innateRuleDimensions(rule)
    entries.push({
      family: 'innate_rule',
      id: rule.id,
      label: `${rule.heroName}: ${rule.innateName}`,
      parityStatus: getParityStatus(audit.entries, 'innate_rule', rule.id),
      dimensions: coverage,
      evidenceRefs: evidenceUrls(rule.evidence),
      sourceRefs: [
        'src/core/domain/innate-rules.ts',
        'src/core/domain/innate-engine.ts',
        'tests/unit/core/domain/canonical-innate-rule-matcher.test.ts',
        'tests/unit/core/domain/legacy-innate-rule-bridge.test.ts',
      ],
      openQuestions: LEGACY_RULE_DIMENSIONS.flatMap((key) => coverage[key].limitations),
    })
  }

  const planFamilies = DRAFT_PLAN_KINDS.map((kind) => {
    const definition = PLAN_FAMILY_DEFINITIONS[kind]
    return {
      ...definition,
      parityStatus: getParityStatus(audit.entries, 'draft_plan_family', kind),
    }
  })

  for (const family of planFamilies) {
    const coverage = planFamilyDimensions(family)
    entries.push({
      family: 'draft_plan_family',
      id: family.id,
      label: family.title,
      parityStatus: family.parityStatus,
      dimensions: coverage,
      evidenceRefs: [],
      sourceRefs: [...family.implementationRefs, ...family.testRefs],
      openQuestions: [
        ...family.knownGaps,
        ...LEGACY_RULE_DIMENSIONS.flatMap((key) => coverage[key].limitations),
      ],
    })
  }

  const dimensionStatusCounts = Object.fromEntries(
    LEGACY_RULE_DIMENSIONS.map((key) => [
      key,
      Object.fromEntries(COVERAGE_STATUSES.map((status) => [status, 0])),
    ]),
  ) as Record<LegacyRuleDimension, Record<MechanicCoverageStatus, number>>

  for (const entry of entries) {
    for (const key of LEGACY_RULE_DIMENSIONS) {
      dimensionStatusCounts[key][entry.dimensions[key].status] += 1
    }
  }

  return {
    entryCount: entries.length,
    byFamily: {
      abilityInteractionRules: ABILITY_INTERACTION_RULES.length,
      innateRules: INNATE_RULES.length,
      draftPlanFamilies: planFamilies.length,
    },
    dimensionStatusCounts,
    entries,
    draftPlanFamilies: planFamilies,
    reactiveDamageSourceCoverage: {
      damageFactCount: audit.pairEventPropertyCoverage.legacyDamageRecordCount,
      fullyAnnotatedDamageFactCount: audit.pairEventPropertyCoverage.fullyAnnotatedRecordCount,
      incompleteDamageFactCount: audit.pairEventPropertyCoverage.incompleteRecordCount,
      verifiedRuleSourceStateCases: audit.pairSourceDraftStateCoverage.verifiedRuleSourceStateCases,
      scope: 'current_curated_damage_facts_only_not_all_ability_sources',
    },
    nextFamilyCandidate: {
      family: 'statusFollowup_and_statusCounter',
      rationale:
        'The current curated reactive-damage slice has all 13/13 damage facts explicitly annotated for hp_removal, no_reflection and item_source, with 99 rule/source/draft-state parity cases. The status registry has 14 status-bearing facts but only two exact target-status relationships (stored in one Counter Helix fact), so producer/consumer and counter relationships are the next concrete coverage gap.',
      caveat:
        'Registry counts measure current curated data, not the complete Dota Ability Draft mechanic universe; this priority is a repository-gap assessment, not a gameplay-impact ranking.',
    },
  }
}

/**
 * Builds a source-of-truth inventory from the current legacy registries.
 * This reports what is encoded today; it does not claim that a rule family
 * or ability mechanic has been exhaustively researched.
 */
export function buildMechanicMigrationInventory(): MechanicMigrationInventory {
  const mechanics = Object.values(INNATE_ABILITY_MECHANICS).flat()
  const abilityNames = Object.keys(INNATE_ABILITY_MECHANICS).sort()
  const unavailableAbilityNames = abilityNames.filter((abilityName) =>
    (INNATE_ABILITY_MECHANICS[abilityName] ?? []).some(
      (mechanic) => mechanic.availableInAbilityDraft === false,
    ),
  )
  const countsByKind: Record<string, number> = {}
  for (const mechanic of mechanics) {
    countsByKind[mechanic.kind] = (countsByKind[mechanic.kind] ?? 0) + 1
  }

  const facts = Object.entries(INNATE_ABILITY_MECHANICS).flatMap(([abilityName, entries]) =>
    entries.map((mechanic, factIndex) => ({
      abilityName,
      factIndex,
      factId: `${abilityName}:${factIndex}:${mechanic.kind}`,
      kind: mechanic.kind,
      trigger: mechanic.trigger,
      verifiedPatch: mechanic.verifiedPatch,
      availableInAbilityDraft: mechanic.availableInAbilityDraft ?? null,
      populatedFields: FACT_FIELDS.filter((field) => mechanic[field] !== undefined),
      hasEvidence: mechanic.evidence.trim().length > 0,
      evidence: mechanic.evidence,
    })),
  )

  const fieldsPresentByFactCount = Object.fromEntries(
    FACT_FIELDS.map((field) => [
      field,
      mechanics.filter((mechanic) => mechanic[field] !== undefined).length,
    ]),
  ) as Record<MechanicFactField, number>

  const rules = INNATE_RULES.map(inventoryInnateRule)
  const scopes: readonly InnateRuleScope[] = [
    'hero_model',
    'ability_granted',
    'hero_model_adaptation',
  ]
  const byScope = Object.fromEntries(
    scopes.map((scope) => [scope, rules.filter((rule) => rule.scope === scope).length]),
  ) as Record<InnateRuleScope, number>

  return {
    abilityInteractions: {
      count: ABILITY_INTERACTION_RULES.length,
      rules: ABILITY_INTERACTION_RULES.map(inventoryAbilityInteractionRule),
    },
    innateRules: {
      count: rules.length,
      byScope,
      rules,
    },
    abilityMechanics: {
      registryAbilityCount: abilityNames.length,
      abilityDraftAbilityCount: abilityNames.length - unavailableAbilityNames.length,
      unavailableAbilityNames,
      factCount: mechanics.length,
      countsByKind,
      fieldsPresentByFactCount,
      facts,
      kindsWithoutFacts: MECHANIC_KINDS.filter((kind) => countsByKind[kind] === undefined),
    },
    draftPlanKinds: [...DRAFT_PLAN_KINDS],
    statusMechanics: buildStatusMechanicsInventory(),
    legacyRuleMatrix: buildLegacyRuleInventoryMatrix(),
  }
}

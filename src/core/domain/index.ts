export {
  normalizeWinrate,
  normalizePickOrder,
  calculateConsolidatedScore,
  blendPersonal,
  calculatePersonalizedScore,
} from './scoring'
export { identifyHeroModels } from './hero-identification'
export {
  getAbilitySynergySplit,
  getHeroSynergiesForAbility,
  getAbilitySynergiesForHero,
} from './synergy-enrichment'
export {
  filterRelevantOPCombinations,
  filterRelevantTrapCombinations,
  filterRelevantHeroSynergies,
  filterRelevantHeroTraps,
} from './op-trap-filter'
export { determineTopTierEntities } from './top-tier'
export { processScanResults } from './scan-processor'
export type { ScanProcessorInput, ScanProcessorOutput } from './scan-processor'
export type {
  ScoredEntity,
  TopTierEntity,
  IdentifiedHeroModel,
  DraftSessionState,
  HeroLookup,
  AbilityLookup,
  SynergyLookup,
  SettingsLookup,
  PersonalStatsLookup,
  MechanicFactsLookup,
  ScanProcessorDeps,
} from './types'

export { ABILITY_DRAFT_COMPATIBILITY } from './ability-draft-compatibility'
export type {
  AbilityDraftCompatibilityRecord,
  AbilityDraftCompatibilityKind,
  AbilityDraftCompatibilityConfidence,
} from './ability-draft-compatibility'

export { MECHANIC_FACT_SCHEMA_VERSION } from './mechanic-fact-model'
export type {
  MechanicalFact,
  MechanicFactDataset,
  MechanicCondition,
  MechanicEffect,
  MechanicTrigger,
  MechanicDamageDescriptor,
  MechanicDamageEventFilter,
  MechanicRelationship,
  MechanicEvidence,
  MechanicUnitType,
  MechanicFactValidationIssue,
  MechanicFactValidationResult,
} from './mechanic-fact-model'
export { validateMechanicFactDataset, isMechanicFactDataset } from './mechanic-fact-validator'
export { adaptLegacyAbilityMechanics } from './legacy-mechanic-adapter'
export { adaptAbilityInteractionRule } from './ability-interaction-fact-adapter'
export {
  normalizeLegacyAbilityInteractionResult,
  projectCanonicalAbilityInteractionResults,
} from './ability-interaction-result-contract'
export type {
  AbilityInteractionResultContract,
  ProjectCanonicalAbilityInteractionResultsInput,
} from './ability-interaction-result-contract'
export type { AbilityDamageEventProperty, AbilityDamageEventProperties } from './ability-tags'

export { matchMechanicFactInteractions, matchMechanicFactDataset } from './mechanic-fact-matcher'
export type {
  MechanicFactBinding,
  MechanicFactOwnerSide,
  MechanicFactOwnerRole,
  MechanicFactMatch,
  MechanicInteractionKind,
  MechanicMatchConfidence,
  MatchMechanicFactInteractionsInput,
} from './mechanic-fact-matcher'

export { composeMechanicPlans } from './mechanic-plan-composer'
export type {
  ComposeMechanicPlansInput,
  MechanicPlan,
  MechanicPlanStep,
  MechanicPlanCompositionResult,
} from './mechanic-plan-composer'

export {
  normalizeMechanicDraftContext,
  composeMechanicPlansFromContext,
} from './mechanic-draft-context'
export type {
  DraftContextValue,
  DraftContextCollection,
  DraftContextActor,
  DraftContextCandidate,
  NormalizeMechanicDraftContextInput,
  DraftContextCompleteness,
  NormalizedMechanicDraftContext,
  ComposeMechanicPlansFromContextOptions,
  MechanicDraftContextPlanResult,
} from './mechanic-draft-context'
export type { MechanicPlanDirection } from './mechanic-plan-composer'

export { buildRuntimeMechanicDraftContext } from './mechanic-draft-context-provider'
export {
  buildMechanicShadowComparison,
  MECHANIC_SHADOW_COMPARISON_SCHEMA_VERSION,
} from './mechanic-shadow-comparison'
export type {
  BuildMechanicShadowComparisonInput,
  MechanicShadowComparisonReport,
  MechanicShadowComparisonState,
  MechanicShadowComparisonSummary,
  MechanicShadowDiscrepancy,
  MechanicShadowDiscrepancyDirection,
  MechanicShadowDiscrepancyFamily,
} from './mechanic-shadow-comparison'
export type {
  BuildMechanicDraftContextInput,
  RuntimeMechanicDraftContext,
  RuntimeMechanicDraftContextCoverage,
} from './mechanic-draft-context-provider'

export { resolveGsiModelAssignments } from './model-pick-attribution'
export type { GsiModelAssignmentInput, ModelAssignment } from './model-pick-attribution'

export { buildMechanicMigrationInventory } from './mechanic-migration-inventory'
export type {
  MechanicMigrationInventory,
  AbilityMechanicFactInventoryItem,
  MechanicFactField,
  InnateRuleInventoryItem,
  AbilityInteractionRuleInventoryItem,
  InnateRuleScope,
} from './mechanic-migration-inventory'
export { DRAFT_PLAN_KINDS } from './draft-plan-engine'
export { evaluateCanonicalInnateModifiers } from './canonical-innate-rule-matcher'
export type {
  CanonicalInnateAbilityCandidate,
  CanonicalInnateModifierMatch,
} from './canonical-innate-rule-matcher'
export { buildLegacyParityAudit } from './legacy-mechanic-parity-audit'
export { createMechanicFactDatasetLookup } from './mechanic-fact-dataset-provider'
export type {
  MechanicFactDatasetLookup,
  CurrentPatchSnapshotReader,
} from './mechanic-fact-dataset-provider'
export { fetchCurrentDotaPatch, resolveCurrentDotaPatch } from './current-dota-patch'
export type {
  CurrentDotaPatchSnapshot,
  SteamNewsFetcher,
  SteamNewsItem,
  SteamNewsResponse,
} from './current-dota-patch'
export {
  buildLegacyInnateRuleBridge,
  adaptLegacyInnateRuleToBridge,
  LEGACY_INNATE_RULE_BRIDGE_SCHEMA_VERSION,
} from './legacy-innate-rule-bridge'
export {
  adaptLegacyInnateRuleToMechanicalFacts,
  LEGACY_INNATE_RULE_FACT_ADAPTER_SCHEMA_VERSION,
} from './legacy-innate-rule-mechanical-fact-adapter'
export type {
  AdaptLegacyInnateRuleToMechanicalFactsInput,
  LegacyInnateRuleFactAdapterLoss,
  LegacyInnateRuleFactAdapterStatus,
  LegacyInnateRuleFactLinkKind,
  LegacyInnateRuleMechanicalFactAdaptation,
  LegacyInnateRuleMechanicalFactMatch,
} from './legacy-innate-rule-mechanical-fact-adapter'
export type {
  LegacyInnateRuleBridge,
  LegacyInnateRuleBridgeRecord,
  LegacyInnateRuleBridgeLoss,
  LegacyInnateRuleBridgeLossCode,
  LegacyInnateRuleBridgeSummary,
} from './legacy-innate-rule-bridge'
export type {
  LegacyParityAudit,
  LegacyParityAuditEntry,
  LegacyParitySourceFamily,
  LegacyParityStatus,
  LegacyParityStatusCounts,
} from './legacy-mechanic-parity-audit'

export {
  defaultMechanicRuleAdApplicability,
  isAbilityDraftMechanicSnapshot,
  isMechanicNumericBonusEligible,
  isMechanicRuleAdApplicable,
  mechanicSnapshotPatchFromCurrentPatch,
  validateAbilityDraftMechanicSnapshot,
  MECHANIC_ABILITY_SLOT_INDEXES,
  MECHANIC_DRAFT_SNAPSHOT_SCHEMA_VERSION,
} from './mechanic-snapshot-contract'
export type {
  AbilityDraftMechanicSnapshot,
  MechanicAbilityRecognition,
  MechanicAbilitySlotIndex,
  MechanicAbilitySlotState,
  MechanicDraftAbilitySlot,
  MechanicDraftAbilitySlots,
  MechanicDraftModelSnapshot,
  MechanicModelAttackProfile,
  MechanicModelBaseStats,
  MechanicModelInnate,
  MechanicModelRecognition,
  MechanicNumericBonusEligibilityOptions,
  MechanicQuarantineReasonCode,
  MechanicRuleAdApplicability,
  MechanicSnapshotNumber,
  MechanicSnapshotPatch,
  MechanicSnapshotQuarantine,
  MechanicSnapshotQuarantineTarget,
  MechanicSnapshotValidationIssue,
  MechanicSnapshotValidationResult,
  MechanicSnapshotValue,
} from './mechanic-snapshot-contract'

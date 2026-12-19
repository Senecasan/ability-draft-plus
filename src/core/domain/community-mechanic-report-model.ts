export const COMMUNITY_MECHANIC_REPORT_SCHEMA_VERSION = 1 as const

export const COMMUNITY_MECHANIC_CLAIM_KINDS = [
  'ability_dependency',
  'hero_spell_scope',
  'cross_spell_scope',
  'innate_grant',
  'summoned_unit_interaction',
  'innate_scaling',
  'unexpected_interaction',
  'facet_scaling',
  'targeted_buff_transfer',
  'facet_interaction',
] as const

export type CommunityMechanicClaimKind = (typeof COMMUNITY_MECHANIC_CLAIM_KINDS)[number]

export const COMMUNITY_MECHANIC_CLAIM_STATUSES = [
  'needs_reproduction',
  'reproduced',
  'rejected',
  'stale',
] as const

export type CommunityMechanicClaimStatus = (typeof COMMUNITY_MECHANIC_CLAIM_STATUSES)[number]

export const COMMUNITY_MECHANIC_CONFIDENCE = ['low', 'medium', 'unknown'] as const
export type CommunityMechanicConfidence = (typeof COMMUNITY_MECHANIC_CONFIDENCE)[number]

export const COMMUNITY_MECHANIC_TEST_ENVIRONMENTS = [
  'ability_draft_match',
  'demo_mode',
  'custom_lobby',
  'unknown',
] as const
export type CommunityMechanicTestEnvironment = (typeof COMMUNITY_MECHANIC_TEST_ENVIRONMENTS)[number]

export const COMMUNITY_MECHANIC_ENTITY_TYPES = [
  'hero_model',
  'ability',
  'ability_group',
  'hero_innate',
  'legacy_facet',
  'upgrade',
  'unit',
  'unknown',
] as const
export type CommunityMechanicEntityType = (typeof COMMUNITY_MECHANIC_ENTITY_TYPES)[number]

export const COMMUNITY_MECHANIC_ENTITY_CATALOGS = [
  'hero_meta',
  'ability_tags',
  'mechanic_facts',
] as const
export type CommunityMechanicEntityCatalog = (typeof COMMUNITY_MECHANIC_ENTITY_CATALOGS)[number]

export const COMMUNITY_MECHANIC_ENTITY_MAPPING_STATES = ['mapped', 'unresolved'] as const
export type CommunityMechanicEntityMappingState =
  (typeof COMMUNITY_MECHANIC_ENTITY_MAPPING_STATES)[number]

export interface CommunityMechanicEntityReference {
  label: string
  entityType: CommunityMechanicEntityType
  mappingState: CommunityMechanicEntityMappingState
  canonicalName?: string
  catalog?: CommunityMechanicEntityCatalog
}

export const COMMUNITY_MECHANIC_REPRODUCTION_METHODS = [
  'match_replay',
  'custom_lobby',
  'demo',
  'official_data',
] as const
export type CommunityMechanicReproductionMethod =
  (typeof COMMUNITY_MECHANIC_REPRODUCTION_METHODS)[number]

export interface CommunityMechanicReproduction {
  patch: string
  method: CommunityMechanicReproductionMethod
  reference: string
  summary: string
}

export interface CommunityMechanicReproductionPlan {
  setup: string
  comparisons: readonly string[]
  observe: string
}

export const COMMUNITY_MECHANIC_DEPENDENCY_LINK_RELATIONS = [
  'direct_claim',
  'same_hero_context',
  'related_mechanic',
] as const
export type CommunityMechanicDependencyLinkRelation =
  (typeof COMMUNITY_MECHANIC_DEPENDENCY_LINK_RELATIONS)[number]

export interface CommunityMechanicDependencyAuditLink {
  dependentFactId: string
  dependentAbilityName: string
  requiredAbilityName: string
  relation: CommunityMechanicDependencyLinkRelation
  rationale: string
}

export interface CommunityMechanicReportSource {
  type: 'community_report'
  platform: 'reddit'
  subreddit: string
  postId: string
  url: string
  title: string
  createdAt: string
}

export interface CommunityMechanicClaim {
  id: string
  kind: CommunityMechanicClaimKind
  status: CommunityMechanicClaimStatus
  confidence: CommunityMechanicConfidence
  testEnvironment: CommunityMechanicTestEnvironment
  subject: string
  relatedEntities: readonly string[]
  entityRefs: readonly CommunityMechanicEntityReference[]
  observation: string
  uncertainty: string
  reproductionPlan: CommunityMechanicReproductionPlan
  dependencyAuditLinks?: readonly CommunityMechanicDependencyAuditLink[]
  matchId?: string
  reproduction?: CommunityMechanicReproduction
}

export interface CommunityMechanicReport {
  id: string
  source: CommunityMechanicReportSource
  ingestedAt: string
  /** Null means the post did not identify a game patch. Never infer one from the post date. */
  reportedPatch: string | null
  claims: readonly CommunityMechanicClaim[]
}

export interface CommunityMechanicReportDataset {
  schemaVersion: typeof COMMUNITY_MECHANIC_REPORT_SCHEMA_VERSION
  reports: readonly CommunityMechanicReport[]
}

export interface CommunityMechanicReportValidationIssue {
  path: string
  message: string
}

export interface CommunityMechanicReportValidationResult {
  valid: boolean
  issues: readonly CommunityMechanicReportValidationIssue[]
}

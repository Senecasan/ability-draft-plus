export const COMMUNITY_MECHANIC_REPORT_SCHEMA_VERSION = 1 as const

export const COMMUNITY_MECHANIC_CLAIM_KINDS = [
  'ability_dependency',
  'hero_spell_scope',
  'cross_spell_scope',
  'innate_grant',
  'summoned_unit_interaction',
  'innate_scaling',
  'unexpected_interaction',
] as const

export type CommunityMechanicClaimKind = (typeof COMMUNITY_MECHANIC_CLAIM_KINDS)[number]

export const COMMUNITY_MECHANIC_CLAIM_STATUSES = [
  'needs_reproduction',
  'reproduced',
  'rejected',
  'stale',
] as const

export type CommunityMechanicClaimStatus =
  (typeof COMMUNITY_MECHANIC_CLAIM_STATUSES)[number]

export const COMMUNITY_MECHANIC_CONFIDENCE = ['low', 'medium', 'unknown'] as const
export type CommunityMechanicConfidence = (typeof COMMUNITY_MECHANIC_CONFIDENCE)[number]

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
  subject: string
  relatedEntities: readonly string[]
  observation: string
  uncertainty: string
  matchId?: string
  reproduction?: CommunityMechanicReproduction
}

export interface CommunityMechanicReport {
  id: string
  source: CommunityMechanicReportSource
  ingestedAt: string
  /** Null means the post did not identify a game patch. Never infer one from its date. */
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

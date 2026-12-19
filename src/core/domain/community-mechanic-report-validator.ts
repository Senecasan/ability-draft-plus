import {
  COMMUNITY_MECHANIC_CLAIM_KINDS,
  COMMUNITY_MECHANIC_CLAIM_STATUSES,
  COMMUNITY_MECHANIC_CONFIDENCE,
  COMMUNITY_MECHANIC_DEPENDENCY_LINK_RELATIONS,
  COMMUNITY_MECHANIC_ENTITY_CATALOGS,
  COMMUNITY_MECHANIC_ENTITY_MAPPING_STATES,
  COMMUNITY_MECHANIC_ENTITY_TYPES,
  COMMUNITY_MECHANIC_REPORT_SCHEMA_VERSION,
  COMMUNITY_MECHANIC_TEST_ENVIRONMENTS,
  COMMUNITY_MECHANIC_REPRODUCTION_METHODS,
  type CommunityMechanicReportValidationIssue,
  type CommunityMechanicReportValidationResult,
} from './community-mechanic-report-model'

type UnknownRecord = Record<string, unknown>

const claimKinds = new Set<string>(COMMUNITY_MECHANIC_CLAIM_KINDS)
const claimStatuses = new Set<string>(COMMUNITY_MECHANIC_CLAIM_STATUSES)
const confidenceValues = new Set<string>(COMMUNITY_MECHANIC_CONFIDENCE)
const testEnvironments = new Set<string>(COMMUNITY_MECHANIC_TEST_ENVIRONMENTS)
const entityTypes = new Set<string>(COMMUNITY_MECHANIC_ENTITY_TYPES)
const entityCatalogs = new Set<string>(COMMUNITY_MECHANIC_ENTITY_CATALOGS)
const mappingStates = new Set<string>(COMMUNITY_MECHANIC_ENTITY_MAPPING_STATES)
const compatibleCatalogsByEntityType: Record<string, readonly string[]> = {
  hero_model: ['hero_meta'],
  ability: ['ability_tags', 'mechanic_facts'],
  hero_innate: ['mechanic_facts'],
}
const reproductionMethods = new Set<string>(COMMUNITY_MECHANIC_REPRODUCTION_METHODS)
const dependencyLinkRelations = new Set<string>(COMMUNITY_MECHANIC_DEPENDENCY_LINK_RELATIONS)

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}

function isIsoDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const parsed = new Date(value + 'T00:00:00.000Z')
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
}

function addIssue(
  issues: CommunityMechanicReportValidationIssue[],
  path: string,
  message: string,
): void {
  issues.push({ path, message })
}

function validateSource(
  value: unknown,
  path: string,
  issues: CommunityMechanicReportValidationIssue[],
): void {
  if (!isRecord(value)) {
    addIssue(issues, path, 'A Reddit source record is required.')
    return
  }

  if (value.type !== 'community_report') {
    addIssue(issues, path + '.type', 'Source type must be community_report.')
  }
  if (value.platform !== 'reddit') {
    addIssue(issues, path + '.platform', 'Source platform must be reddit.')
  }
  for (const key of ['subreddit', 'postId', 'title'] as const) {
    if (!isNonEmptyString(value[key])) {
      addIssue(issues, path + '.' + key, key + ' is required.')
    }
  }
  if (!isIsoDate(value.createdAt)) {
    addIssue(issues, path + '.createdAt', 'createdAt must be a valid YYYY-MM-DD date.')
  }

  if (!isNonEmptyString(value.url)) {
    addIssue(issues, path + '.url', 'A Reddit permalink is required.')
    return
  }

  try {
    const url = new URL(value.url)
    const allowedHost = url.hostname === 'reddit.com' || url.hostname === 'www.reddit.com'
    if (url.protocol !== 'https:' || !allowedHost) {
      addIssue(issues, path + '.url', 'Source URL must use an https Reddit host.')
      return
    }

    const segments = url.pathname.split('/').filter(Boolean)
    const subredditMatches =
      segments[0]?.toLowerCase() === 'r' &&
      isNonEmptyString(value.subreddit) &&
      segments[1]?.toLowerCase() === value.subreddit.toLowerCase()
    const postIndex = segments.findIndex((segment) => segment === 'comments')
    const postMatches = postIndex >= 0 && segments[postIndex + 1] === value.postId
    if (!subredditMatches || !postMatches) {
      addIssue(
        issues,
        path + '.url',
        'Reddit permalink must match the declared subreddit and postId.',
      )
    }
  } catch {
    addIssue(issues, path + '.url', 'Source URL must be a valid URL.')
  }
}

function validateEntityReference(
  value: unknown,
  path: string,
  issues: CommunityMechanicReportValidationIssue[],
): void {
  if (!isRecord(value)) {
    addIssue(issues, path, 'Entity reference must be an object.')
    return
  }

  if (!isNonEmptyString(value.label)) {
    addIssue(issues, path + '.label', 'Entity label is required.')
  }
  if (!entityTypes.has(String(value.entityType))) {
    addIssue(issues, path + '.entityType', 'Unsupported entity type.')
  }
  if (!mappingStates.has(String(value.mappingState))) {
    addIssue(issues, path + '.mappingState', 'Unsupported mapping state.')
    return
  }

  if (value.mappingState === 'mapped') {
    if (value.entityType === 'legacy_facet') {
      addIssue(
        issues,
        path + '.mappingState',
        'Legacy facet references are historical only and cannot map to current catalogs.',
      )
    }
    if (
      !isNonEmptyString(value.canonicalName) ||
      !/^[a-z0-9_]+$/.test(String(value.canonicalName))
    ) {
      addIssue(
        issues,
        path + '.canonicalName',
        'Mapped entities require a canonical snake_case key.',
      )
    }
    if (!entityCatalogs.has(String(value.catalog))) {
      addIssue(issues, path + '.catalog', 'Mapped entities require a supported project catalog.')
    }
    const compatibleCatalogs = compatibleCatalogsByEntityType[String(value.entityType)] ?? []
    if (!compatibleCatalogs.includes(String(value.catalog))) {
      addIssue(
        issues,
        path + '.catalog',
        'Entity type cannot be mapped through the selected project catalog.',
      )
    }
  } else if (value.canonicalName !== undefined || value.catalog !== undefined) {
    addIssue(
      issues,
      path,
      'Unresolved entities must not contain a guessed canonical name or catalog.',
    )
  }
}

function validateReproduction(
  value: unknown,
  path: string,
  issues: CommunityMechanicReportValidationIssue[],
): void {
  if (!isRecord(value)) {
    addIssue(issues, path, 'Reproduction details must be an object.')
    return
  }

  for (const key of ['patch', 'reference', 'summary'] as const) {
    if (!isNonEmptyString(value[key])) {
      addIssue(issues, path + '.' + key, key + ' is required.')
    }
  }
  if (!reproductionMethods.has(String(value.method))) {
    addIssue(issues, path + '.method', 'Unsupported reproduction method.')
  }
}

function validateReproductionPlan(
  value: unknown,
  path: string,
  issues: CommunityMechanicReportValidationIssue[],
): void {
  if (!isRecord(value)) {
    addIssue(issues, path, 'A reproduction plan is required for every community claim.')
    return
  }

  for (const key of ['setup', 'observe'] as const) {
    if (!isNonEmptyString(value[key])) {
      addIssue(issues, path + '.' + key, key + ' is required.')
    }
  }
  if (!Array.isArray(value.comparisons) || value.comparisons.length < 2) {
    addIssue(
      issues,
      path + '.comparisons',
      'At least two controlled comparison cases are required.',
    )
  } else {
    value.comparisons.forEach((comparison, index) => {
      if (!isNonEmptyString(comparison)) {
        addIssue(
          issues,
          path + '.comparisons[' + index + ']',
          'Comparison cases must be non-empty strings.',
        )
      }
    })
  }
}

function validateDependencyAuditLink(
  value: unknown,
  path: string,
  issues: CommunityMechanicReportValidationIssue[],
): void {
  if (!isRecord(value)) {
    addIssue(issues, path, 'Dependency audit link must be an object.')
    return
  }

  for (const key of [
    'dependentFactId',
    'dependentAbilityName',
    'requiredAbilityName',
    'rationale',
  ] as const) {
    if (!isNonEmptyString(value[key])) {
      addIssue(issues, path + '.' + key, key + ' is required.')
    }
  }
  if (!dependencyLinkRelations.has(String(value.relation))) {
    addIssue(issues, path + '.relation', 'Unsupported dependency crosswalk relation.')
  }
}

function validateClaim(
  value: unknown,
  path: string,
  ids: Set<string>,
  issues: CommunityMechanicReportValidationIssue[],
): void {
  if (!isRecord(value)) {
    addIssue(issues, path, 'Claim must be an object.')
    return
  }

  if (!isNonEmptyString(value.id)) {
    addIssue(issues, path + '.id', 'Claim ID is required.')
  } else if (ids.has(value.id)) {
    addIssue(issues, path + '.id', 'Claim IDs must be unique across the report dataset.')
  } else {
    ids.add(value.id)
  }

  if (!claimKinds.has(String(value.kind))) {
    addIssue(issues, path + '.kind', 'Unsupported community mechanic claim kind.')
  }
  if (!claimStatuses.has(String(value.status))) {
    addIssue(issues, path + '.status', 'Unsupported community claim status.')
  }
  if (!confidenceValues.has(String(value.confidence))) {
    addIssue(issues, path + '.confidence', 'Unsupported community confidence value.')
  }
  if (!testEnvironments.has(String(value.testEnvironment))) {
    addIssue(issues, path + '.testEnvironment', 'Unsupported test environment.')
  }

  for (const key of ['subject', 'observation', 'uncertainty'] as const) {
    if (!isNonEmptyString(value[key])) {
      addIssue(issues, path + '.' + key, key + ' is required.')
    }
  }

  if (!Array.isArray(value.relatedEntities) || value.relatedEntities.length === 0) {
    addIssue(issues, path + '.relatedEntities', 'At least one related entity is required.')
  } else {
    value.relatedEntities.forEach((entity, index) => {
      if (!isNonEmptyString(entity)) {
        addIssue(
          issues,
          path + '.relatedEntities[' + index + ']',
          'Related entities must be non-empty strings.',
        )
      }
    })
  }

  if (!Array.isArray(value.entityRefs) || value.entityRefs.length === 0) {
    addIssue(issues, path + '.entityRefs', 'At least one normalized entity reference is required.')
  } else {
    value.entityRefs.forEach((entity, index) =>
      validateEntityReference(entity, path + '.entityRefs[' + index + ']', issues),
    )
  }

  const entityReferences = Array.isArray(value.entityRefs) ? value.entityRefs : []
  const hasLegacyFacetReference = entityReferences.some(
    (entity) => isRecord(entity) && entity.entityType === 'legacy_facet',
  )
  const hasLegacyFacetClaimKind =
    value.kind === 'facet_scaling' || value.kind === 'facet_interaction'
  if ((hasLegacyFacetReference || hasLegacyFacetClaimKind) && value.status !== 'stale') {
    addIssue(
      issues,
      path + '.status',
      'Legacy facet claims and references must remain stale historical records.',
    )
  }

  validateReproductionPlan(value.reproductionPlan, path + '.reproductionPlan', issues)

  if (value.dependencyAuditLinks !== undefined) {
    if (!Array.isArray(value.dependencyAuditLinks)) {
      addIssue(issues, path + '.dependencyAuditLinks', 'dependencyAuditLinks must be an array.')
    } else {
      value.dependencyAuditLinks.forEach((link, index) =>
        validateDependencyAuditLink(link, path + '.dependencyAuditLinks[' + index + ']', issues),
      )
    }
  }

  if (value.matchId !== undefined && !isNonEmptyString(value.matchId)) {
    addIssue(issues, path + '.matchId', 'matchId must be a non-empty string when present.')
  }
  if (value.status === 'reproduced' && value.reproduction === undefined) {
    addIssue(
      issues,
      path + '.reproduction',
      'Reproduced claims require patch, method and reference details.',
    )
  }
  if (value.reproduction !== undefined) {
    if (value.status !== 'reproduced') {
      addIssue(
        issues,
        path + '.reproduction',
        'Reproduction details are only valid for reproduced claims.',
      )
    }
    validateReproduction(value.reproduction, path + '.reproduction', issues)
  }
}

export function validateCommunityMechanicReportDataset(
  value: unknown,
): CommunityMechanicReportValidationResult {
  const issues: CommunityMechanicReportValidationIssue[] = []
  if (!isRecord(value)) {
    return { valid: false, issues: [{ path: '$', message: 'Dataset must be an object.' }] }
  }

  if (value.schemaVersion !== COMMUNITY_MECHANIC_REPORT_SCHEMA_VERSION) {
    addIssue(issues, '$.schemaVersion', 'Unsupported community report schema version.')
  }
  if (!Array.isArray(value.reports)) {
    addIssue(issues, '$.reports', 'reports must be an array.')
    return { valid: false, issues }
  }

  const reportIds = new Set<string>()
  const claimIds = new Set<string>()
  value.reports.forEach((report, reportIndex) => {
    const path = '$.reports[' + reportIndex + ']'
    if (!isRecord(report)) {
      addIssue(issues, path, 'Report must be an object.')
      return
    }

    if (!isNonEmptyString(report.id)) {
      addIssue(issues, path + '.id', 'Report ID is required.')
    } else if (reportIds.has(report.id)) {
      addIssue(issues, path + '.id', 'Report IDs must be unique.')
    } else {
      reportIds.add(report.id)
    }

    validateSource(report.source, path + '.source', issues)
    if (!isIsoDate(report.ingestedAt)) {
      addIssue(issues, path + '.ingestedAt', 'ingestedAt must be a valid YYYY-MM-DD date.')
    }
    if (report.reportedPatch !== null && !isNonEmptyString(report.reportedPatch)) {
      addIssue(issues, path + '.reportedPatch', 'reportedPatch must be a patch string or null.')
    }

    if (!Array.isArray(report.claims) || report.claims.length === 0) {
      addIssue(issues, path + '.claims', 'Each report must contain at least one claim.')
    } else {
      report.claims.forEach((claim, claimIndex) =>
        validateClaim(claim, path + '.claims[' + claimIndex + ']', claimIds, issues),
      )
    }
  })

  return { valid: issues.length === 0, issues }
}

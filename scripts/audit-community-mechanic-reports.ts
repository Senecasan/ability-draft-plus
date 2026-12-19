import { readFile } from 'node:fs/promises'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { validateCommunityMechanicReportDataset } from '../src/core/domain/community-mechanic-report-validator.ts'
import type {
  CommunityMechanicEntityReference,
  CommunityMechanicReportDataset,
} from '../src/core/domain/community-mechanic-report-model.ts'
import type { MechanicFactDataset } from '../src/core/domain/mechanic-fact-model.ts'
import { auditMechanicFactDependencies } from '../src/core/domain/mechanic-fact-dependency-audit.ts'

interface AbilityTagCatalog {
  abilities: Record<string, unknown>
}

type HeroMetaCatalog = Record<string, unknown>

function isMappedEntityPresent(
  entity: CommunityMechanicEntityReference,
  abilityTags: AbilityTagCatalog,
  heroMeta: HeroMetaCatalog,
  mechanicFacts: MechanicFactDataset,
): boolean {
  if (entity.mappingState !== 'mapped' || !entity.canonicalName || !entity.catalog) {
    return false
  }

  switch (entity.catalog) {
    case 'hero_meta':
      return entity.entityType === 'hero_model' && Object.hasOwn(heroMeta, entity.canonicalName)
    case 'ability_tags':
      return entity.entityType === 'ability' && Object.hasOwn(abilityTags.abilities, entity.canonicalName)
    case 'mechanic_facts':
      return mechanicFacts.facts.some(
        (fact) =>
          fact.source.name === entity.canonicalName &&
          (entity.entityType === 'ability'
            ? ['ability', 'ability_grant', 'ability_variant'].includes(fact.source.kind)
            : entity.entityType === 'innate_or_facet'
              ? ['hero_innate', 'hero_model_adaptation'].includes(fact.source.kind)
              : false),
      )
  }
}

async function readJson<T>(path: string): Promise<T> {
  return JSON.parse(await readFile(path, 'utf8')) as T
}

async function main(): Promise<void> {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
  const [dataset, abilityTags, heroMeta, mechanicFacts] = await Promise.all([
    readJson<CommunityMechanicReportDataset>(
      resolve(root, 'resources/research/community_mechanic_reports.json'),
    ),
    readJson<AbilityTagCatalog>(resolve(root, 'resources/data/ability_tags.json')),
    readJson<HeroMetaCatalog>(resolve(root, 'resources/data/hero_meta.json')),
    readJson<MechanicFactDataset>(resolve(root, 'resources/data/mechanic_facts.json')),
  ])
  const result = validateCommunityMechanicReportDataset(dataset)

  if (!result.valid) {
    process.stderr.write('Community mechanic report validation failed:\n')
    for (const issue of result.issues) {
      process.stderr.write('  ' + issue.path + ': ' + issue.message + '\n')
    }
    process.exitCode = 1
    return
  }

  const claims = dataset.reports.flatMap((report) => report.claims)
  const dependencyAudit = auditMechanicFactDependencies(mechanicFacts)
  const unresolvedDependencies = dependencyAudit.unresolvedReferences
  const staleDependencyLinks = claims.flatMap((claim) =>
    (claim.dependencyAuditLinks ?? []).filter(
      (link) =>
        !unresolvedDependencies.some(
          (reference) =>
            reference.dependentFactId === link.dependentFactId &&
            reference.dependentAbilityName === link.dependentAbilityName &&
            reference.requiredAbilityName === link.requiredAbilityName,
        ),
    ),
  )

  if (staleDependencyLinks.length > 0) {
    process.stderr.write('Community links no longer match unresolved dependency audit entries:\n')
    for (const link of staleDependencyLinks) {
      process.stderr.write(
        '  ' + link.dependentFactId + ' -> ' + link.requiredAbilityName + '\n',
      )
    }
    process.exitCode = 1
    return
  }
  const entities = claims.flatMap((claim) => claim.entityRefs)
  const mappedEntities = entities.filter((entity) =>
    isMappedEntityPresent(entity, abilityTags, heroMeta, mechanicFacts),
  )
  const unresolvedEntities = entities.filter((entity) => entity.mappingState === 'unresolved')
  const unresolvedTargetCounts = new Map<
    string,
    { entityType: CommunityMechanicEntityReference['entityType']; label: string; count: number }
  >()
  for (const entity of unresolvedEntities) {
    const key = entity.entityType + ':' + entity.label
    const target = unresolvedTargetCounts.get(key)
    if (target) {
      target.count += 1
    } else {
      unresolvedTargetCounts.set(key, {
        entityType: entity.entityType,
        label: entity.label,
        count: 1,
      })
    }
  }
  const unresolvedTargets = [...unresolvedTargetCounts.values()].sort(
    (left, right) =>
      left.entityType.localeCompare(right.entityType) || left.label.localeCompare(right.label),
  )
  const staleMappings = entities.filter(
    (entity) =>
      entity.mappingState === 'mapped' &&
      !isMappedEntityPresent(entity, abilityTags, heroMeta, mechanicFacts),
  )

  if (staleMappings.length > 0) {
    process.stderr.write('Community entity mappings missing from project catalogs:\n')
    for (const entity of staleMappings) {
      process.stderr.write('  ' + entity.label + ' -> ' + entity.canonicalName + '\n')
    }
    process.exitCode = 1
    return
  }

  const pendingCount = claims.filter((claim) => claim.status === 'needs_reproduction').length
  const withoutPatchCount = dataset.reports.filter((report) => report.reportedPatch === null).length
  const matchIds = claims.filter((claim) => claim.matchId !== undefined).length
  const dependencyLinkCount = claims.reduce(
    (count, claim) => count + (claim.dependencyAuditLinks?.length ?? 0),
    0,
  )
  const demoModeClaimCount = claims.filter(
    (claim) => claim.testEnvironment === 'demo_mode',
  ).length
  const abilityDraftMatchClaimCount = claims.filter(
    (claim) => claim.testEnvironment === 'ability_draft_match',
  ).length
  const unknownEnvironmentClaimCount = claims.filter(
    (claim) => claim.testEnvironment === 'unknown',
  ).length
  const sameHeroContextLinkCount = claims.reduce(
    (count, claim) =>
      count +
      (claim.dependencyAuditLinks ?? []).filter(
        (link) => link.relation === 'same_hero_context',
      ).length,
    0,
  )
  process.stdout.write(
    'Community mechanic intake: ' +
      dataset.reports.length +
      ' Reddit threads, ' +
      claims.length +
      ' claims, ' +
      pendingCount +
      ' awaiting reproduction, ' +
      withoutPatchCount +
      ' threads without a reported patch, ' +
      matchIds +
      ' claims with a Match ID.\n' +
      'Entity crosswalk: ' +
      mappedEntities.length +
      '/' +
      entities.length +
      ' entity references mapped to project catalogs; ' +
      unresolvedEntities.length +
      ' intentionally unresolved across ' +
      unresolvedTargets.length +
      ' distinct targets.\n' +
      'Dependency links: ' +
      dependencyLinkCount +
      ' (' +
      sameHeroContextLinkCount +
      ' same-hero context only).\n' +
      'Test environments: ' +
      demoModeClaimCount +
      ' demo-mode, ' +
      abilityDraftMatchClaimCount +
      ' Ability Draft match, ' +
      unknownEnvironmentClaimCount +
      ' unknown.\n',
  )
  if (unresolvedTargets.length > 0) {
    process.stdout.write(
      'Unresolved crosswalk targets:\n' +
        unresolvedTargets
          .map(
            (target) =>
              '  [' + target.entityType + '] ' + target.label + ' (' + target.count + ' refs)',
          )
          .join('\n') +
        '\n',
    )
  }
}

main().catch((error: unknown) => {
  process.stderr.write(
    (error instanceof Error ? (error.stack ?? error.message) : String(error)) + '\n',
  )
  process.exitCode = 1
})

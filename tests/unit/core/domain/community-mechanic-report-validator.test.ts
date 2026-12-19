import { describe, expect, it } from 'vitest'
import communityReports from '../../../../resources/research/community_mechanic_reports.json'
import {
  COMMUNITY_MECHANIC_REPORT_SCHEMA_VERSION,
  type CommunityMechanicReportDataset,
} from '@core/domain/community-mechanic-report-model'
import { validateCommunityMechanicReportDataset } from '@core/domain/community-mechanic-report-validator'

const reportDataset = communityReports as unknown as CommunityMechanicReportDataset

function validDataset(): CommunityMechanicReportDataset {
  return {
    schemaVersion: COMMUNITY_MECHANIC_REPORT_SCHEMA_VERSION,
    reports: [
      {
        id: 'reddit-test-report',
        source: {
          type: 'community_report',
          platform: 'reddit',
          subreddit: 'Abilitydraft',
          postId: 'abc123',
          url: 'https://www.reddit.com/r/Abilitydraft/comments/abc123/',
          title: 'Test community report',
          createdAt: '2026-12-01',
        },
        ingestedAt: '2026-12-19',
        reportedPatch: null,
        claims: [
          {
            id: 'reddit-test-claim',
            kind: 'ability_dependency',
            status: 'needs_reproduction',
            confidence: 'unknown',
            testEnvironment: 'unknown',
            subject: 'Test ability',
            relatedEntities: ['Required ability'],
            reproductionPlan: {
              setup: 'Use a controlled lobby.',
              comparisons: ['Ability picked', 'Ability not picked'],
              observe: 'Record whether the interaction occurs.',
            },
            entityRefs: [
              {
                label: 'Test ability',
                entityType: 'ability',
                mappingState: 'unresolved',
              },
            ],
            observation: 'A player reports an ability dependency.',
            uncertainty: 'The interaction has not been reproduced.',
          },
        ],
      },
    ],
  }
}

describe('validateCommunityMechanicReportDataset', () => {
  it('accepts a source-linked report while keeping its claim in reproduction status', () => {
    const dataset = validDataset()
    expect(validateCommunityMechanicReportDataset(dataset)).toEqual({ valid: true, issues: [] })
  })

  it('validates the curated Reddit intake without promoting reports to canonical facts', () => {
    expect(validateCommunityMechanicReportDataset(reportDataset)).toEqual({
      valid: true,
      issues: [],
    })

    const claims = reportDataset.reports.flatMap((report) => report.claims)
    const entityRefs = claims.flatMap((claim) => claim.entityRefs)
    expect(reportDataset.reports).toHaveLength(8)
    expect(claims).toHaveLength(31)
    expect(claims.every((claim) => claim.testEnvironment !== undefined)).toBe(true)
    expect(claims.filter((claim) => claim.testEnvironment === 'demo_mode')).toHaveLength(4)
    expect(claims.filter((claim) => claim.testEnvironment === 'ability_draft_match')).toHaveLength(4)
    expect(claims.filter((claim) => claim.id.startsWith('reddit-1y9ka44-'))).toHaveLength(2)
    expect(claims.filter((claim) => claim.id.startsWith('reddit-1yhie2f-'))).toHaveLength(8)
    const dpClaim = claims.find(
      (claim) => claim.id === 'reddit-1y9g5th-death-prophet-witchcraft-attack-interactions',
    )
    expect(dpClaim?.testEnvironment).toBe('unknown')
    expect(dpClaim?.entityRefs).toContainEqual(
      expect.objectContaining({
        label: 'Witchcraft',
        entityType: 'hero_innate',
        canonicalName: 'death_prophet_witchcraft',
        catalog: 'mechanic_facts',
        mappingState: 'mapped',
      }),
    )
    const sluggerClaim = claims.find(
      (claim) => claim.id === 'reddit-1qkz7db-earthshaker-innate-disabled',
    )
    expect(sluggerClaim?.entityRefs).toContainEqual(
      expect.objectContaining({
        label: 'Slugger',
        canonicalName: 'earthshaker_slugger',
        catalog: 'mechanic_facts',
        mappingState: 'mapped',
      }),
    )
    const skywrathClaim = claims.find(
      (claim) => claim.id === 'reddit-1s5xflj-skywrath-mystic-flare-innate',
    )
    expect(skywrathClaim?.entityRefs).toContainEqual(
      expect.objectContaining({
        label: 'Skywrath Mage innate',
        canonicalName: 'skywrath_mage_shield_of_the_scion',
        catalog: 'mechanic_facts',
        mappingState: 'mapped',
      }),
    )
    const nothlClaim = claims.find(
      (claim) => claim.id === 'reddit-1yhie2f-huskar-nothl-projection-cast-lock',
    )
    expect(nothlClaim?.entityRefs).toContainEqual(
      expect.objectContaining({
        label: 'Nothl Projection',
        canonicalName: 'dazzle_nothl_projection',
        catalog: 'ability_tags',
        mappingState: 'mapped',
      }),
    )
    const moonGlaivesRefs = entityRefs.filter((entity) => entity.label === 'Moon Glaives')
    expect(moonGlaivesRefs).toHaveLength(4)
    expect(
      moonGlaivesRefs.every(
        (entity) => entity.mappingState === 'mapped' && entity.canonicalName === 'luna_moon_glaive',
      ),
    ).toBe(true)
    expect(claims.filter((claim) => claim.status === 'needs_reproduction')).toHaveLength(27)
    expect(claims.filter((claim) => claim.status === 'stale')).toHaveLength(4)
    expect(claims.filter((claim) => claim.kind === 'facet_scaling' || claim.kind === 'facet_interaction').every((claim) => claim.status === 'stale')).toBe(true)
    const legacyFacetRefs = entityRefs.filter((entity) => entity.entityType === 'legacy_facet')
    expect(legacyFacetRefs).toHaveLength(6)
    expect(legacyFacetRefs.every((entity) => entity.mappingState === 'unresolved')).toBe(true)
    expect(claims.every((claim) => claim.reproductionPlan.comparisons.length >= 2)).toBe(true)
    const slardarClaim = claims.find((claim) => claim.id === 'reddit-1lhio6i-slardar-innate-scaling')
    expect(slardarClaim?.dependencyAuditLinks).toEqual([
      expect.objectContaining({
        requiredAbilityName: 'slardar_amplify_damage',
        dependentFactId: 'slardar_slithereen_crush:0:ability_dependency',
        relation: 'same_hero_context',
      }),
    ])
    expect(reportDataset.reports.every((report) => report.reportedPatch === null)).toBe(true)
    expect(claims.find((claim) => claim.matchId === '8588700876')).toBeDefined()
    expect(entityRefs.filter((entity) => entity.mappingState === 'mapped')).toHaveLength(78)
    expect(entityRefs.filter((entity) => entity.mappingState === 'unresolved')).toHaveLength(32)
  })

  it('rejects mapped entity types that have no compatible project catalog', () => {
    const incompatibleMappings = [
      { entityType: 'hero_model', catalog: 'ability_tags' },
      { entityType: 'ability', catalog: 'hero_meta' },
      { entityType: 'hero_innate', catalog: 'ability_tags' },
      { entityType: 'legacy_facet', catalog: 'mechanic_facts' },
      { entityType: 'innate_or_facet', catalog: 'mechanic_facts' },
      { entityType: 'ability_group', catalog: 'ability_tags' },
      { entityType: 'upgrade', catalog: 'mechanic_facts' },
      { entityType: 'unit', catalog: 'hero_meta' },
      { entityType: 'unknown', catalog: 'mechanic_facts' },
    ] as const

    for (const mapping of incompatibleMappings) {
      const dataset = validDataset()
      const claim = dataset.reports[0].claims[0]
      const invalid = {
        ...dataset,
        reports: [
          {
            ...dataset.reports[0],
            claims: [
              {
                ...claim,
                entityRefs: [
                  {
                    label: 'Mapped test entity',
                    entityType: mapping.entityType,
                    mappingState: 'mapped',
                    canonicalName: 'mapped_test_entity',
                    catalog: mapping.catalog,
                  },
                ],
              },
            ],
          },
        ],
      }

      const result = validateCommunityMechanicReportDataset(invalid)
      expect(result.valid).toBe(false)
      expect(result.issues).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            path: '$.reports[0].claims[0].entityRefs[0].catalog',
          }),
        ]),
      )
    }
  })

  it('requires facet-era claims and entity references to remain stale historical records', () => {
    const dataset = validDataset()
    const claim = dataset.reports[0].claims[0]
    const legacyClaim = { ...claim, kind: 'facet_scaling', status: 'stale', entityRefs: [{ label: 'Legacy facet', entityType: 'legacy_facet', mappingState: 'unresolved' }] }
    const historicalDataset = { ...dataset, reports: [{ ...dataset.reports[0], claims: [legacyClaim] }] }
    expect(validateCommunityMechanicReportDataset(historicalDataset)).toEqual({ valid: true, issues: [] })
    const activeDataset = { ...historicalDataset, reports: [{ ...historicalDataset.reports[0], claims: [{ ...legacyClaim, status: 'needs_reproduction' }] }] }
    const activeResult = validateCommunityMechanicReportDataset(activeDataset)
    expect(activeResult.valid).toBe(false)
    expect(activeResult.issues).toEqual(expect.arrayContaining([expect.objectContaining({ path: '$.reports[0].claims[0].status' })]))
  })

  it('rejects unsupported reported test environments', () => {
    const dataset = validDataset()
    const invalid = {
      ...dataset,
      reports: [
        {
          ...dataset.reports[0],
          claims: [
            {
              ...dataset.reports[0].claims[0],
              testEnvironment: 'live_server_guess',
            },
          ],
        },
      ],
    }

    const result = validateCommunityMechanicReportDataset(invalid)
    expect(result.valid).toBe(false)
    expect(result.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ path: '$.reports[0].claims[0].testEnvironment' }),
      ]),
    )
  })

  it('rejects duplicate IDs, unsupported statuses and non-Reddit source URLs', () => {
    const dataset = validDataset()
    const claim = dataset.reports[0].claims[0]
    const invalid = {
      ...dataset,
      reports: [
        dataset.reports[0],
        {
          ...dataset.reports[0],
          id: dataset.reports[0].id,
          source: {
            ...dataset.reports[0].source,
            url: 'https://example.com/r/Abilitydraft/comments/abc123/',
          },
          claims: [
            {
              ...claim,
              id: claim.id,
              status: 'verified',
            },
          ],
        },
      ],
    }

    const result = validateCommunityMechanicReportDataset(invalid)
    expect(result.valid).toBe(false)
    expect(result.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ path: '$.reports[1].id' }),
        expect.objectContaining({ path: '$.reports[1].source.url' }),
        expect.objectContaining({ path: '$.reports[1].claims[0].id' }),
        expect.objectContaining({ path: '$.reports[1].claims[0].status' }),
      ]),
    )
  })

  it('requires explicit patch-scoped reproduction details before a claim can be marked reproduced', () => {
    const dataset = validDataset()
    const claim = dataset.reports[0].claims[0]
    const missingReproduction = {
      ...dataset,
      reports: [
        {
          ...dataset.reports[0],
          claims: [{ ...claim, status: 'reproduced' }],
        },
      ],
    }

    const invalidResult = validateCommunityMechanicReportDataset(missingReproduction)
    expect(invalidResult.valid).toBe(false)
    expect(invalidResult.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ path: '$.reports[0].claims[0].reproduction' }),
      ]),
    )

    const reproduced = {
      ...dataset,
      reports: [
        {
          ...dataset.reports[0],
          claims: [
            {
              ...claim,
              status: 'reproduced',
              reproduction: {
                patch: '7.42a',
                method: 'match_replay',
                reference: 'match:1234567890',
                summary: 'Repeated in two controlled draft matches.',
              },
            },
          ],
        },
      ],
    }
    expect(validateCommunityMechanicReportDataset(reproduced)).toEqual({
      valid: true,
      issues: [],
    })
  })

  it('rejects guessed keys on unresolved entities and mapped refs without catalog names', () => {
    const dataset = validDataset()
    const claim = dataset.reports[0].claims[0]
    const invalid = {
      ...dataset,
      reports: [
        {
          ...dataset.reports[0],
          claims: [
            {
              ...claim,
              entityRefs: [
                {
                  label: 'Unknown innate',
                  entityType: 'hero_innate',
                  mappingState: 'unresolved',
                  canonicalName: 'guessed_innate_key',
                },
              ],
            },
          ],
        },
      ],
    }

    const result = validateCommunityMechanicReportDataset(invalid)
    expect(result.valid).toBe(false)
    expect(result.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ path: '$.reports[0].claims[0].entityRefs[0]' }),
      ]),
    )
  })

  it('requires at least two controlled comparisons in every reproduction plan', () => {
    const dataset = validDataset()
    const invalid = {
      ...dataset,
      reports: [
        {
          ...dataset.reports[0],
          claims: [
            {
              ...dataset.reports[0].claims[0],
              reproductionPlan: {
                setup: 'Use a controlled lobby.',
                comparisons: ['Only one case'],
                observe: 'Record the effect.',
              },
            },
          ],
        },
      ],
    }

    const result = validateCommunityMechanicReportDataset(invalid)
    expect(result.valid).toBe(false)
    expect(result.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          path: '$.reports[0].claims[0].reproductionPlan.comparisons',
        }),
      ]),
    )
  })

  it('rejects claims without a statement of uncertainty or related entities', () => {
    const dataset = validDataset()
    const invalid = {
      ...dataset,
      reports: [
        {
          ...dataset.reports[0],
          claims: [
            {
              ...dataset.reports[0].claims[0],
              uncertainty: '',
              relatedEntities: [],
            },
          ],
        },
      ],
    }

    const result = validateCommunityMechanicReportDataset(invalid)
    expect(result.valid).toBe(false)
    expect(result.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ path: '$.reports[0].claims[0].uncertainty' }),
        expect.objectContaining({ path: '$.reports[0].claims[0].relatedEntities' }),
      ]),
    )
  })
})

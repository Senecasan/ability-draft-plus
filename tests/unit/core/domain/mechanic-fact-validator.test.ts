import { describe, expect, it } from 'vitest'
import {
  MECHANIC_FACT_SCHEMA_VERSION,
  type MechanicFactDataset,
} from '@core/domain/mechanic-fact-model'
import { HERO_MODEL_MECHANIC_FACTS } from '@core/domain/hero-model-mechanic-facts'
import {
  isMechanicFactDataset,
  validateMechanicFactDataset,
} from '@core/domain/mechanic-fact-validator'

const validDataset = (): MechanicFactDataset => ({
  schemaVersion: MECHANIC_FACT_SCHEMA_VERSION,
  generatedAt: '2026-12-15T00:00:00.000Z',
  facts: [
    {
      id: 'test:stun',
      source: { kind: 'ability', name: 'test_stun' },
      patch: { verifiedFrom: '7.42a' },
      abilityDraftAvailability: 'available',
      trigger: { event: 'ability_cast', sourceAttribution: 'ability_owner' },
      target: { team: 'enemy', scope: 'primary_target', unitTypes: ['hero'] },
      effects: [
        {
          kind: 'status',
          status: {
            id: 'test_stun',
            type: 'stun',
            disposition: 'debuff',
            targetTeam: 'enemy',
            dispel: 'strong',
          },
          target: { team: 'enemy', scope: 'primary_target' },
          magnitude: { unit: 'seconds', operation: 'set', valuesByLevel: [1, 2, 3, 4] },
        },
      ],
      evidence: {
        state: 'verified',
        confidence: 'high',
        sources: [
          {
            sourceType: 'secondary_reference',
            url: 'https://liquipedia.net/dota2/Test',
            reviewedAt: '2026-12-15',
          },
        ],
      },
    },
  ],
})

describe('validateMechanicFactDataset', () => {
  it('validates target-hero-model conditions independently from the caster model', () => {
    const targetCopyFact = HERO_MODEL_MECHANIC_FACTS.find(
      (fact) => fact.id === 'phantomlancer:illusory-armaments:target-copy',
    )
    expect(targetCopyFact?.conditions).toEqual(
      expect.arrayContaining([
        { kind: 'target_hero_model', heroName: 'phantomlancer', state: 'required' },
      ]),
    )

    const invalid = {
      schemaVersion: MECHANIC_FACT_SCHEMA_VERSION,
      facts: [
        {
          ...targetCopyFact,
          conditions: [
            { kind: 'target_hero_model', heroName: '', state: 'present' },
          ],
        },
      ],
    }
    const result = validateMechanicFactDataset(invalid)
    expect(result.valid).toBe(false)
    expect(result.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ path: 'facts[0].conditions[0].heroName' }),
        expect.objectContaining({ path: 'facts[0].conditions[0].state' }),
      ]),
    )
  })

  it('records Earthshaker Slugger as a projectile-on-kill hero innate', () => {
    const slugger = HERO_MODEL_MECHANIC_FACTS.find(
      (fact) => fact.id === 'earthshaker:slugger:death-projectile',
    )
    expect(slugger).toMatchObject({
      source: {
        kind: 'hero_innate',
        name: 'earthshaker_slugger',
        heroName: 'earthshaker',
      },
      abilityDraftAvailability: 'unknown',
      trigger: { event: 'unit_died', sourceAttribution: 'ability_owner' },
    })
    expect(slugger?.effects).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ kind: 'projectile' }),
        expect.objectContaining({
          kind: 'damage',
          damage: {
            type: 'magical',
            mechanism: 'summon',
            attribution: 'ability_owner',
            targetTeam: 'enemy',
          },
        }),
      ]),
    )
    expect(slugger?.evidence.sources).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          sourceType: 'official_game_data',
          url: 'https://www.dota2.com/hero/earthshaker',
        }),
      ]),
    )
  })

  it('records Skywrath Mage Shield of the Scion per-damage-instance stacks', () => {
    const shield = HERO_MODEL_MECHANIC_FACTS.find(
      (fact) => fact.id === 'skywrathmage:shield-of-the-scion:damage-stack',
    )
    expect(shield).toMatchObject({
      source: {
        kind: 'hero_innate',
        name: 'skywrath_mage_shield_of_the_scion',
        heroName: 'skywrathmage',
      },
      abilityDraftAvailability: 'unknown',
      trigger: {
        event: 'damage_dealt',
        damageEventFilter: {
          sourceAttribution: 'ability_owner',
          targetTeams: ['enemy'],
        },
      },
    })
    expect(shield?.effects).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          kind: 'shield',
          notes: expect.stringContaining('independent 10-second duration'),
        }),
        expect.objectContaining({
          kind: 'other',
          notes: expect.stringContaining('+1 Intelligence'),
        }),
      ]),
    )
    expect(shield?.evidence.sources).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          sourceType: 'official_patch_note',
          url: 'https://www.dota2.com/patches/7.42',
        }),
      ]),
    )
  })

  it('records Death Prophet Witchcraft as an official patch-reviewed hero innate', () => {
    const witchcraft = HERO_MODEL_MECHANIC_FACTS.find(
      (fact) => fact.id === 'deathprophet:witchcraft:attack-ghost',
    )
    expect(witchcraft).toMatchObject({
      source: {
        kind: 'hero_innate',
        name: 'death_prophet_witchcraft',
        heroName: 'deathprophet',
      },
      patch: { verifiedFrom: '7.42a' },
      abilityDraftAvailability: 'unknown',
      trigger: { event: 'attack_landed' },
    })
    expect(witchcraft?.effects).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          kind: 'damage',
          notes: expect.stringContaining('15% + 1% per Death Prophet level'),
        }),
        expect.objectContaining({
          kind: 'heal',
          notes: expect.stringContaining('50% of the damage it dealt'),
        }),
      ]),
    )
    expect(witchcraft?.evidence.sources).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          sourceType: 'official_patch_note',
          url: 'https://www.dota2.com/patches/7.42',
        }),
      ]),
    )
  })

  it('accepts reviewed hero-model facts and requires explicit model ownership', () => {
    expect(
      validateMechanicFactDataset({
        schemaVersion: MECHANIC_FACT_SCHEMA_VERSION,
        facts: HERO_MODEL_MECHANIC_FACTS,
      }),
    ).toEqual({ valid: true, issues: [] })

    const invalid = {
      schemaVersion: MECHANIC_FACT_SCHEMA_VERSION,
      facts: [
        {
          ...HERO_MODEL_MECHANIC_FACTS[0],
          source: {
            kind: 'hero_innate',
            name: 'phantomlancer_illusory_armaments',
          },
        },
      ],
    }
    const result = validateMechanicFactDataset(invalid)
    expect(result.valid).toBe(false)
    expect(result.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          path: 'facts[0].source.heroName',
          message: expect.stringContaining('required for hero-model facts'),
        }),
      ]),
    )
  })

  it('accepts a canonical dataset with typed status, target and evidence facts', () => {
    const dataset = validDataset()
    expect(validateMechanicFactDataset(dataset)).toEqual({ valid: true, issues: [] })
    expect(isMechanicFactDataset(dataset)).toBe(true)
  })

  it('rejects unsupported schema versions and duplicate fact IDs', () => {
    const dataset = validDataset()
    const invalid = {
      ...dataset,
      schemaVersion: 99,
      facts: [dataset.facts[0], dataset.facts[0]],
    }

    const result = validateMechanicFactDataset(invalid)
    expect(result.valid).toBe(false)
    expect(result.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ path: '$.schemaVersion' }),
        expect.objectContaining({
          path: 'facts[1].id',
          message: expect.stringContaining('Duplicate'),
        }),
      ]),
    )
  })

  it('rejects unknown trigger/effect/status vocabulary rather than widening matches', () => {
    const dataset = validDataset()
    const invalid = {
      ...dataset,
      facts: [
        {
          ...dataset.facts[0],
          trigger: { event: 'any_event' },
          effects: [
            {
              kind: 'status',
              status: {
                id: 'unknown',
                type: 'generic_cc',
                disposition: 'debuff',
              },
            },
          ],
        },
      ],
    }

    const result = validateMechanicFactDataset(invalid)
    expect(result.valid).toBe(false)
    expect(result.issues.some((issue) => issue.path === 'facts[0].trigger')).toBe(true)
    expect(result.issues.some((issue) => issue.path === 'facts[0].effects[0].status')).toBe(true)
  })

  it('validates upgrade, status, health and timing conditions', () => {
    const dataset = validDataset()
    const invalid = {
      ...dataset,
      facts: [
        {
          ...dataset.facts[0],
          conditions: [
            { kind: 'upgrade', upgrade: 'talent', state: 'required' },
            { kind: 'status', statusId: '', state: 'present', subject: 'target' },
            {
              kind: 'health_threshold',
              subject: 'target',
              comparator: 'gte',
              valuePercent: 140,
            },
            { kind: 'timing', relation: 'during', event: 'not_an_event' },
          ],
        },
      ],
    }

    const result = validateMechanicFactDataset(invalid)
    expect(result.valid).toBe(false)
    expect(result.issues.length).toBeGreaterThanOrEqual(4)
  })

  it('validates status duration, magnitude and condition facts', () => {
    const dataset = validDataset()
    const invalid = {
      ...dataset,
      facts: [
        {
          ...dataset.facts[0],
          effects: [
            {
              ...dataset.facts[0].effects[0],
              status: {
                ...dataset.facts[0].effects[0].status,
                durationSecondsByLevel: [1, -2],
                magnitude: {
                  unit: 'damage_absorbed',
                  operation: 'add',
                  valuesByLevel: [100, Number.NaN],
                  perStack: 'yes',
                  maximumStacks: 0,
                },
                conditions: [{ kind: 'talent', talentName: '', descriptionKey: '' }],
              },
            },
          ],
        },
      ],
    }

    const result = validateMechanicFactDataset(invalid)
    expect(result.valid).toBe(false)
    expect(result.issues.some((issue) => issue.path.endsWith('durationSecondsByLevel'))).toBe(true)
    expect(
      result.issues.some((issue) => issue.path.endsWith('status.magnitude.valuesByLevel')),
    ).toBe(true)
    expect(
      result.issues.some((issue) => issue.path.endsWith('status.magnitude.maximumStacks')),
    ).toBe(true)
    expect(result.issues.some((issue) => issue.path.endsWith('status.conditions[0]'))).toBe(true)
  })

  it('requires explicit evidence and preserves unknown values as an allowed state', () => {
    const dataset = validDataset()
    const unknownButDocumented: MechanicFactDataset = {
      ...dataset,
      facts: [
        {
          ...dataset.facts[0],
          abilityDraftAvailability: 'unknown',
          trigger: { event: 'damage_dealt', sourceAttribution: 'unknown' },
          evidence: {
            state: 'needs_reproduction',
            confidence: 'unknown',
            sources: [
              {
                sourceType: 'community_report',
                url: 'https://reddit.com/r/AbilityDraft/test',
              },
            ],
          },
        },
      ],
    }
    expect(validateMechanicFactDataset(unknownButDocumented).valid).toBe(true)

    const noEvidence = {
      ...unknownButDocumented,
      facts: [
        {
          ...unknownButDocumented.facts[0],
          evidence: { state: 'verified', confidence: 'high', sources: [] },
        },
      ],
    }
    expect(validateMechanicFactDataset(noEvidence).valid).toBe(false)
  })

  it('rejects damage facts without paired type, mechanism and attribution', () => {
    const dataset = validDataset()
    const invalid = {
      ...dataset,
      facts: [
        {
          ...dataset.facts[0],
          effects: [{ kind: 'damage', damage: { type: 'magical', mechanism: 'periodic' } }],
        },
      ],
    }
    const result = validateMechanicFactDataset(invalid)
    expect(result.valid).toBe(false)
    expect(result.issues.some((issue) => issue.path === 'facts[0].effects[0].damage')).toBe(true)
  })

  it('validates the provisional Bex Mouth of Madness fact without numeric stack claims', () => {
    const fact = HERO_MODEL_MECHANIC_FACTS.find((entry) => entry.id === 'bex:mouth-of-madness:enemy-spell-damage')
    if (!fact) throw new Error('Missing Bex Mouth of Madness fact')

    const result = validateMechanicFactDataset({
      schemaVersion: MECHANIC_FACT_SCHEMA_VERSION,
      facts: [fact],
    })
    expect(result.valid).toBe(true)
    expect(result.issues).toEqual([])
    expect(fact.evidence.state).toBe('needs_reproduction')
    expect(fact.evidence.confidence).toBe('medium')
    expect(fact.effects.find((effect) => effect.kind === 'resource_change')?.magnitude).toBeUndefined()
  })

  it('does not accept a community-only source as proof for a verified fact', () => {
    const dataset = validDataset()
    const invalid = {
      ...dataset,
      facts: [
        {
          ...dataset.facts[0],
          evidence: {
            state: 'verified',
            confidence: 'high',
            sources: [
              {
                sourceType: 'community_report',
                url: 'https://reddit.com/r/AbilityDraft/test',
              },
            ],
          },
        },
      ],
    }

    const result = validateMechanicFactDataset(invalid)
    expect(result.valid).toBe(false)
    expect(
      result.issues.some((issue) => issue.message.includes('authoritative reference')),
    ).toBe(true)
  })

  it('validates resource operations only when an exact resource and resource_change effect are present', () => {
    const dataset = validDataset()
    const invalidOperation = {
      ...dataset,
      facts: [
        {
          ...dataset.facts[0],
          effects: [
            {
              kind: 'resource_change',
              resourceName: 'charge',
              resourceOperation: 'teleports',
            },
          ],
        },
      ],
    }
    const detachedOperation = {
      ...dataset,
      facts: [
        {
          ...dataset.facts[0],
          effects: [{ kind: 'movement_speed', resourceOperation: 'restores' }],
        },
      ],
    }
    const missingIdentity = {
      ...dataset,
      facts: [
        {
          ...dataset.facts[0],
          effects: [{ kind: 'resource_change', resourceOperation: 'restores' }],
        },
      ],
    }
    expect(validateMechanicFactDataset(invalidOperation).valid).toBe(false)
    expect(validateMechanicFactDataset(detachedOperation).valid).toBe(false)
    expect(validateMechanicFactDataset(missingIdentity).valid).toBe(false)
    const unknownOperation = {
      ...dataset,
      facts: [
        {
          ...dataset.facts[0],
          effects: [{ kind: 'resource_change', resourceName: 'charge' }],
        },
      ],
    }
    expect(validateMechanicFactDataset(unknownOperation).valid).toBe(true)
  })

})

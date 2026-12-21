import { describe, expect, it } from 'vitest'
import communityReports from '../../../../resources/research/community_mechanic_reports.json'
import { HERO_MODEL_MECHANIC_FACTS } from '@core/domain/hero-model-mechanic-facts'
import type { CommunityMechanicReportDataset } from '@core/domain/community-mechanic-report-model'

const reportDataset = communityReports as unknown as CommunityMechanicReportDataset
const reportClaims = reportDataset.reports.flatMap((report) => report.claims)
const factsById = new Map(HERO_MODEL_MECHANIC_FACTS.map((fact) => [fact.id, fact] as const))

function requiredFact(id: string) {
  const fact = factsById.get(id)
  if (!fact) {
    throw new Error('Missing hero-model mechanic fact: ' + id)
  }
  return fact
}

describe('hero-model mechanic facts', () => {
  it('keeps canonical fact IDs unique and every fact source-backed', () => {
    const ids = HERO_MODEL_MECHANIC_FACTS.map((fact) => fact.id)

    expect(new Set(ids).size).toBe(ids.length)
    for (const fact of HERO_MODEL_MECHANIC_FACTS) {
      expect(fact.source.kind).toBe('hero_innate')
      expect(fact.patch.verifiedFrom).toBeTruthy()
      if (fact.id === 'bex:mouth-of-madness:enemy-spell-damage') {
        expect(fact.evidence.state).toBe('needs_reproduction')
        expect(fact.evidence.confidence).toBe('medium')
      } else {
        expect(fact.evidence.state).toBe('verified')
      }
      expect(fact.evidence.sources.length).toBeGreaterThan(0)
      expect(
        fact.evidence.sources
          .filter((source) => source.sourceType !== 'internal_note')
          .every((source) => source.url && source.reviewedAt),
      ).toBe(true)
    }
  })

  it('records Mouth of Madness as a provisional model-owned resource reaction', () => {
    const fact = requiredFact('bex:mouth-of-madness:enemy-spell-damage')

    expect(fact.source).toEqual({
      kind: 'hero_innate',
      name: 'bex_madness',
      heroName: 'bex',
    })
    expect(fact.abilityDraftAvailability).toBe('available')
    expect(fact.trigger).toMatchObject({
      event: 'damage_dealt',
      sourceAttribution: 'ability_owner',
      damageEventFilter: {
        sourceAttribution: 'ability_owner',
        damageMechanisms: ['direct', 'periodic'],
        targetTeams: ['enemy'],
      },
    })
    const resourceEffect = fact.effects.find((effect) => effect.kind === 'resource_change')
    expect(resourceEffect).toMatchObject({
      kind: 'resource_change',
      resourceName: 'madness',
      resourceOperation: 'generates',
    })
    expect(resourceEffect?.magnitude).toBeUndefined()
    expect(fact.conditions).toContainEqual({
      kind: 'hero_model',
      heroName: 'bex',
      state: 'required',
    })
    expect(fact.evidence).toMatchObject({
      state: 'needs_reproduction',
      confidence: 'medium',
    })
    expect(fact.evidence.sources).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          sourceType: 'official_game_data',
          url: 'https://www.dota2.com/bex',
        }),
        expect.objectContaining({
          sourceType: 'secondary_reference',
          url: 'https://dotafury.gg/en/heroes/bex-bogg',
        }),
        expect.objectContaining({
          sourceType: 'internal_note',
        }),
      ]),
    )
  })

  it('records Witchcraft as an attack-landed hero-model effect without assuming draft availability', () => {
    const fact = requiredFact('deathprophet:witchcraft:attack-ghost')

    expect(fact.abilityDraftAvailability).toBe('unknown')
    expect(fact.trigger).toMatchObject({
      event: 'attack_landed',
      sourceAttribution: 'ability_owner',
    })
    expect(fact.target).toMatchObject({ team: 'enemy', scope: 'primary_target' })
    expect(fact.effects.map((effect) => effect.kind)).toEqual(
      expect.arrayContaining(['damage', 'heal']),
    )
    expect(fact.evidence.sources).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          sourceType: 'official_patch_note',
          url: 'https://www.dota2.com/patches/7.42',
        }),
      ]),
    )
  })

  it('does not infer Ability Draft innate availability from ordinary hero documentation', () => {
    const unverifiedDraftAvailabilityIds = [
      'earthshaker:slugger:death-projectile',
      'skywrathmage:shield-of-the-scion:damage-stack',
      'chen:zealot:controlled-unit-bonuses',
      'chen:zealot:anointed-zealot',
      'visage:silent-as-the-grave:flying-movement',
    ]

    for (const id of unverifiedDraftAvailabilityIds) {
      expect(requiredFact(id).abilityDraftAvailability).toBe('unknown')
    }
  })

  it('keeps mapped Chen and Visage community reports in reproduction status', () => {
    const chenClaim = reportClaims.find(
      (claim) => claim.id === 'reddit-1yhie2f-chen-zealot-innate-fix',
    )
    const visageClaim = reportClaims.find(
      (claim) => claim.id === 'reddit-1yhie2f-visage-silent-as-grave-vision',
    )

    expect(chenClaim?.status).toBe('needs_reproduction')
    expect(chenClaim?.entityRefs).toContainEqual(
      expect.objectContaining({
        label: 'Zealot',
        canonicalName: 'chen_zealot',
        catalog: 'mechanic_facts',
        mappingState: 'mapped',
      }),
    )
    expect(visageClaim?.status).toBe('needs_reproduction')
    expect(visageClaim?.entityRefs).toContainEqual(
      expect.objectContaining({
        label: 'Silent as the Grave',
        canonicalName: 'visage_silent_as_the_grave',
        catalog: 'mechanic_facts',
        mappingState: 'mapped',
      }),
    )
    expect(visageClaim?.entityRefs).toContainEqual(
      expect.objectContaining({
        label: 'Flying vision effect',
        entityType: 'unknown',
        mappingState: 'unresolved',
      }),
    )
  })

  it('distinguishes Visage flying movement from flying vision', () => {
    const fact = requiredFact('visage:silent-as-the-grave:flying-movement')
    const notes = fact.effects.map((effect) => effect.notes ?? '').join(' ')

    expect(notes).toContain('flying movement')
    expect(notes).toContain('not a grant of flying vision')
  })

  it('keeps Chen Zealot recipients scoped to Chen-controlled creeps', () => {
    const passive = requiredFact('chen:zealot:controlled-unit-bonuses')
    const targets = passive.effects.map((effect) => effect.target)

    expect(passive.abilityDraftAvailability).toBe('unknown')
    expect(targets.length).toBeGreaterThan(0)
    expect(
      targets.every(
        (target) =>
          target?.scope === 'controlled_units' &&
          target.team === 'ally' &&
          target.ownership === 'caster_controlled' &&
          target.unitTypes?.includes('controlled_creep'),
      ),
    ).toBe(true)
  })

  it('models Shield of the Scion as qualifying damage events rather than casts alone', () => {
    const fact = requiredFact('skywrathmage:shield-of-the-scion:damage-stack')

    expect(fact.trigger.event).toBe('damage_dealt')
    expect(fact.trigger.damageEventFilter).toMatchObject({
      sourceAttribution: 'ability_owner',
      targetTeams: ['enemy'],
      excludedDamageProperties: ['hp_removal', 'item_source'],
    })
    expect(fact.abilityDraftAvailability).toBe('unknown')
  })
})

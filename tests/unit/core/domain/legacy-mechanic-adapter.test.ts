import { describe, expect, it } from 'vitest'
import {
  getInnateAbilityMechanics,
  INNATE_ABILITY_MECHANICS,
  type InnateAbilityMechanic,
} from '@core/domain/innate-ability-mechanics'
import { adaptLegacyAbilityMechanics } from '@core/domain/legacy-mechanic-adapter'
import { validateMechanicFactDataset } from '@core/domain/mechanic-fact-validator'

describe('adaptLegacyAbilityMechanics', () => {
  it('preserves attack-counter event sources, thresholds, miss semantics and upgrade gates', () => {
    const mechanics: InnateAbilityMechanic[] = [
      {
        kind: 'damage',
        trigger: 'damage_dealt',
        damageType: 'pure',
        damageMechanism: 'conditional',
        damageAttribution: 'ability_owner',
        targetTeam: 'enemy',
        eventCounters: [
          {
            events: [
              {
                event: 'incoming_attack_counted',
                sourceAttribution: 'target',
                countedMissReasons: ['evasion', 'blind', 'uphill_disadvantage'],
              },
              {
                event: 'attack_landed',
                sourceAttribution: 'ability_owner',
                requiredUpgrade: 'scepter',
              },
            ],
            requiredCountByLevel: [7, 6, 5, 4],
            resetsAfterTrigger: true,
          },
        ],
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Axe — incoming attacks and Scepter attacks advance Counter Helix.',
      },
    ]

    const [fact] = adaptLegacyAbilityMechanics('axe_counter_helix', mechanics)
    expect(fact.trigger).toMatchObject({
      event: 'damage_dealt',
      damage: {
        type: 'pure',
        mechanism: 'conditional',
        attribution: 'ability_owner',
      },
      eventCounters: [
        {
          events: [
            {
              event: 'incoming_attack_counted',
              sourceAttribution: 'target',
              countedMissReasons: ['evasion', 'blind', 'uphill_disadvantage'],
            },
            {
              event: 'attack_landed',
              sourceAttribution: 'ability_owner',
              requiredUpgrade: 'scepter',
            },
          ],
          requiredCountByLevel: [7, 6, 5, 4],
          resetsAfterTrigger: true,
        },
      ],
    })
    expect(validateMechanicFactDataset({ schemaVersion: 1, facts: [fact] }).valid).toBe(true)

    const invalidFact = JSON.parse(JSON.stringify(fact)) as {
      trigger: { eventCounters: { events: { event: string }[] }[] }
    }
    invalidFact.trigger.eventCounters[0].events[0].event = 'unknown_event'
    const invalid = validateMechanicFactDataset({
      schemaVersion: 1,
      facts: [invalidFact],
    })
    expect(invalid.valid).toBe(false)
    expect(
      invalid.issues.some((issue) => issue.path.includes('eventCounters[0].events[0].event')),
    ).toBe(true)

    const invalidMissReasons = JSON.parse(JSON.stringify(fact)) as {
      trigger: {
        eventCounters: { events: { countedMissReasons?: string[] }[] }[]
      }
    }
    invalidMissReasons.trigger.eventCounters[0].events[0].countedMissReasons = ['all_misses']
    const invalidMissReasonDataset = validateMechanicFactDataset({
      schemaVersion: 1,
      facts: [invalidMissReasons],
    })
    expect(invalidMissReasonDataset.valid).toBe(false)
    expect(
      invalidMissReasonDataset.issues.some((issue) =>
        issue.path.includes('eventCounters[0].events[0].countedMissReasons'),
      ),
    ).toBe(true)
  })

  it('maps created unit classes and recipient effects without hard-coded ability pairs', () => {
    const mechanics: InnateAbilityMechanic[] = [
      {
        kind: 'summon',
        trigger: 'cast',
        unitType: 'controlled_summon',
        verifiedPatch: '7.42a',
        evidence: 'https://liquipedia.net/dota2/Test — creates a controlled summon.',
      },
      {
        kind: 'buff',
        trigger: 'cast',
        targetTeam: 'ally',
        affectedUnitTypes: ['controlled_summon'],
        effects: ['attack_speed', 'movement_speed'],
        verifiedPatch: '7.42a',
        evidence: 'https://liquipedia.net/dota2/Test — buff applies to controlled summons.',
      },
    ]

    const facts = adaptLegacyAbilityMechanics('test_spell', mechanics)
    expect(facts).toHaveLength(2)
    expect(facts[0].effects[0]).toMatchObject({
      kind: 'unit_creation',
      unitCreation: {
        unitType: 'controlled_summon',
        ownership: 'caster_controlled',
      },
    })
    expect(facts[1].effects.map((effect) => effect.kind)).toEqual([
      'other',
      'attack_speed',
      'movement_speed',
    ])
    expect(facts[1].target).toEqual({ team: 'ally', unitTypes: ['controlled_summon'] })
    expect(facts[1].effects[1].target?.unitTypes).toEqual(['controlled_summon'])
    expect(facts[1].effects[2].target?.unitTypes).toEqual(['controlled_summon'])
    expect(facts[1].evidence.state).toBe('verified')
  })

  it('preserves exact status identity and status recipient', () => {
    const mechanics: InnateAbilityMechanic[] = [
      {
        kind: 'debuff',
        trigger: 'cast',
        targetTeam: 'enemy',
        statusEffects: [
          {
            id: 'test_root',
            type: 'root',
            disposition: 'debuff',
            targetTeam: 'enemy',
            dispel: 'basic',
          },
          {
            id: 'test_silence',
            type: 'silence',
            disposition: 'debuff',
            targetTeam: 'enemy',
            dispel: 'basic',
          },
        ],
        verifiedPatch: '7.42a',
        evidence: 'https://liquipedia.net/dota2/Test — applies two distinct statuses.',
      },
    ]

    const [fact] = adaptLegacyAbilityMechanics('test_control', mechanics)
    expect(
      fact.effects.filter((effect) => effect.kind === 'status').map((effect) => effect.status?.id),
    ).toEqual(['test_root', 'test_silence'])
  })

  it('keeps unspecified illusion strength as a generic illusion class', () => {
    const mechanics: InnateAbilityMechanic[] = [
      {
        kind: 'illusion',
        trigger: 'cast',
        verifiedPatch: '7.42a',
        evidence: 'https://liquipedia.net/dota2/Test — creates illusions.',
      },
    ]

    const [fact] = adaptLegacyAbilityMechanics('test_illusion', mechanics)
    expect(fact.effects[0]).toMatchObject({
      kind: 'unit_creation',
      unitCreation: { unitType: 'illusion' },
    })
    expect(validateMechanicFactDataset({ schemaVersion: 1, facts: [fact] }).valid).toBe(true)
  })

  it('keeps missing damage attribution and Ability Draft availability unknown', () => {
    const mechanics: InnateAbilityMechanic[] = [
      {
        kind: 'damage',
        trigger: 'damage_dealt',
        damageType: 'magical',
        damageMechanism: 'periodic',
        verifiedPatch: '7.42a',
        evidence: 'https://liquipedia.net/dota2/Test — periodic magical damage.',
      },
    ]

    const [fact] = adaptLegacyAbilityMechanics('test_damage', mechanics)
    expect(fact.abilityDraftAvailability).toBe('unknown')
    expect(fact.effects[0].damage?.attribution).toBe('unknown')
    expect(fact.trigger.sourceAttribution).toBeUndefined()
    expect(validateMechanicFactDataset({ schemaVersion: 1, facts: [fact] }).valid).toBe(true)
  })

  it('preserves explicitly reviewed illusion ownership separately from the copy source', () => {
    const [fact] = adaptLegacyAbilityMechanics('shadow_demon_disruption', [
      {
        kind: 'illusion',
        trigger: 'cast',
        unitType: 'illusion',
        unitOwnership: 'caster_created',
        copySource: 'target',
        availableInAbilityDraft: true,
        verifiedPatch: '7.42a',
        evidence: 'https://liquipedia.net/dota2/Shadow_Demon — Disruption creates target-copy illusions controlled by its caster.',
      },
    ])

    expect(fact.effects[0]).toMatchObject({
      kind: 'unit_creation',
      unitCreation: {
        unitType: 'illusion',
        ownership: 'caster_created',
        copySource: 'target',
      },
    })
    expect(validateMechanicFactDataset({ schemaVersion: 1, facts: [fact] }).valid).toBe(true)
  })

  it('preserves Ability Draft, model and upgrade gates as independent conditions', () => {
    const mechanics: InnateAbilityMechanic[] = [
      {
        kind: 'illusion',
        trigger: 'cast',
        copySource: 'target',
        targetTeam: 'enemy',
        upgrade: 'scepter',
        requiredHeroModel: 'grimstroke',
        requiredAbilities: ['grimstroke_soul_chain'],
        availableInAbilityDraft: true,
        variantAbilityName: 'grimstroke_dark_portrait',
        verifiedPatch: '7.42a',
        evidence: 'https://liquipedia.net/dota2/Grimstroke — upgrade- and model-gated illusion.',
      },
    ]

    const [fact] = adaptLegacyAbilityMechanics('grimstroke_soul_chain', mechanics)
    expect(fact.abilityDraftAvailability).toBe('available')
    expect(fact.source.heroName).toBeUndefined()
    expect(fact.conditions).toEqual(
      expect.arrayContaining([
        { kind: 'upgrade', upgrade: 'scepter', state: 'required' },
        { kind: 'hero_model', heroName: 'grimstroke', state: 'required' },
        { kind: 'ability', abilityName: 'grimstroke_soul_chain', state: 'required' },
      ]),
    )
    expect(fact.relationships).toEqual(
      expect.arrayContaining([{ kind: 'requires', targetAbilityName: 'grimstroke_soul_chain' }]),
    )
    expect(validateMechanicFactDataset({ schemaVersion: 1, facts: [fact] }).valid).toBe(true)
  })

  it('retains explicit Ability Draft exclusion and does not infer a created unit type', () => {
    const mechanics: InnateAbilityMechanic[] = [
      {
        kind: 'summon',
        trigger: 'cast',
        availableInAbilityDraft: false,
        verifiedPatch: '7.42a',
        evidence: 'https://liquipedia.net/dota2/Test — not available in Ability Draft.',
      },
    ]

    const [fact] = adaptLegacyAbilityMechanics('test_unavailable', mechanics)
    expect(fact.abilityDraftAvailability).toBe('unavailable')
    expect(fact.effects[0]).toMatchObject({
      kind: 'other',
      notes: expect.stringContaining('does not identify'),
    })
    expect(validateMechanicFactDataset({ schemaVersion: 1, facts: [fact] }).valid).toBe(true)
  })

  it('preserves exact status dependencies as typed relationship edges', () => {
    const mechanics: InnateAbilityMechanic[] = [
      {
        kind: 'attack_modifier',
        trigger: 'on_hit',
        targetTeam: 'enemy',
        targetStatusInteractions: [{ statusId: 'sticky_napalm', relationship: 'benefits' }],
        verifiedPatch: '7.42a',
        evidence: 'https://liquipedia.net/dota2/Test — benefits from a named target status.',
      },
      {
        kind: 'damage',
        trigger: 'damage_dealt',
        targetTeam: 'enemy',
        targetStatusInteractions: [{ statusId: 'nightmare_sleep', relationship: 'requires' }],
        verifiedPatch: '7.42a',
        evidence: 'https://liquipedia.net/dota2/Test — requires a named target status.',
      },
    ]

    const facts = adaptLegacyAbilityMechanics('test_status_followup', mechanics)
    expect(facts[0].relationships).toEqual([
      {
        kind: 'benefits_from',
        targetStatusId: 'sticky_napalm',
      },
    ])
    expect(facts[1].relationships?.[0]).toMatchObject({
      kind: 'requires',
      targetStatusId: 'nightmare_sleep',
    })
    expect(validateMechanicFactDataset({ schemaVersion: 1, facts }).valid).toBe(true)
  })

  it('preserves dispel strength as typed data and keeps unknown strength unknown', () => {
    const mechanics: InnateAbilityMechanic[] = [
      {
        kind: 'dispel',
        trigger: 'cast',
        targetTeam: 'ally',
        dispelStrength: 'strong',
        verifiedPatch: '7.42a',
        evidence: 'https://liquipedia.net/dota2/Test — provides a strong dispel.',
      },
      {
        kind: 'dispel',
        trigger: 'cast',
        targetTeam: 'ally',
        verifiedPatch: '7.42a',
        evidence: 'https://liquipedia.net/dota2/Test — dispel strength not documented.',
      },
    ]

    const facts = adaptLegacyAbilityMechanics('test_dispel', mechanics)
    expect(facts[0].effects).toEqual([
      {
        kind: 'dispel',
        dispel: { strength: 'strong' },
        target: { team: 'ally' },
      },
    ])
    expect(facts[1].effects[0]).toEqual({
      kind: 'dispel',
      dispel: { strength: 'unknown' },
      target: { team: 'ally' },
    })
    expect(validateMechanicFactDataset({ schemaVersion: 1, facts }).valid).toBe(true)
  })

  it('preserves status type/family dependencies and affected-side qualifiers', () => {
    const mechanics: InnateAbilityMechanic[] = [
      {
        kind: 'attack_modifier',
        trigger: 'on_hit',
        targetStatusInteractions: [
          { statusType: 'root', relationship: 'requires', targetTeam: 'enemy' },
          {
            statusFamily: 'crowd_control',
            disposition: 'debuff',
            relationship: 'benefits',
          },
        ],
        verifiedPatch: '7.42a',
        evidence: 'https://liquipedia.net/dota2/Test — consumes reviewed status selectors.',
      },
    ]

    const [adapted] = adaptLegacyAbilityMechanics('test_status_family', mechanics)
    expect(adapted.relationships).toEqual([
      {
        kind: 'requires',
        targetStatusType: 'root',
        targetStatusTeam: 'enemy',
      },
      {
        kind: 'benefits_from',
        targetStatusFamily: 'crowd_control',
        targetStatusDisposition: 'debuff',
      },
    ])
    expect(validateMechanicFactDataset({ schemaVersion: 1, facts: [adapted] }).valid).toBe(true)
  })

  it('preserves both directed Troll Battle Stance transitions with the model gate', () => {
    const meleeFact = adaptLegacyAbilityMechanics(
      'troll_warlord_whirling_axes_melee',
      getInnateAbilityMechanics('troll_warlord_whirling_axes_melee'),
    )[0]
    const rangedFact = adaptLegacyAbilityMechanics(
      'troll_warlord_whirling_axes_ranged',
      getInnateAbilityMechanics('troll_warlord_whirling_axes_ranged'),
    )[0]

    expect(meleeFact.effects).toContainEqual({
      kind: 'transformation',
      transformation: { id: 'battle_stance', state: 'enabled' },
    })
    expect(rangedFact.effects).toContainEqual({
      kind: 'transformation',
      transformation: { id: 'battle_stance', state: 'disabled' },
    })
    for (const fact of [meleeFact, rangedFact]) {
      expect(fact.conditions).toContainEqual({
        kind: 'hero_model',
        heroName: 'trollwarlord',
        state: 'required',
      })
      expect(fact.abilityDraftAvailability).toBe('available')
      expect(fact.evidence.state).toBe('verified')
      expect(fact.evidence.sources[0].url).toBe('https://liquipedia.net/dota2/Troll_Warlord')
    }
    expect(
      validateMechanicFactDataset({ schemaVersion: 1, facts: [meleeFact, rangedFact] }).valid,
    ).toBe(true)
  })

  it('does not infer a transformation direction when legacy metadata is absent', () => {
    const [fact] = adaptLegacyAbilityMechanics('unknown_toggle', [
      {
        kind: 'transformation',
        trigger: 'cast',
        verifiedPatch: 'test-fixture',
        evidence: 'https://liquipedia.net/dota2/Test — transformation direction is unspecified.',
      },
    ])

    expect(fact.effects).toEqual([
      {
        kind: 'transformation',
        notes: 'Legacy transformation has no explicit target state; direction remains unknown.',
      },
    ])
    expect(validateMechanicFactDataset({ schemaVersion: 1, facts: [fact] }).valid).toBe(true)
  })

  it('rejects malformed transformation directions and directions on non-transformation effects', () => {
    const [fact] = adaptLegacyAbilityMechanics(
      'troll_warlord_whirling_axes_melee',
      getInnateAbilityMechanics('troll_warlord_whirling_axes_melee'),
    )
    const invalidState = JSON.parse(JSON.stringify(fact)) as typeof fact
    const invalidTransformation = invalidState.effects.find((effect) => effect.transformation)
    if (!invalidTransformation?.transformation) throw new Error('Expected typed transformation.')
    invalidTransformation.transformation.state = 'toggle' as 'enabled'

    const invalidKind = JSON.parse(JSON.stringify(fact)) as typeof fact
    const wrongKindTransformation = invalidKind.effects.find((effect) => effect.transformation)
    if (!wrongKindTransformation) throw new Error('Expected typed transformation.')
    ;(wrongKindTransformation as { kind: string }).kind = 'other'

    expect(
      validateMechanicFactDataset({ schemaVersion: 1, facts: [invalidState] }).valid,
    ).toBe(false)
    expect(
      validateMechanicFactDataset({ schemaVersion: 1, facts: [invalidKind] }).valid,
    ).toBe(false)
  })

  it('adapts the shipped legacy mechanic registry into a valid version-1 dataset', () => {
    const facts = Object.entries(INNATE_ABILITY_MECHANICS).flatMap(([abilityName, mechanics]) =>
      adaptLegacyAbilityMechanics(abilityName, mechanics),
    )

    const result = validateMechanicFactDataset({
      schemaVersion: 1,
      facts,
    })

    expect(facts.length).toBeGreaterThan(0)
    expect(result.valid).toBe(true)
    expect(result.issues).toEqual([])
  })

  it('does not promote a community-only report to a verified mechanic', () => {
    const mechanics: InnateAbilityMechanic[] = [
      {
        kind: 'damage',
        trigger: 'damage_dealt',
        damageType: 'magical',
        damageMechanism: 'periodic',
        verifiedPatch: '7.42a',
        evidence: 'https://reddit.com/r/AbilityDraft/test — player-reported periodic damage.',
      },
    ]

    const [fact] = adaptLegacyAbilityMechanics('community_lead', mechanics)
    expect(fact.evidence.state).toBe('discovered')
    expect(fact.evidence.confidence).toBe('low')
    expect(validateMechanicFactDataset({ schemaVersion: 1, facts: [fact] }).valid).toBe(true)
  })
  
  it('adapts explicit resource actions without guessing actions for unannotated records', () => {
    const rearm = adaptLegacyAbilityMechanics(
      'tinker_rearm',
      INNATE_ABILITY_MECHANICS.tinker_rearm,
    )
    const magnetize = adaptLegacyAbilityMechanics(
      'earth_spirit_magnetize',
      INNATE_ABILITY_MECHANICS.earth_spirit_magnetize,
    )
    const boulderSmash = adaptLegacyAbilityMechanics(
      'earth_spirit_boulder_smash',
      INNATE_ABILITY_MECHANICS.earth_spirit_boulder_smash,
    )
    const grip = adaptLegacyAbilityMechanics(
      'earth_spirit_geomagnetic_grip',
      INNATE_ABILITY_MECHANICS.earth_spirit_geomagnetic_grip,
    )
    const rollingBoulder = adaptLegacyAbilityMechanics(
      'earth_spirit_rolling_boulder',
      INNATE_ABILITY_MECHANICS.earth_spirit_rolling_boulder,
    )
    const resourceEffect = (facts: typeof rearm) =>
      facts.flatMap((fact) => fact.effects).find((effect) => effect.kind === 'resource_change')
    expect(resourceEffect(rearm)).toMatchObject({
      kind: 'resource_change',
      resourceName: 'charge',
      resourceOperation: 'restores',
    })
    expect(resourceEffect(magnetize)).toMatchObject({
      resourceName: 'stone_remnant',
      resourceOperation: 'grants',
    })
    expect(resourceEffect(boulderSmash)).toMatchObject({
      resourceName: 'stone_remnant',
      resourceOperation: 'uses',
    })
    expect(resourceEffect(grip)).toMatchObject({
      resourceName: 'stone_remnant',
      resourceOperation: 'uses',
    })
    expect(resourceEffect(rollingBoulder)).toMatchObject({
      resourceName: 'stone_remnant',
      resourceOperation: 'consumes',
    })
    const adapted = [...rearm, ...magnetize, ...boulderSmash, ...grip, ...rollingBoulder]
    expect(validateMechanicFactDataset({ schemaVersion: 1, facts: adapted }).valid).toBe(true)
    const legacyMana = adaptLegacyAbilityMechanics(
      'lion_mana_drain',
      INNATE_ABILITY_MECHANICS.lion_mana_drain,
    ).flatMap((fact) => fact.effects).find((effect) => effect.kind === 'resource_change')
    expect(legacyMana?.resourceOperation).toBeUndefined()
  })

})

import { describe, expect, it } from 'vitest'
import { evaluateAbilityInteractions } from '@core/domain/ability-interaction-engine'
import { ABILITY_INTERACTION_RULES } from '@core/domain/ability-interaction-rules'
import { adaptAbilityInteractionRule } from '@core/domain/ability-interaction-fact-adapter'
import {
  normalizeLegacyAbilityInteractionResult,
  projectCanonicalAbilityInteractionResults,
} from '@core/domain/ability-interaction-result-contract'
import { adaptLegacyAbilityMechanics } from '@core/domain/legacy-mechanic-adapter'
import { composeMechanicPlans } from '@core/domain/mechanic-plan-composer'
import { validateMechanicFactDataset } from '@core/domain/mechanic-fact-validator'
import {
  getInnateAbilityMechanics,
  INNATE_ABILITY_MECHANICS,
  type InnateAbilityMechanic,
} from '@core/domain/innate-ability-mechanics'
import abilityTags from '../../../../resources/data/ability_tags.json'
import type { MechanicFactBinding } from '@core/domain/mechanic-fact-matcher'

const excludedProperties = {
  hp_removal: false,
  no_reflection: false,
  item_source: false,
} as const

const eligiblePeriodicDamage: InnateAbilityMechanic = {
  kind: 'damage',
  trigger: 'damage_dealt',
  damageType: 'magical',
  damageMechanism: 'periodic',
  damageAttribution: 'ability_owner',
  damageEventProperties: excludedProperties,
  targetTeam: 'enemy',
  availableInAbilityDraft: true,
  verifiedPatch: '7.42a',
  evidence: 'https://liquipedia.net/dota2/Kunkka — eligible owner-sourced periodic spell damage.',
}

function composeWithDamageSource(
  ruleId: string,
  sourceAbilityName: string,
  sourceMechanics: readonly InnateAbilityMechanic[],
) {
  const listenerFacts = adaptAbilityInteractionRule(interactionRule(ruleId))
  return composeMechanicPlans({
    draftedFacts: listenerFacts.map((fact) => ({ fact, ownerSide: 'friendly' as const })),
    candidateFacts: bindFacts(sourceAbilityName, sourceMechanics),
    patch: '7.42a',
  })
}

function bindFacts(
  abilityName: string,
  mechanics: readonly InnateAbilityMechanic[],
  ownerSide: MechanicFactBinding['ownerSide'] = 'friendly',
): MechanicFactBinding[] {
  return adaptLegacyAbilityMechanics(abilityName, mechanics).map((fact) => ({
    fact,
    ownerSide,
  }))
}

function interactionRule(id: string) {
  const rule = ABILITY_INTERACTION_RULES.find((entry) => entry.id === id)
  if (!rule) throw new Error(`Missing interaction rule: ${id}`)
  return rule
}

function composeWithSource(
  ruleId: string,
  sourceMechanic: InnateAbilityMechanic,
  draftedAbilityNames?: readonly string[],
  companionOwnerRole: MechanicFactBinding['ownerRole'] = 'self',
) {
  const rule = interactionRule(ruleId)
  const listenerFacts = adaptAbilityInteractionRule(rule)
  const drafted = [
    ...listenerFacts.map((fact) => ({ fact, ownerSide: 'friendly' as const })),
    ...(draftedAbilityNames ?? []).flatMap((abilityName) =>
      bindFacts(abilityName, getInnateAbilityMechanics(abilityName)).map((binding) => ({
        ...binding,
        ownerRole: companionOwnerRole,
      })),
    ),
  ]
  return composeMechanicPlans({
    draftedFacts: drafted,
    candidateFacts: bindFacts('kunkka_torrent', [sourceMechanic]),
    patch: '7.42a',
  })
}

function composeWithDraftedSource(
  ruleId: string,
  sourceAbilityName: string,
  sourceMechanics: readonly InnateAbilityMechanic[],
  additionalDraftedAbilityNames: readonly string[] = [],
) {
  const rule = interactionRule(ruleId)
  const draftedAbilityNames = [sourceAbilityName, ...additionalDraftedAbilityNames]
  const draftedFacts = [
    ...bindFacts(sourceAbilityName, sourceMechanics),
    ...additionalDraftedAbilityNames.flatMap((abilityName) =>
      bindFacts(abilityName, getInnateAbilityMechanics(abilityName)),
    ),
  ]
  const candidateFacts = adaptAbilityInteractionRule(rule).map((fact) => ({
    fact,
    ownerSide: 'friendly' as const,
  }))

  return composeMechanicPlans({
    draftedFacts,
    candidateFacts,
    draftedAbilityNames,
    patch: '7.42a',
  })
}

function composeWithNeitherAbilityDrafted(
  ruleId: string,
  sourceAbilityName: string,
  sourceMechanics: readonly InnateAbilityMechanic[],
) {
  const candidateFacts = [
    ...bindFacts(sourceAbilityName, sourceMechanics),
    ...adaptAbilityInteractionRule(interactionRule(ruleId)).map((fact) => ({
      fact,
      ownerSide: 'friendly' as const,
    })),
  ]
  return composeMechanicPlans({
    draftedFacts: [],
    candidateFacts,
    patch: '7.42a',
  })
}

function matchingEvents(
  result: ReturnType<typeof composeWithSource> | ReturnType<typeof composeWithDamageSource>,
  listenerAbilityName: string,
  sourceAbilityName = 'kunkka_torrent',
) {
  return result.plans.flatMap((plan) =>
    plan.matches.filter(
      (match) =>
        match.kind === 'event_reaction' &&
        match.sourceAbilityName === sourceAbilityName &&
        match.candidateAbilityName === listenerAbilityName,
    ),
  )
}

describe('adaptAbilityInteractionRule', () => {
  it('adapts Sticky Napalm into typed listeners with exact event and target requirements', () => {
    const rule = interactionRule('batrider-sticky-napalm-owner-damage-events')
    const facts = adaptAbilityInteractionRule(rule)

    expect(facts).toHaveLength(4)
    expect(facts.map((fact) => fact.trigger.damageEventFilter?.damageMechanisms[0])).toEqual([
      'direct',
      'periodic',
      'attack_modifier',
      'conditional',
    ])
    expect(facts.every((fact) => fact.trigger.sourceAttribution === 'ability_owner')).toBe(true)
    expect(facts.every((fact) => fact.trigger.damageEventFilter?.targetTeams.includes('enemy'))).toBe(
      true,
    )
    expect(
      facts.map((fact) => fact.trigger.damageEventFilter?.requiredTargetStatusIds),
    ).toEqual(Array(4).fill(['sticky_napalm']))
    expect(facts[1].trigger.damageEventFilter?.excludedDamageProperties).toEqual([
      'hp_removal',
      'no_reflection',
      'item_source',
    ])
    expect(facts[1].effects[0]).toMatchObject({
      kind: 'other',
      magnitude: {
        valuesByLevel: [6, 12, 18, 24],
        unit: 'damage',
        perStack: true,
        maximumStacks: 10,
      },
    })
    expect(validateMechanicFactDataset({ schemaVersion: 1, facts }).valid).toBe(true)
  })

  it('preserves the legacy Sticky Napalm candidate and requires explicit source-event exclusions', () => {
    const rule = interactionRule('batrider-sticky-napalm-owner-damage-events')
    const legacy = evaluateAbilityInteractions({
      candidates: [
        {
          abilityName: 'batrider_sticky_napalm',
          displayName: 'Sticky Napalm',
          mechanics: getInnateAbilityMechanics('batrider_sticky_napalm'),
        },
        {
          abilityName: 'kunkka_torrent',
          displayName: 'Torrent',
          mechanics: [eligiblePeriodicDamage],
        },
      ],
      rules: [rule],
      draftedAbilityNames: ['batrider_sticky_napalm'],
    })
    const legacyMatch = legacy.find((match) => match.abilityName === 'kunkka_torrent')
    expect(legacyMatch).toMatchObject({
      kind: 'event_reaction',
      event: 'damage_dealt',
      sourceAbilityName: 'kunkka_torrent',
      candidateAbilityName: 'batrider_sticky_napalm',
      excludedDamageProperties: ['hp_removal', 'no_reflection', 'item_source'],
      damageEvents: [
        {
          damageType: 'magical',
          damageMechanism: 'periodic',
          attribution: 'ability_owner',
          targetTeam: 'enemy',
          properties: excludedProperties,
        },
      ],
      conditions: [
        { kind: 'status', statusId: 'sticky_napalm', state: 'present', subject: 'target' },
      ],
    })
    expect(legacyMatch?.evidenceUrls).toEqual(
      expect.arrayContaining([
        'https://liquipedia.net/dota2/Kunkka',
        'https://liquipedia.net/dota2/Batrider',
      ]),
    )

    const result = composeWithSource(rule.id, eligiblePeriodicDamage)
    const matches = matchingEvents(result, 'batrider_sticky_napalm')
    expect(matches).toHaveLength(1)
    expect(matches[0]).toMatchObject({
      kind: 'event_reaction',
      confidence: 'conditional',
      damageMechanism: 'periodic',
      requiredTargetStatusIds: ['sticky_napalm'],
      excludedDamageProperties: ['hp_removal', 'no_reflection', 'item_source'],
    })
    expect(legacyMatch?.conditions).toEqual(matches[0].conditions)
    expect([...legacyMatch!.evidenceUrls].sort()).toEqual([...matches[0].evidenceUrls].sort())
    expect(legacyMatch?.damageEvents).toEqual([
      {
        damageType: matches[0].damageType,
        damageMechanism: matches[0].damageMechanism,
        attribution: 'ability_owner',
        targetTeam: 'enemy',
        properties: excludedProperties,
      },
    ])
    expect(matches[0].conditions).toContainEqual({
      kind: 'status',
      statusId: 'sticky_napalm',
      state: 'present',
      subject: 'target',
    })

    expect(
      projectCanonicalAbilityInteractionResults({
        rule,
        matches: matchingEvents(result, 'batrider_sticky_napalm'),
        draftedAbilityNames: ['batrider_sticky_napalm'],
        displayNameByAbilityName: {
          kunkka_torrent: 'Torrent',
          batrider_sticky_napalm: 'Sticky Napalm',
        },
      }),
    ).toEqual([normalizeLegacyAbilityInteractionResult(legacyMatch!)])
  })

  it.each([
    ['unknown event flags', undefined],
    ['HP removal', { ...excludedProperties, hp_removal: true }],
    ['no-reflection event', { ...excludedProperties, no_reflection: true }],
    ['item source', { ...excludedProperties, item_source: true }],
  ])('rejects legacy and canonical matches for %s', (_label, damageEventProperties) => {
    const source: InnateAbilityMechanic = {
      ...eligiblePeriodicDamage,
      ...(damageEventProperties ? { damageEventProperties } : { damageEventProperties: undefined }),
    }
    const legacy = evaluateAbilityInteractions({
      candidates: [
        {
          abilityName: 'batrider_sticky_napalm',
          displayName: 'Sticky Napalm',
          mechanics: getInnateAbilityMechanics('batrider_sticky_napalm'),
        },
        {
          abilityName: 'kunkka_torrent',
          displayName: 'Torrent',
          mechanics: [source],
        },
      ],
      rules: [interactionRule('batrider-sticky-napalm-owner-damage-events')],
      draftedAbilityNames: ['batrider_sticky_napalm'],
    })
    expect(legacy.some((match) => match.abilityName === 'kunkka_torrent')).toBe(false)

    const canonical = composeWithSource(
      'batrider-sticky-napalm-owner-damage-events',
      source,
    )
    expect(matchingEvents(canonical, 'batrider_sticky_napalm')).toEqual([])
  })

  it('preserves Liquid Frost companion-ability and Shard conditions', () => {
    const rule = interactionRule('jakiro-liquid-frost-owner-damage-events')
    const legacyCandidates = [
      {
        abilityName: 'jakiro_macropyre',
        displayName: 'Macropyre',
        mechanics: getInnateAbilityMechanics('jakiro_macropyre'),
      },
      {
        abilityName: 'kunkka_torrent',
        displayName: 'Torrent',
        mechanics: [eligiblePeriodicDamage],
      },
      {
        abilityName: 'jakiro_liquid_fire',
        displayName: 'Liquid Fire',
        mechanics: getInnateAbilityMechanics('jakiro_liquid_fire'),
      },
    ]
    const legacyWithoutCompanion = evaluateAbilityInteractions({
      candidates: legacyCandidates,
      rules: [rule],
      draftedAbilityNames: ['jakiro_macropyre'],
    })
    expect(legacyWithoutCompanion.some((match) => match.abilityName === 'kunkka_torrent')).toBe(false)

    const legacyWithCompanion = evaluateAbilityInteractions({
      candidates: legacyCandidates,
      rules: [rule],
      draftedAbilityNames: ['jakiro_macropyre', 'jakiro_liquid_fire'],
    })
    const legacyTorrentMatches = legacyWithCompanion.filter(
      (match) => match.abilityName === 'kunkka_torrent',
    )
    expect(legacyTorrentMatches).toHaveLength(1)
    expect(legacyTorrentMatches[0]).toMatchObject({
      abilityName: 'kunkka_torrent',
      ruleId: rule.id,
      requiredAbilities: ['jakiro_liquid_fire'],
      requiredUpgrade: 'shard',
      conditional: true,
      draftReady: false,
      kind: 'event_reaction',
      event: 'damage_dealt',
      sourceAbilityName: 'kunkka_torrent',
      candidateAbilityName: 'jakiro_macropyre',
      excludedDamageProperties: ['hp_removal', 'no_reflection', 'item_source'],
      conditions: [
        { kind: 'ability', abilityName: 'jakiro_liquid_fire', state: 'required' },
        { kind: 'upgrade', upgrade: 'shard', state: 'required' },
        { kind: 'status', statusId: 'liquid_frost', state: 'present', subject: 'target' },
      ],
      damageEvents: [
        {
          damageType: 'magical',
          damageMechanism: 'periodic',
          attribution: 'ability_owner',
          targetTeam: 'enemy',
          properties: excludedProperties,
        },
      ],
    })
    expect(legacyTorrentMatches[0].evidenceUrls).toEqual(
      expect.arrayContaining([
        'https://liquipedia.net/dota2/Kunkka',
        'https://liquipedia.net/dota2/Jakiro',
      ]),
    )

    const facts = adaptAbilityInteractionRule(rule)
    expect(facts).toHaveLength(4)
    expect(facts.every((fact) =>
      fact.conditions?.some(
        (condition) => condition.kind === 'ability' && condition.abilityName === 'jakiro_liquid_fire',
      ),
    )).toBe(true)
    expect(facts.every((fact) =>
      fact.conditions?.some(
        (condition) => condition.kind === 'upgrade' && condition.upgrade === 'shard',
      ),
    )).toBe(true)

    const withoutCompanion = composeWithSource(rule.id, eligiblePeriodicDamage)
    expect(matchingEvents(withoutCompanion, 'jakiro_macropyre')).toEqual([])

    const teammateCompanion = composeWithSource(
      rule.id,
      eligiblePeriodicDamage,
      ['jakiro_liquid_fire'],
      'teammate',
    )
    expect(matchingEvents(teammateCompanion, 'jakiro_macropyre')).toEqual([])

    const withCompanion = composeWithSource(
      rule.id,
      eligiblePeriodicDamage,
      ['jakiro_liquid_fire'],
      'self',
    )
    const matches = matchingEvents(withCompanion, 'jakiro_macropyre')
    expect(matches).toHaveLength(1)
    expect(matches[0].confidence).toBe('conditional')
    expect(matches[0].conditions).toContainEqual({
      kind: 'upgrade',
      upgrade: 'shard',
      state: 'required',
    })
    expect(matches[0].conditions).toContainEqual({
      kind: 'status',
      statusId: 'liquid_frost',
      state: 'present',
      subject: 'target',
    })
    expect(matches[0].conditions).toContainEqual({
      kind: 'ability',
      abilityName: 'jakiro_liquid_fire',
      state: 'required',
    })
    expect(legacyTorrentMatches[0].conditions).toEqual(matches[0].conditions)
    expect([...legacyTorrentMatches[0].evidenceUrls].sort()).toEqual([...matches[0].evidenceUrls].sort())

    expect(
      projectCanonicalAbilityInteractionResults({
        rule,
        matches,
        draftedAbilityNames: ['jakiro_macropyre', 'jakiro_liquid_fire'],
        displayNameByAbilityName: {
          kunkka_torrent: 'Torrent',
          jakiro_macropyre: 'Macropyre',
        },
      }),
    ).toEqual([normalizeLegacyAbilityInteractionResult(legacyTorrentMatches[0])])

    const legacyBothDrafted = evaluateAbilityInteractions({
      candidates: legacyCandidates,
      rules: [rule],
      draftedAbilityNames: ['jakiro_macropyre', 'kunkka_torrent', 'jakiro_liquid_fire'],
    })
    const legacyTorrentPairBothDrafted = legacyBothDrafted.filter(
      (match) =>
        match.sourceAbilityName === 'kunkka_torrent' &&
        match.candidateAbilityName === 'jakiro_macropyre',
    )
    expect(legacyTorrentPairBothDrafted).toHaveLength(2)
    expect(
      projectCanonicalAbilityInteractionResults({
        rule,
        matches,
        draftedAbilityNames: ['jakiro_macropyre', 'kunkka_torrent', 'jakiro_liquid_fire'],
        displayNameByAbilityName: {
          kunkka_torrent: 'Torrent',
          jakiro_macropyre: 'Macropyre',
        },
      }),
    ).toEqual(legacyTorrentPairBothDrafted.map(normalizeLegacyAbilityInteractionResult))
  })

  it('matches source-only draft orientation for Sticky Napalm and Liquid Frost', () => {
    const pairCases = [
      {
        ruleId: 'batrider-sticky-napalm-owner-damage-events',
        listenerAbilityName: 'batrider_sticky_napalm',
        additionalDraftedAbilityNames: [],
      },
      {
        ruleId: 'jakiro-liquid-frost-owner-damage-events',
        listenerAbilityName: 'jakiro_macropyre',
        additionalDraftedAbilityNames: ['jakiro_liquid_fire'],
      },
    ] as const

    for (const pairCase of pairCases) {
      const rule = interactionRule(pairCase.ruleId)
      const candidates = [
        {
          abilityName: pairCase.listenerAbilityName,
          displayName: pairCase.listenerAbilityName,
          mechanics: getInnateAbilityMechanics(pairCase.listenerAbilityName),
        },
        {
          abilityName: 'kunkka_torrent',
          displayName: 'Torrent',
          mechanics: [eligiblePeriodicDamage],
        },
        ...pairCase.additionalDraftedAbilityNames.map((abilityName) => ({
          abilityName,
          displayName: abilityName,
          mechanics: getInnateAbilityMechanics(abilityName),
        })),
      ]
      const draftedAbilityNames = ['kunkka_torrent', ...pairCase.additionalDraftedAbilityNames]
      const legacy = evaluateAbilityInteractions({
        candidates,
        rules: [rule],
        draftedAbilityNames,
      })
      const legacyPairResults = legacy.filter(
        (match) =>
          match.sourceAbilityName === 'kunkka_torrent' &&
          match.candidateAbilityName === pairCase.listenerAbilityName,
      )

      expect(legacyPairResults).toHaveLength(1)

      const canonical = composeWithDraftedSource(
        pairCase.ruleId,
        'kunkka_torrent',
        [eligiblePeriodicDamage],
        pairCase.additionalDraftedAbilityNames,
      )
      const canonicalMatches = matchingEvents(
        canonical,
        pairCase.listenerAbilityName,
      )
      expect(canonicalMatches).toHaveLength(1)
      expect(
        projectCanonicalAbilityInteractionResults({
          rule,
          matches: canonicalMatches,
          draftedAbilityNames,
          displayNameByAbilityName: {
            kunkka_torrent: 'Torrent',
            [pairCase.listenerAbilityName]: pairCase.listenerAbilityName,
          },
        }),
      ).toEqual(legacyPairResults.map(normalizeLegacyAbilityInteractionResult))
    }
  })

  it('compares every reviewed Ability Draft damage fact against both pair listeners', () => {
    const expectedSourceFactCounts = [
      ['axe_counter_helix', 1],
      ['batrider_firefly', 1],
      ['batrider_flamebreak', 2],
      ['jakiro_dual_breath', 1],
      ['jakiro_liquid_fire', 1],
      ['jakiro_macropyre', 1],
      ['kunkka_torrent', 1],
      ['sandking_sand_storm', 1],
      ['zuus_arc_lightning', 1],
      ['zuus_heavenly_jump', 1],
      ['zuus_lightning_bolt', 1],
      ['zuus_thundergods_wrath', 1],
    ] as const
    const damageRecords = Object.entries(INNATE_ABILITY_MECHANICS).flatMap(
      ([abilityName, mechanics]) =>
        mechanics
          .filter(
            (mechanic) =>
              mechanic.kind === 'damage' &&
              mechanic.trigger === 'damage_dealt' &&
              mechanic.damageAttribution === 'ability_owner' &&
              mechanic.targetTeam === 'enemy' &&
              mechanic.damageType !== undefined &&
              mechanic.damageMechanism !== undefined &&
              mechanic.damageEventProperties?.hp_removal === false &&
              mechanic.damageEventProperties?.no_reflection === false &&
              mechanic.damageEventProperties?.item_source === false,
          )
          .map((mechanic) => ({ abilityName, mechanic })),
    )
    const actualSourceFactCounts = expectedSourceFactCounts.map(([abilityName]) => [
      abilityName,
      damageRecords.filter((record) => record.abilityName === abilityName).length,
    ])
    expect(actualSourceFactCounts).toEqual(expectedSourceFactCounts)
    expect(damageRecords).toHaveLength(13)
    for (const [abilityName] of expectedSourceFactCounts) {
      expect(abilityTags.abilities[abilityName]).toBeDefined()
    }

    const pairCases = [
      {
        ruleId: 'batrider-sticky-napalm-owner-damage-events',
        listenerAbilityName: 'batrider_sticky_napalm',
      },
      {
        ruleId: 'jakiro-liquid-frost-owner-damage-events',
        listenerAbilityName: 'jakiro_macropyre',
      },
    ] as const

    for (const pairCase of pairCases) {
      const rule = interactionRule(pairCase.ruleId)
      for (const { abilityName: sourceAbilityName, mechanic } of damageRecords) {
        if (sourceAbilityName === pairCase.listenerAbilityName) continue

        const additionalDraftedAbilityNames = (rule.requiredAbilities ?? []).filter(
          (requiredAbility) => requiredAbility !== sourceAbilityName,
        )
        const draftedAbilityNames = [...new Set([
          sourceAbilityName,
          ...additionalDraftedAbilityNames,
        ])]
        const candidateAbilityNames = [...new Set([
          pairCase.listenerAbilityName,
          sourceAbilityName,
          ...additionalDraftedAbilityNames,
        ])]
        const legacyCandidates = candidateAbilityNames.map((abilityName) => ({
          abilityName,
          displayName: abilityName,
          mechanics:
            abilityName === sourceAbilityName
              ? [mechanic]
              : getInnateAbilityMechanics(abilityName),
        }))
        const legacy = evaluateAbilityInteractions({
          candidates: legacyCandidates,
          rules: [rule],
          draftedAbilityNames,
        })
        const legacyMatches = legacy.filter(
          (match) =>
            match.sourceAbilityName === sourceAbilityName &&
            match.candidateAbilityName === pairCase.listenerAbilityName,
        )
        expect(
          legacyMatches,
          `legacy ${pairCase.ruleId} from ${sourceAbilityName}`,
        ).toHaveLength(1)
        expect(legacyMatches[0].damageEvents).toHaveLength(1)

        const canonical = composeWithDraftedSource(
          pairCase.ruleId,
          sourceAbilityName,
          [mechanic],
          additionalDraftedAbilityNames,
        )
        const canonicalMatches = matchingEvents(
          canonical,
          pairCase.listenerAbilityName,
          sourceAbilityName,
        )
        expect(
          canonicalMatches,
          `canonical ${pairCase.ruleId} from ${sourceAbilityName}`,
        ).toHaveLength(1)
        expect(canonicalMatches[0].excludedDamageProperties).toEqual([
          'hp_removal',
          'no_reflection',
          'item_source',
        ])
        expect(canonicalMatches[0].damageMechanism).toBe(mechanic.damageMechanism)

        const displayNameByAbilityName = Object.fromEntries(
          candidateAbilityNames.map((abilityName) => [abilityName, abilityName]),
        )
        expect(
          projectCanonicalAbilityInteractionResults({
            rule,
            matches: canonicalMatches,
            draftedAbilityNames,
            displayNameByAbilityName,
          }),
        ).toEqual(legacyMatches.map(normalizeLegacyAbilityInteractionResult))
      }
    }
  })

  it('rejects excluded source-event variants for every reviewed pair damage fact', () => {
    const damageRecords = Object.entries(INNATE_ABILITY_MECHANICS).flatMap(
      ([abilityName, mechanics]) =>
        mechanics
          .filter(
            (mechanic) =>
              mechanic.kind === 'damage' &&
              mechanic.trigger === 'damage_dealt' &&
              mechanic.damageAttribution === 'ability_owner' &&
              mechanic.targetTeam === 'enemy' &&
              mechanic.damageEventProperties?.hp_removal === false &&
              mechanic.damageEventProperties?.no_reflection === false &&
              mechanic.damageEventProperties?.item_source === false,
          )
          .map((mechanic) => ({ abilityName, mechanic })),
    )
    const pairCases = [
      {
        ruleId: 'batrider-sticky-napalm-owner-damage-events',
        listenerAbilityName: 'batrider_sticky_napalm',
      },
      {
        ruleId: 'jakiro-liquid-frost-owner-damage-events',
        listenerAbilityName: 'jakiro_macropyre',
      },
    ] as const
    const excludedProperties = ['hp_removal', 'no_reflection', 'item_source'] as const

    for (const pairCase of pairCases) {
      const rule = interactionRule(pairCase.ruleId)
      for (const { abilityName: sourceAbilityName, mechanic } of damageRecords) {
        if (sourceAbilityName === pairCase.listenerAbilityName) continue
        const additionalDraftedAbilityNames = (rule.requiredAbilities ?? []).filter(
          (requiredAbility) => requiredAbility !== sourceAbilityName,
        )
        const draftedAbilityNames = [...new Set([
          sourceAbilityName,
          ...additionalDraftedAbilityNames,
        ])]
        const candidateAbilityNames = [...new Set([
          pairCase.listenerAbilityName,
          sourceAbilityName,
          ...additionalDraftedAbilityNames,
        ])]

        const variants: Array<{ label: string; mechanic: InnateAbilityMechanic }> = [
          {
            label: 'controlled-unit attribution',
            mechanic: { ...mechanic, damageAttribution: 'controlled_unit' },
          },
          { label: 'ally target', mechanic: { ...mechanic, targetTeam: 'ally' } },
          { label: 'unsupported mechanism', mechanic: { ...mechanic, damageMechanism: 'summon' } },
          ...excludedProperties.flatMap((property) => {
            const properties = { ...mechanic.damageEventProperties }
            delete properties[property]
            return [
              {
                label: `unknown ${property}`,
                mechanic: {
                  ...mechanic,
                  damageEventProperties: properties,
                } as InnateAbilityMechanic,
              },
              {
                label: `excluded ${property}`,
                mechanic: {
                  ...mechanic,
                  damageEventProperties: { ...mechanic.damageEventProperties, [property]: true },
                } as InnateAbilityMechanic,
              },
            ]
          }),
        ]

        for (const variant of variants) {
          const legacyCandidates = candidateAbilityNames.map((abilityName) => ({
            abilityName,
            displayName: abilityName,
            mechanics:
              abilityName === sourceAbilityName
                ? [variant.mechanic]
                : getInnateAbilityMechanics(abilityName),
          }))
          const legacy = evaluateAbilityInteractions({
            candidates: legacyCandidates,
            rules: [rule],
            draftedAbilityNames,
          })
          expect(
            legacy.filter(
              (match) =>
                match.sourceAbilityName === sourceAbilityName &&
                match.candidateAbilityName === pairCase.listenerAbilityName,
            ),
            `legacy rejects ${variant.label} for ${pairCase.ruleId} from ${sourceAbilityName}`,
          ).toEqual([])

          const canonical = composeWithDraftedSource(
            pairCase.ruleId,
            sourceAbilityName,
            [variant.mechanic],
            additionalDraftedAbilityNames,
          )
          expect(
            matchingEvents(canonical, pairCase.listenerAbilityName, sourceAbilityName),
            `canonical rejects ${variant.label} for ${pairCase.ruleId} from ${sourceAbilityName}`,
          ).toEqual([])
        }
      }
    }
  })

  it('does not produce pair results when neither source nor listener is drafted', () => {
    const ruleIds = [
      'batrider-sticky-napalm-owner-damage-events',
      'jakiro-liquid-frost-owner-damage-events',
    ] as const

    for (const ruleId of ruleIds) {
      const rule = interactionRule(ruleId)
      const listenerAbilityName = rule.reactorAbilityNames[0]
      const legacy = evaluateAbilityInteractions({
        candidates: [
          {
            abilityName: listenerAbilityName,
            displayName: listenerAbilityName,
            mechanics: getInnateAbilityMechanics(listenerAbilityName),
          },
          {
            abilityName: 'kunkka_torrent',
            displayName: 'Torrent',
            mechanics: [eligiblePeriodicDamage],
          },
        ],
        rules: [rule],
        draftedAbilityNames: [],
      })
      expect(legacy).toEqual([])

      const canonical = composeWithNeitherAbilityDrafted(
        ruleId,
        'kunkka_torrent',
        [eligiblePeriodicDamage],
      )
      const canonicalMatches = matchingEvents(canonical, listenerAbilityName)
      expect(canonicalMatches).toEqual([])
      expect(
        projectCanonicalAbilityInteractionResults({
          rule,
          matches: canonicalMatches,
          draftedAbilityNames: [],
          displayNameByAbilityName: {
            kunkka_torrent: 'Torrent',
            [listenerAbilityName]: listenerAbilityName,
          },
        }),
      ).toEqual([])
    }
  })

  it('aggregates all matching source damage components into one legacy pair result', () => {
    const ruleId = 'batrider-sticky-napalm-owner-damage-events'
    const sourceMechanics = getInnateAbilityMechanics('batrider_flamebreak')
    const legacy = evaluateAbilityInteractions({
      candidates: [
        {
          abilityName: 'batrider_sticky_napalm',
          displayName: 'Sticky Napalm',
          mechanics: getInnateAbilityMechanics('batrider_sticky_napalm'),
        },
        {
          abilityName: 'batrider_flamebreak',
          displayName: 'Flamebreak',
          mechanics: sourceMechanics,
        },
      ],
      rules: [interactionRule(ruleId)],
      draftedAbilityNames: ['batrider_sticky_napalm'],
    })
    const legacyMatch = legacy.find((match) => match.abilityName === 'batrider_flamebreak')
    expect(legacy).toHaveLength(1)
    expect(legacyMatch?.damageEvents.map((event) => event.damageMechanism)).toEqual([
      'direct',
      'periodic',
    ])

    const canonical = composeWithDamageSource(ruleId, 'batrider_flamebreak', sourceMechanics)
    const canonicalMatches = matchingEvents(
      canonical,
      'batrider_sticky_napalm',
      'batrider_flamebreak',
    )
    expect(canonicalMatches).toHaveLength(2)
    expect(
      legacyMatch?.damageEvents.map(({ damageType, damageMechanism, attribution, targetTeam }) => ({
        damageType,
        damageMechanism,
        attribution,
        targetTeam,
      })),
    ).toEqual(
      canonicalMatches.map((match) => ({
        damageType: match.damageType,
        damageMechanism: match.damageMechanism,
        attribution: 'ability_owner',
        targetTeam: 'enemy',
      })),
    )
    expect(legacyMatch?.conditions).toEqual(canonicalMatches[0].conditions)
    const canonicalEvidenceUrls = [
      ...new Set(canonicalMatches.flatMap((match) => match.evidenceUrls)),
    ].sort()
    expect([...legacyMatch!.evidenceUrls].sort()).toEqual(canonicalEvidenceUrls)

    expect(
      projectCanonicalAbilityInteractionResults({
        rule: interactionRule(ruleId),
        matches: canonicalMatches,
        draftedAbilityNames: ['batrider_sticky_napalm'],
        displayNameByAbilityName: {
          batrider_flamebreak: 'Flamebreak',
          batrider_sticky_napalm: 'Sticky Napalm',
        },
      }),
    ).toEqual([normalizeLegacyAbilityInteractionResult(legacyMatch!)])

    const legacyBothDrafted = evaluateAbilityInteractions({
      candidates: [
        {
          abilityName: 'batrider_sticky_napalm',
          displayName: 'Sticky Napalm',
          mechanics: getInnateAbilityMechanics('batrider_sticky_napalm'),
        },
        {
          abilityName: 'batrider_flamebreak',
          displayName: 'Flamebreak',
          mechanics: sourceMechanics,
        },
      ],
      rules: [interactionRule(ruleId)],
      draftedAbilityNames: ['batrider_sticky_napalm', 'batrider_flamebreak'],
    })
    expect(legacyBothDrafted).toHaveLength(2)
    expect(
      projectCanonicalAbilityInteractionResults({
        rule: interactionRule(ruleId),
        matches: canonicalMatches,
        draftedAbilityNames: ['batrider_sticky_napalm', 'batrider_flamebreak'],
        displayNameByAbilityName: {
          batrider_flamebreak: 'Flamebreak',
          batrider_sticky_napalm: 'Sticky Napalm',
        },
      }),
    ).toEqual(legacyBothDrafted.map(normalizeLegacyAbilityInteractionResult))
  })

  it('rejects source damage when attribution, target side, or source mechanism is incompatible', () => {
    const variants: InnateAbilityMechanic[] = [
      { ...eligiblePeriodicDamage, damageAttribution: 'controlled_unit' },
      { ...eligiblePeriodicDamage, targetTeam: 'ally' },
      { ...eligiblePeriodicDamage, damageMechanism: 'summon' },
    ]
    for (const mechanic of variants) {
      expect(
        matchingEvents(
          composeWithSource(
            'batrider-sticky-napalm-owner-damage-events',
            mechanic,
          ),
          'batrider_sticky_napalm',
        ),
      ).toEqual([])
    }
  })

  it('does not treat an ordinary damage fact as another event listener', () => {
    const facts = bindFacts('kunkka_torrent', [eligiblePeriodicDamage])
    const result = composeMechanicPlans({
      draftedFacts: facts,
      candidateFacts: facts.map((binding) => ({
        ...binding,
        fact: { ...binding.fact, id: `${binding.fact.id}:candidate` },
      })),
      patch: '7.42a',
    })
    expect(result.plans.flatMap((plan) => plan.matches).filter((match) => match.kind === 'event_reaction')).toEqual([])
  })
})

import { describe, expect, it } from 'vitest'
import {
  evaluateInnateModelMatrix,
  evaluateInnateModifiers,
  type InnateRule,
} from '@core/domain/innate-engine'
import { INNATE_RULES } from '@core/domain/innate-rules'
import { ABILITY_DRAFT_COMMUNITY_EVIDENCE } from '@core/domain/ability-draft-community-evidence'
import {
  INNATE_HERO_CATALOG,
  PENDING_INNATE_HERO_PROFILES,
} from '@core/domain/innate-hero-catalog'
import { getInnateAbilityMechanics, INNATE_ABILITY_MECHANICS } from '@core/domain/innate-ability-mechanics'
import {
  auditAbilityMechanicResearchCoverage,
  auditInnateInteractionCoverage,
  getAbilityMechanicResearchRecord,
} from '@core/domain/ability-mechanic-research'
import heroMeta from '../../../../resources/data/hero_meta.json'
import abilityTags from '../../../../resources/data/ability_tags.json'

const exactMatchRule: InnateRule = {
  heroName: 'test_hero',
  id: 'test-exact',
  innateName: 'Test Innate',
  effect: 'custom',
  abilityNames: ['test_spell'],
  reason: 'Test-only exact ability match.',
  verifiedPatch: 'test-fixture',
  evidence: 'Test fixture only',
}

describe('INNATE_HERO_CATALOG', () => {
  it('covers every generated hero model exactly once across verified and pending inventories', () => {
    const generatedHeroNames = Object.keys(heroMeta).sort()
    const catalogHeroNames = INNATE_HERO_CATALOG.map((profile) => profile.heroName)
    const pendingHeroNames = PENDING_INNATE_HERO_PROFILES.map((profile) => profile.heroName)
    const inventoriedHeroNames = [...catalogHeroNames, ...pendingHeroNames].sort()

    expect(inventoriedHeroNames).toEqual(generatedHeroNames)
    expect(new Set(inventoriedHeroNames).size).toBe(generatedHeroNames.length)
    expect(INNATE_HERO_CATALOG.every((profile) => profile.verifiedPatch === '7.42a')).toBe(true)
  })

  it('keeps Bex pending until the remaining database and recognition artifacts are ready', () => {
    expect(heroMeta).toHaveProperty('bex')
    expect(INNATE_HERO_CATALOG.some((profile) => profile.heroName === 'bex')).toBe(false)
    expect(PENDING_INNATE_HERO_PROFILES).toEqual([
      expect.objectContaining({
        heroName: 'bex',
        innateName: 'Mouth of Madness',
        draftableAbilityNames: [
          'bex_cosmic_horrors',
          'bex_eldritch_grasp',
          'bex_shriek',
          'bex_howling_mass',
        ],
        blockingArtifacts: [
          'hero_database',
          'ability_classifier',
          'ability_tags',
          'hero_model_templates',
        ],
      }),
    ])
  })

  it('includes the 7.42 innate replacements for Chaos Knight, Lycan and Nyx Assassin', () => {
    expect(INNATE_HERO_CATALOG).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ heroName: 'chaosknight', innateName: 'Ahead, Armageddon' }),
        expect.objectContaining({ heroName: 'lycan', innateName: 'Pack Hunter' }),
        expect.objectContaining({ heroName: 'nyxassassin', innateName: 'Scarab Metabolism' }),
      ]),
    )
  })
})

describe('INNATE_RULES', () => {
  it('uses unique rule ids, known hero models, and explicit evidence/selectors', () => {
    const catalogHeroes = new Set([
      ...INNATE_HERO_CATALOG.map((profile) => profile.heroName),
      ...PENDING_INNATE_HERO_PROFILES.map((profile) => profile.heroName),
    ])
    const ruleKeys = INNATE_RULES.map((rule) => `${rule.heroName}:${rule.id}`)

    expect(new Set(ruleKeys).size).toBe(ruleKeys.length)
    for (const rule of INNATE_RULES) {
      expect(catalogHeroes.has(rule.heroName)).toBe(true)
      expect(rule.id.trim().length).toBeGreaterThan(0)
      expect(rule.innateName.trim().length).toBeGreaterThan(0)
      expect(rule.reason.trim().length).toBeGreaterThan(0)
      expect(rule.verifiedPatch.trim().length).toBeGreaterThan(0)
      expect(rule.evidence.trim().length).toBeGreaterThan(0)
      expect(
        (rule.abilityNames?.length ?? 0) +
          (rule.allTags?.length ?? 0) +
          (rule.anyTags?.length ?? 0) +
          (rule.mechanicSelectors?.length ?? 0),
      ).toBeGreaterThan(0)
    }
  })
})

describe('evaluateInnateModifiers', () => {
  it('returns no matches until the hero model is known', () => {
    expect(
      evaluateInnateModifiers({
        heroName: null,
        candidates: [{ abilityName: 'test_spell', displayName: 'Test Spell' }],
        rules: [exactMatchRule],
      }),
    ).toEqual([])
  })

  it('matches exact ability names for the selected model only', () => {
    const result = evaluateInnateModifiers({
      heroName: 'test_hero',
      candidates: [
        { abilityName: 'test_spell', displayName: 'Test Spell' },
        { abilityName: 'other_spell', displayName: 'Other Spell' },
      ],
      rules: [exactMatchRule],
    })

    expect(result).toHaveLength(1)
    expect(result[0]).toMatchObject({
      heroName: 'test_hero',
      abilityName: 'test_spell',
      ruleId: 'test-exact',
      effect: 'custom',
    })
  })

  it.each(['teammates', 'opponents'] as const)(
    'withholds %s-only model rules until actor relationships are known',
    (interactionScope) => {
      const rule: InnateRule = {
        ...exactMatchRule,
        id: `test-${interactionScope}-only`,
        interactionScope,
      }
      expect(
        evaluateInnateModifiers({
          heroName: 'test_hero',
          candidates: [{ abilityName: 'test_spell', displayName: 'Test Spell' }],
          rules: [rule],
        }),
      ).toEqual([])
    },
  )

  it('applies a model-bound innate to a non-native drafted ability only on its owning model', () => {
    const modelInnateRule: InnateRule = {
      heroName: 'bex',
      id: 'test-model-innate-foreign-spell',
      innateName: 'Test Model Innate',
      effect: 'custom',
      abilityNames: ['foreign_hero_spell'],
      reason: 'A model-bound innate can affect a spell drafted from another hero.',
      verifiedPatch: 'test-fixture',
      evidence: 'Test fixture only; this verifies model ownership, not a live Bex mechanic.',
    }
    const candidates = [
      { abilityName: 'foreign_hero_spell', displayName: 'Foreign Hero Spell' },
    ]

    const onOwningModel = evaluateInnateModifiers({
      heroName: 'bex',
      candidates,
      rules: [modelInnateRule],
    })
    expect(onOwningModel).toHaveLength(1)
    expect(onOwningModel[0]).toMatchObject({
      heroName: 'bex',
      abilityName: 'foreign_hero_spell',
      innateName: 'Test Model Innate',
      scope: 'hero_model',
    })

    const onOriginalSpellOwner = evaluateInnateModifiers({
      heroName: 'spell_owner',
      candidates,
      rules: [modelInnateRule],
    })
    expect(onOriginalSpellOwner).toEqual([])
  })

  it('applies Mouth of Madness to non-native periodic damage only on the Bex model', () => {
    const candidates = [
      {
        abilityName: 'kunkka_torrent',
        displayName: 'Torrent',
        mechanics: getInnateAbilityMechanics('kunkka_torrent'),
      },
      {
        abilityName: 'sandking_sand_storm',
        displayName: 'Sand Storm',
        mechanics: getInnateAbilityMechanics('sandking_sand_storm'),
      },
      {
        abilityName: 'axe_berserkers_call',
        displayName: "Berserker's Call",
        mechanics: getInnateAbilityMechanics('axe_berserkers_call'),
      },
    ]
    const active = evaluateInnateModifiers({
      heroName: 'bex',
      candidates,
      rules: INNATE_RULES,
    })

    expect(active.map((match) => match.abilityName)).toEqual([
      'kunkka_torrent',
      'sandking_sand_storm',
    ])
    expect(active[0]).toMatchObject({
      heroName: 'bex',
      innateName: 'Mouth of Madness',
      scope: 'hero_model',
      damageTickIntervalSeconds: 0.2,
    })
    expect(active[1].damageTickCountByLevel).toEqual([80, 100, 120, 140])

    const wrongModel = evaluateInnateModifiers({
      heroName: 'kunkka',
      candidates,
      rules: INNATE_RULES,
    })
    expect(wrongModel).toEqual([])
  })

  it('matches Inner Beast only to typed player-controlled units and illusions', () => {
    const result = evaluateInnateModifiers({
      heroName: 'beastmaster',
      candidates: [
        {
          abilityName: 'broodmother_spawn_spiderlings',
          displayName: 'Spawn Spiderlings',
          tags: new Set(['summon']),
          mechanics: getInnateAbilityMechanics('broodmother_spawn_spiderlings'),
        },
        {
          abilityName: 'chen_holy_persuasion',
          displayName: 'Holy Persuasion',
          tags: new Set(['summon']),
          mechanics: getInnateAbilityMechanics('chen_holy_persuasion'),
        },
        {
          abilityName: 'naga_siren_mirror_image',
          displayName: 'Mirror Image',
          mechanics: getInnateAbilityMechanics('naga_siren_mirror_image'),
        },
        {
          abilityName: 'beastmaster_summon_raptor',
          displayName: 'Summon Raptors',
          tags: new Set(['summon']),
          mechanics: getInnateAbilityMechanics('beastmaster_summon_raptor'),
        },
        {
          abilityName: 'shadow_shaman_mass_serpent_ward',
          displayName: 'Mass Serpent Ward',
          tags: new Set(['summon']),
        },
        {
          abilityName: 'axe_berserkers_call',
          displayName: "Berserker's Call",
          tags: new Set(['hard_cc']),
        },
      ],
      rules: INNATE_RULES,
    })

    expect(result.map((match) => match.abilityName)).toEqual([
      'broodmother_spawn_spiderlings',
      'chen_holy_persuasion',
      'naga_siren_mirror_image',
    ])
    expect(result.every((match) => match.innateName === 'Inner Beast')).toBe(true)
  })

  it('does not claim a Lina match while damage-type tags are unavailable', () => {
    expect(INNATE_RULES.some((rule) => rule.heroName === 'lina')).toBe(false)
  })

  it('does not match rules that have no usable selector', () => {
    const invalidRule: InnateRule = {
      heroName: 'test_hero',
      id: 'empty',
      innateName: 'Unknown',
      effect: 'custom',
      reason: 'No selector',
      verifiedPatch: 'test-fixture',
      evidence: 'Test fixture only',
    }

    expect(
      evaluateInnateModifiers({
        heroName: 'test_hero',
        candidates: [{ abilityName: 'test_spell', displayName: 'Test Spell' }],
        rules: [invalidRule],
      }),
    ).toEqual([])
  })

  it('applies exclusions and de-duplicates the same ability/rule pair', () => {
    const summonRule: InnateRule = {
      heroName: 'test_hero',
      id: 'test-summon',
      innateName: 'Test Summon Innate',
      effect: 'summon_attack_speed',
      allTags: ['summon'],
      reason: 'Test-only summon match.',
      verifiedPatch: 'test-fixture',
      evidence: 'Test fixture only',
    }
    const excludedRule: InnateRule = {
      ...summonRule,
      id: 'test-summon-except-hawk',
      excludedAbilityNames: ['test_hawk'],
    }
    const result = evaluateInnateModifiers({
      heroName: 'test_hero',
      candidates: [
        // Same ability can be present in both the remaining pool and drafted picks.
        { abilityName: 'test_hawk', displayName: 'Hawk', tags: new Set(['summon']) },
        { abilityName: 'test_boar', displayName: 'Boar', tags: new Set(['summon']) },
        { abilityName: 'test_hawk', displayName: 'Hawk', tags: new Set(['summon']) },
      ],
      rules: [summonRule, summonRule, excludedRule],
    })

    expect(result.map((match) => [match.abilityName, match.ruleId])).toEqual([
      ['test_hawk', 'test-summon'],
      ['test_boar', 'test-summon'],
      ['test_boar', 'test-summon-except-hawk'],
    ])
  })
})

describe('illusion mechanic metadata and innate selectors', () => {
  const candidate = (abilityName: string) => ({
    abilityName,
    displayName: abilityName,
    mechanics: getInnateAbilityMechanics(abilityName),
  })

  it('keeps every illusion source aligned with the shipped Ability Draft ability dataset', () => {
    const draftableAbilities = new Set(Object.keys(abilityTags.abilities))
    for (const [abilityName, mechanics] of Object.entries(INNATE_ABILITY_MECHANICS)) {
      if (!draftableAbilities.has(abilityName)) {
        expect(
          mechanics.every((mechanic) => mechanic.availableInAbilityDraft === false),
          `${abilityName} is outside the shipped Ability Draft pool and must be explicitly excluded`,
        ).toBe(true)
      }
      for (const mechanic of mechanics) {
        expect(mechanic.evidence.trim().length).toBeGreaterThan(0)
        expect(mechanic.verifiedPatch).toBe('7.42a')
        if (mechanic.variantAbilityName && !draftableAbilities.has(mechanic.variantAbilityName)) {
          expect(mechanic.variantDisplayName).toBeTruthy()
        }
      }
    }
  })

  it('indexes the core illusion creators from caster copies through Aghanim variants', () => {
    expect(Object.keys(INNATE_ABILITY_MECHANICS)).toEqual(
      expect.arrayContaining([
        'naga_siren_mirror_image',
        'phantom_lancer_spirit_lance',
        'phantom_lancer_doppelwalk',
        'phantom_lancer_juxtapose',
        'shadow_demon_disruption',
        'antimage_counterspell',
        'hoodwink_sharpshooter',
        'ringmaster_funhouse_mirror',
        'terrorblade_conjure_image',
        'terrorblade_reflection',
        'grimstroke_soul_chain',
        'dark_seer_wall_of_replica',
        'bane_fiends_grip',
        'vengefulspirit_command_aura',
      ]),
    )

    const spectreHaunt = getInnateAbilityMechanics('spectre_shadow_step').find(
      (mechanic) => mechanic.variantDisplayName === 'Haunt',
    )
    expect(spectreHaunt).toMatchObject({
      kind: 'illusion',
      copySource: 'enemy_heroes',
      upgrade: 'scepter',
      variantAbilityName: 'spectre_haunt',
    })

    expect(getInnateAbilityMechanics('antimage_counterspell')[0]).toMatchObject({
      upgrade: 'shard',
      variantDisplayName: 'Counterspell Ally',
    })
    expect(getInnateAbilityMechanics('hoodwink_sharpshooter')[0]).toMatchObject({
      upgrade: 'scepter',
      variantDisplayName: 'Decoy',
    })
    expect(getInnateAbilityMechanics('ringmaster_funhouse_mirror')[0]).toMatchObject({
      availableInAbilityDraft: false,
    })

    const darkPortrait = getInnateAbilityMechanics('grimstroke_soul_chain')[0]
    expect(darkPortrait).toMatchObject({
      kind: 'illusion',
      copySource: 'target',
      targetTeam: 'enemy',
      strong: true,
      upgrade: 'scepter',
      variantAbilityName: 'grimstroke_dark_portrait',
      requiredHeroModel: 'grimstroke',
      variantDisplayName: 'Dark Portrait',
    })
  })

  it('matches caster-owned illusion sources for Illusory Armaments in a single actor context', () => {
    const result = evaluateInnateModifiers({
      heroName: 'phantomlancer',
      candidates: [
        candidate('naga_siren_mirror_image'),
        candidate('phantom_lancer_spirit_lance'),
        candidate('phantom_lancer_doppelwalk'),
        candidate('phantom_lancer_juxtapose'),
        candidate('chaos_knight_phantasm'),
        candidate('terrorblade_reflection'),
        candidate('grimstroke_soul_chain'),
      ],
      rules: INNATE_RULES,
    })

    expect(result.map((match) => match.abilityName)).toEqual([
      'naga_siren_mirror_image',
      'phantom_lancer_spirit_lance',
      'phantom_lancer_doppelwalk',
      'phantom_lancer_juxtapose',
      'chaos_knight_phantasm',
    ])
    expect(result.find((match) => match.upgrade === 'scepter')).toBeUndefined()
    expect(result.every((match) => match.effect === 'illusion_damage')).toBe(true)
  })

  it('marks target-copy spells as conditional for a Phantom Lancer model', () => {
    const result = evaluateInnateModifiers({
      heroName: 'phantomlancer',
      candidates: [candidate('shadow_demon_disruption'), candidate('spectre_shadow_step')],
      rules: INNATE_RULES,
    })

    expect(result).toHaveLength(2)
    expect(result.every((match) => match.conditional === true)).toBe(true)
    expect(
      result.every((match) => match.reason === 'tooltip.innateReasons.phantomLancerTargetIllusions'),
    ).toBe(true)
  })

  it('matches Terrorblade Dark Unity to self copies and enemy-hero copies', () => {
    const result = evaluateInnateModifiers({
      heroName: 'terrorblade',
      candidates: [
        candidate('naga_siren_mirror_image'),
        candidate('shadow_demon_disruption'),
        candidate('terrorblade_conjure_image'),
        candidate('terrorblade_reflection'),
        candidate('grimstroke_soul_chain'),
        candidate('morphling_morph'),
      ],
      rules: INNATE_RULES,
    })

    expect(result.map((match) => match.abilityName)).toEqual([
      'naga_siren_mirror_image',
      'shadow_demon_disruption',
      'terrorblade_conjure_image',
      'terrorblade_reflection',
    ])
    expect(result.every((match) => match.reason === 'tooltip.innateReasons.terrorbladeIllusions')).toBe(true)
  })

  it('carries Scepter and Shard requirements and checks companion abilities', () => {
    const withPhantasm = evaluateInnateModifiers({
      heroName: 'terrorblade',
      candidates: [candidate('chaos_knight_chaos_bolt'), candidate('chaos_knight_phantasm')],
      draftedAbilityNames: ['chaos_knight_phantasm'],
      rules: INNATE_RULES,
    })
    expect(withPhantasm.find((match) => match.abilityName === 'chaos_knight_chaos_bolt')).toMatchObject({
      upgrade: 'shard',
      requiredAbilities: ['chaos_knight_phantasm'],
    })

    const withoutPhantasm = evaluateInnateModifiers({
      heroName: 'terrorblade',
      candidates: [candidate('chaos_knight_chaos_bolt')],
      rules: INNATE_RULES,
    })
    expect(withoutPhantasm).toEqual([])

    const bane = evaluateInnateModifiers({
      heroName: 'terrorblade',
      candidates: [candidate('bane_fiends_grip')],
      rules: INNATE_RULES,
    })
    expect(bane[0]).toMatchObject({ upgrade: 'scepter' })

    const antiMage = evaluateInnateModifiers({
      heroName: 'terrorblade',
      candidates: [candidate('antimage_counterspell')],
      rules: INNATE_RULES,
    })
    expect(antiMage[0]).toMatchObject({
      upgrade: 'shard',
      variantDisplayName: 'Counterspell Ally',
    })
  })

  it('returns base and Aghanim-granted illusion variants for the same drafted ability', () => {
    const spectre = evaluateInnateModifiers({
      heroName: 'terrorblade',
      candidates: [candidate('spectre_shadow_step')],
      rules: INNATE_RULES,
    })

    expect(spectre).toHaveLength(2)
    expect(spectre.map((match) => match.upgrade ?? 'base')).toEqual(['base', 'scepter'])
    expect(spectre.find((match) => match.upgrade === 'scepter')).toMatchObject({
      variantAbilityName: 'spectre_haunt',
      variantDisplayName: 'Haunt',
    })

    const hoodwink = evaluateInnateModifiers({
      heroName: 'terrorblade',
      candidates: [candidate('hoodwink_sharpshooter')],
      rules: INNATE_RULES,
    })
    expect(hoodwink[0]).toMatchObject({
      upgrade: 'scepter',
      variantAbilityName: 'hoodwink_decoy',
      variantDisplayName: 'Decoy',
    })
  })

  it('does not advertise a normal-mode illusion upgrade as Ability Draft synergy', () => {
    const result = evaluateInnateModifiers({
      heroName: 'terrorblade',
      candidates: [candidate('morphling_morph'), candidate('ringmaster_funhouse_mirror')],
      rules: INNATE_RULES,
    })
    expect(result).toEqual([])
  })

  it('gates Grimstroke Dark Portrait and Dark Seer Normal Punch by their hero models', () => {
    const testRule: InnateRule = {
      heroName: 'grimstroke',
      id: 'test-illusion',
      innateName: 'Test Illusion Innate',
      effect: 'illusion_damage',
      mechanicSelectors: [{ kind: 'illusion' }],
      reason: 'test',
      verifiedPatch: 'test',
      evidence: 'test',
    }
    const grimstroke = evaluateInnateModifiers({
      heroName: 'grimstroke',
      candidates: [candidate('grimstroke_soul_chain')],
      rules: [testRule],
    })
    expect(grimstroke[0]).toMatchObject({
      upgrade: 'scepter',
      variantDisplayName: 'Dark Portrait',
      strong: true,
    })

    const wrongModel = evaluateInnateModifiers({
      heroName: 'phantomlancer',
      candidates: [candidate('grimstroke_soul_chain')],
      rules: INNATE_RULES,
    })
    expect(wrongModel).toEqual([])

    const darkSeerRule: InnateRule = {
      ...testRule,
      heroName: 'darkseer',
      id: 'test-dark-seer-illusion',
    }
    const darkSeer = evaluateInnateModifiers({
      heroName: 'darkseer',
      candidates: [candidate('dark_seer_wall_of_replica')],
      rules: [darkSeerRule],
    })
    expect(darkSeer.find((match) => match.upgrade === 'shard')).toMatchObject({
      variantAbilityName: 'dark_seer_normal_punch',
      variantDisplayName: 'Normal Punch',
    })
  })
})



describe('typed ability mechanic selectors', () => {
  const candidate = (abilityName: string) => ({
    abilityName,
    displayName: abilityName,
    mechanics: getInnateAbilityMechanics(abilityName),
  })

  it('activates Stone Remnant from Magnetize for any model and links Earth Spirit remnant abilities', () => {
    const candidates = [
      candidate('earth_spirit_magnetize'),
      candidate('earth_spirit_boulder_smash'),
      candidate('earth_spirit_geomagnetic_grip'),
      candidate('earth_spirit_rolling_boulder'),
      candidate('monkey_king_wukongs_command'),
      candidate('tinker_rearm'),
    ]
    const active = evaluateInnateModifiers({
      heroName: null,
      candidates,
      draftedAbilityNames: ['earth_spirit_magnetize'],
      rules: INNATE_RULES,
    })

    expect(active.map((match) => match.abilityName)).toEqual([
      'earth_spirit_magnetize',
      'earth_spirit_boulder_smash',
      'earth_spirit_geomagnetic_grip',
      'earth_spirit_rolling_boulder',
    ])
    expect(active.every((match) => match.scope === 'ability_granted')).toBe(true)

    const inactive = evaluateInnateModifiers({
      heroName: null,
      candidates,
      draftedAbilityNames: ['earth_spirit_boulder_smash'],
      rules: INNATE_RULES,
    })
    expect(inactive).toEqual([])
  })

  it('activates Mischief from Wukong\'s Command regardless of hero model', () => {
    const active = evaluateInnateModifiers({
      heroName: 'phantomlancer',
      candidates: [
        candidate('monkey_king_wukongs_command'),
        candidate('earth_spirit_magnetize'),
        candidate('tinker_rearm'),
      ],
      draftedAbilityNames: ['monkey_king_wukongs_command'],
      rules: INNATE_RULES,
    })

    expect(active).toHaveLength(1)
    expect(active[0]).toMatchObject({
      heroName: 'monkey_king',
      abilityName: 'monkey_king_wukongs_command',
      innateName: 'Mischief',
      scope: 'ability_granted',
    })

    const inactive = evaluateInnateModifiers({
      heroName: 'monkey_king',
      candidates: [candidate('monkey_king_wukongs_command')],
      rules: INNATE_RULES,
    })
    expect(inactive).toEqual([])
  })

  it('activates Bane Nightmare and Tinker Keen Conveyance from their draft abilities on any model', () => {
    const bane = evaluateInnateModifiers({
      heroName: 'terrorblade',
      candidates: [candidate('bane_nightmare')],
      draftedAbilityNames: ['bane_nightmare'],
      rules: INNATE_RULES,
    })
    expect(bane).toHaveLength(1)
    expect(bane[0]).toMatchObject({
      heroName: 'bane',
      abilityName: 'bane_nightmare',
      innateName: 'Nightmare',
      scope: 'ability_granted',
    })

    const tinker = evaluateInnateModifiers({
      heroName: null,
      candidates: [
        candidate('tinker_rearm'),
        candidate('earth_spirit_magnetize'),
        candidate('monkey_king_wukongs_command'),
      ],
      draftedAbilityNames: ['tinker_rearm'],
      rules: INNATE_RULES,
    })
    expect(tinker).toHaveLength(1)
    expect(tinker.map((match) => match.abilityName)).toEqual(['tinker_rearm'])
    expect(tinker[0]).toMatchObject({
      heroName: 'tinker',
      abilityName: 'tinker_rearm',
      innateName: 'Keen Conveyance',
      variantDisplayName: 'Keen Conveyance',
      scope: 'ability_granted',
    })

    const withoutRearm = evaluateInnateModifiers({
      heroName: 'terrorblade',
      candidates: [candidate('tinker_rearm')],
      rules: INNATE_RULES,
    })
    expect(withoutRearm).toEqual([])
  })

  it('requires Mystic Flare, enemy magical damage, and an on-cast effect for Shield of the Scion', () => {
    const candidates = [
      {
        abilityName: 'test_magic_on_cast',
        displayName: 'Magic On-Cast',
        mechanics: [
          {
            kind: 'damage' as const,
            trigger: 'damage_dealt' as const,
            damageType: 'magical' as const,
            damageMechanism: 'periodic' as const,
            targetTeam: 'enemy' as const,
            triggersOnCastEffect: true,
            verifiedPatch: 'test-fixture',
            evidence: 'Test fixture only',
          },
        ],
      },
      {
        abilityName: 'test_magic_without_on_cast',
        displayName: 'Magic Without On-Cast',
        mechanics: [
          {
            kind: 'damage' as const,
            trigger: 'damage_dealt' as const,
            damageType: 'magical' as const,
            damageMechanism: 'direct' as const,
            targetTeam: 'enemy' as const,
            triggersOnCastEffect: false,
            verifiedPatch: 'test-fixture',
            evidence: 'Test fixture only',
          },
        ],
      },
      {
        abilityName: 'test_magic_ally_target',
        displayName: 'Magic Ally Target',
        mechanics: [
          {
            kind: 'damage' as const,
            trigger: 'damage_dealt' as const,
            damageType: 'magical' as const,
            damageMechanism: 'direct' as const,
            targetTeam: 'ally' as const,
            triggersOnCastEffect: true,
            verifiedPatch: 'test-fixture',
            evidence: 'Test fixture only',
          },
        ],
      },
      {
        abilityName: 'test_physical_on_cast',
        displayName: 'Physical On-Cast',
        mechanics: [
          {
            kind: 'damage' as const,
            trigger: 'damage_dealt' as const,
            damageType: 'physical' as const,
            damageMechanism: 'direct' as const,
            targetTeam: 'enemy' as const,
            triggersOnCastEffect: true,
            verifiedPatch: 'test-fixture',
            evidence: 'Test fixture only',
          },
        ],
      },
    ]
    candidates.push(
      candidate('zuus_arc_lightning'),
      candidate('zuus_lightning_bolt'),
      candidate('zuus_heavenly_jump'),
      candidate('zuus_thundergods_wrath'),
    )
    const active = evaluateInnateModifiers({
      heroName: 'terrorblade',
      candidates,
      draftedAbilityNames: ['skywrath_mage_mystic_flare'],
      rules: INNATE_RULES,
    })

    expect(active.map((match) => match.abilityName)).toEqual([
      'test_magic_on_cast',
      'zuus_arc_lightning',
      'zuus_lightning_bolt',
      'zuus_heavenly_jump',
      'zuus_thundergods_wrath',
    ])
    expect(active[0]).toMatchObject({
      heroName: 'skywrathmage',
      innateName: 'Shield of the Scion',
      effect: 'survivability',
      scope: 'ability_granted',
    })

    const withoutMysticFlare = evaluateInnateModifiers({
      heroName: 'terrorblade',
      candidates,
      rules: INNATE_RULES,
    })
    expect(withoutMysticFlare).toEqual([])
  })

  it('can match a concrete unit class and trigger without relying on broad role tags', () => {
    const rule: InnateRule = {
      heroName: 'test_hero',
      id: 'test-controlled-summon',
      innateName: 'Test Summon Innate',
      effect: 'summon_attack_speed',
      mechanicSelectors: [
        {
          kind: 'summon',
          unitTypes: ['controlled_summon'],
          triggers: ['cast'],
        },
      ],
      reason: 'A controlled summon is created.',
      verifiedPatch: 'test-fixture',
      evidence: 'Test fixture only',
    }
    const result = evaluateInnateModifiers({
      heroName: 'test_hero',
      candidates: [
        {
          abilityName: 'test_summon',
          displayName: 'Test Summon',
          mechanics: [
            {
              kind: 'summon',
              unitType: 'controlled_summon',
              trigger: 'cast',
              verifiedPatch: 'test-fixture',
              evidence: 'Test fixture only',
            },
          ],
        },
        {
          abilityName: 'test_projectile',
          displayName: 'Test Projectile',
          mechanics: [
            {
              kind: 'projectile',
              unitType: 'projectile',
              trigger: 'cast',
              verifiedPatch: 'test-fixture',
              evidence: 'Test fixture only',
            },
          ],
        },
      ],
      rules: [rule],
    })

    expect(result.map((match) => match.abilityName)).toEqual(['test_summon'])
  })
  it('matches Troll Warlord Battle Stance only with its two Whirling Axes abilities', () => {
    const candidates = [
      candidate('troll_warlord_whirling_axes_melee'),
      candidate('troll_warlord_whirling_axes_ranged'),
      candidate('lycan_summon_wolves'),
      {
        abilityName: 'test_unrelated_transformation',
        displayName: 'Unrelated Transformation',
        mechanics: [{
          kind: 'transformation' as const,
          trigger: 'cast' as const,
          verifiedPatch: 'test-fixture',
          evidence: 'Test fixture only',
        }],
      },
    ]
    const active = evaluateInnateModifiers({
      heroName: 'trollwarlord',
      candidates,
      rules: INNATE_RULES,
    })

    expect(active.map((match) => match.abilityName)).toEqual([
      'troll_warlord_whirling_axes_melee',
      'troll_warlord_whirling_axes_ranged',
    ])
    expect(active.every((match) => match.innateName === 'Battle Stance')).toBe(true)

    const wrongModel = evaluateInnateModifiers({
      heroName: 'visage',
      candidates,
      rules: INNATE_RULES,
    })
    expect(wrongModel).toEqual([])
  })

  it('grants Visage Silent as the Grave from Summon Familiars on any model', () => {
    const candidates = [
      candidate('visage_summon_familiars'),
      candidate('lycan_summon_wolves'),
      candidate('beastmaster_summon_razorback'),
    ]
    const active = evaluateInnateModifiers({
      heroName: 'trollwarlord',
      candidates,
      draftedAbilityNames: ['visage_summon_familiars'],
      rules: INNATE_RULES,
    })

    expect(active.map((match) => match.abilityName)).toEqual(['visage_summon_familiars'])
    expect(active[0]).toMatchObject({
      heroName: 'visage',
      innateName: 'Silent as the Grave',
      effect: 'mobility',
      scope: 'ability_granted',
    })

    const withoutSummonFamiliars = evaluateInnateModifiers({
      heroName: 'visage',
      candidates,
      rules: INNATE_RULES,
    })
    expect(withoutSummonFamiliars).toEqual([])
  })

  it('matches Sand King Caustic Finale to Burrowstrike on the Sand King model only', () => {
    const candidates = [
      candidate('sandking_burrowstrike'),
      candidate('sandking_epicenter'),
      candidate('bane_nightmare'),
    ]
    const active = evaluateInnateModifiers({
      heroName: 'sandking',
      candidates,
      rules: INNATE_RULES,
    })

    expect(active.map((match) => match.abilityName)).toEqual(['sandking_burrowstrike'])
    expect(active[0]).toMatchObject({
      heroName: 'sandking',
      innateName: 'Caustic Finale',
      effect: 'spell_damage',
    })

    const wrongModel = evaluateInnateModifiers({
      heroName: 'trollwarlord',
      candidates,
      rules: INNATE_RULES,
    })
    expect(wrongModel).toEqual([])
  })

  it('matches Venomancer Poison Sting to Plague Ward attacks on the Venomancer model only', () => {
    const candidates = [candidate('venomancer_plague_ward'), candidate('venomancer_snakebite')]
    const active = evaluateInnateModifiers({
      heroName: 'venomancer',
      candidates,
      rules: INNATE_RULES,
    })

    expect(active.map((match) => match.abilityName)).toEqual(['venomancer_plague_ward'])
    expect(active[0]).toMatchObject({
      heroName: 'venomancer',
      innateName: 'Poison Sting',
      effect: 'spell_damage',
    })

    const wrongModel = evaluateInnateModifiers({
      heroName: 'trollwarlord',
      candidates,
      rules: INNATE_RULES,
    })
    expect(wrongModel).toEqual([])
  })

  it('matches Wraith King Vampiric Spirit to Reincarnation skeletons on the Wraith King model only', () => {
    const candidates = [
      candidate('skeleton_king_reincarnation'),
      candidate('skeleton_king_bone_guard'),
      candidate('broodmother_spawn_spiderlings'),
      candidate('undying_tombstone'),
    ]
    const active = evaluateInnateModifiers({
      heroName: 'skeletonking',
      candidates,
      rules: INNATE_RULES,
    })

    expect(active.map((match) => match.abilityName)).toEqual(['skeleton_king_reincarnation'])
    expect(active[0]).toMatchObject({
      heroName: 'skeletonking',
      innateName: 'Vampiric Spirit',
      effect: 'utility',
    })

    const wrongModel = evaluateInnateModifiers({
      heroName: 'visage',
      candidates,
      rules: INNATE_RULES,
    })
    expect(wrongModel).toEqual([])
  })
  it('models Faceless Void Chronosphere protection separately from Distortion Field', () => {
    const candidates = [candidate('faceless_void_chronosphere')]
    const active = evaluateInnateModifiers({
      heroName: 'facelessvoid',
      candidates,
      rules: INNATE_RULES,
    })

    expect(active).toHaveLength(1)
    expect(active[0]).toMatchObject({
      heroName: 'facelessvoid',
      abilityName: 'faceless_void_chronosphere',
      innateName: 'Chronosphere model protection',
      scope: 'hero_model_adaptation',
    })

    const wrongModel = evaluateInnateModifiers({
      heroName: 'antimage',
      candidates,
      rules: INNATE_RULES,
    })
    expect(wrongModel).toEqual([])

    const coverage = auditInnateInteractionCoverage(INNATE_HERO_CATALOG, INNATE_RULES)
    expect(coverage.records).toContainEqual({
      heroName: 'facelessvoid',
      innateName: 'Distortion Field',
      interactionStatus: 'catalogue_only',
      ruleIds: [],
    })
  })

  it('matches Zeus Static Field only with its Ability Draft lightning spells on the Zeus model', () => {
    const candidates = [
      candidate('zuus_arc_lightning'),
      candidate('zuus_lightning_bolt'),
      candidate('zuus_thundergods_wrath'),
      candidate('zuus_heavenly_jump'),
      candidate('fireball'),
    ]
    const active = evaluateInnateModifiers({
      heroName: 'zeus',
      candidates,
      rules: INNATE_RULES,
    })

    expect(active.map((match) => match.abilityName)).toEqual([
      'zuus_arc_lightning',
      'zuus_lightning_bolt',
      'zuus_thundergods_wrath',
      'zuus_heavenly_jump',
    ])
    expect(active.every((match) => match.innateName === 'Static Field')).toBe(true)

    const wrongModel = evaluateInnateModifiers({
      heroName: 'lonedruid',
      candidates,
      rules: INNATE_RULES,
    })
    expect(wrongModel).toEqual([])
  })

  it('matches Lone Druid Spirit Bear effects only on the Lone Druid model', () => {
    const candidates = [
      candidate('lone_druid_spirit_link'),
      candidate('lone_druid_savage_roar'),
      candidate('lone_druid_true_form'),
    ]
    const active = evaluateInnateModifiers({
      heroName: 'lonedruid',
      candidates,
      rules: INNATE_RULES,
    })

    expect(active.map((match) => match.abilityName)).toEqual([
      'lone_druid_spirit_link',
      'lone_druid_savage_roar',
    ])
    expect(active.every((match) => match.innateName === 'Summon Spirit Bear')).toBe(true)

    const wrongModel = evaluateInnateModifiers({
      heroName: 'zeus',
      candidates,
      rules: INNATE_RULES,
    })
    expect(wrongModel).toEqual([])
  })


})

describe('mechanic research coverage audit', () => {
  it('reports the illusion index as partial documentation, never as complete ability dossiers', () => {
    const abilityNames = Object.keys(abilityTags.abilities)
    const report = auditAbilityMechanicResearchCoverage(abilityNames)

    expect(report.totalAbilities).toBe(abilityNames.length)
    expect(report.partiallyDocumentedAbilities).toBe(96)
    expect(report.undocumentedAbilities).toBe(417)
    expect(report.completeDossiers).toBe(0)

    expect(getAbilityMechanicResearchRecord('doom_bringer_devour')).toMatchObject({
      status: 'partial',
      documentedDomains: ['ability_interaction_exception'],
    })
    expect(getAbilityMechanicResearchRecord('bristleback_quill_spray')).toMatchObject({
      status: 'partial',
      documentedDomains: [
        'ability_dependency',
        'damage_type_and_delivery',
        'status_interactions',
        'upgrade_variant',
      ],
    })
    expect(getAbilityMechanicResearchRecord('kunkka_torrent')).toMatchObject({
      status: 'partial',
      documentedDomains: ['damage_type_and_delivery'],
    })
    expect(getAbilityMechanicResearchRecord('sandking_sand_storm')).toMatchObject({
      status: 'partial',
      documentedDomains: ['damage_type_and_delivery'],
    })
    expect(getAbilityMechanicResearchRecord('zuus_heavenly_jump')).toMatchObject({
      status: 'partial',
      documentedDomains: ['damage_type_and_delivery'],
    })
    expect(getAbilityMechanicResearchRecord('legion_commander_press_the_attack')).toMatchObject({
      status: 'partial',
      documentedDomains: expect.arrayContaining(['dispel_and_immunity', 'status_effect_and_targeting']),
    })
    expect(getAbilityMechanicResearchRecord('troll_warlord_whirling_axes_melee')).toMatchObject({
      status: 'partial',
      documentedDomains: expect.arrayContaining(['status_effect_and_targeting', 'status_effects']),
    })
    expect(getAbilityMechanicResearchRecord('bane_nightmare')).toMatchObject({
      status: 'partial',
      documentedDomains: expect.arrayContaining(['status_effect_and_targeting', 'status_effects']),
    })
    expect(getAbilityMechanicResearchRecord('naga_siren_mirror_image')).toMatchObject({
      status: 'partial',
      documentedDomains: expect.arrayContaining(['unit_creation', 'illusion_creation']),
    })
    expect(getAbilityMechanicResearchRecord('grimstroke_soul_chain')).toMatchObject({
      status: 'partial',
      documentedDomains: expect.arrayContaining(['upgrade_variant', 'hero_model_gate']),
    })
    expect(getAbilityMechanicResearchRecord('earth_spirit_magnetize')).toMatchObject({
      status: 'partial',
      documentedDomains: expect.arrayContaining(['ability_grant']),
    })
    expect(getAbilityMechanicResearchRecord('earth_spirit_boulder_smash')).toMatchObject({
      status: 'partial',
      documentedDomains: expect.arrayContaining(['resource_interaction']),
    })
  })

  it('records Ability Draft companion-ability dependencies as a separate mechanic domain', () => {
    const shippedAbilityNames = new Set(Object.keys(abilityTags.abilities))
    expect(getInnateAbilityMechanics('tinker_rearm')).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          kind: 'resource_interaction',
          resourceName: 'charge',
          trigger: 'channel_complete',
        }),
      ]),
    )
    expect(getInnateAbilityMechanics('doom_bringer_devour')).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          kind: 'cooldown_interaction',
          cooldownResetExclusions: ['tinker_rearm'],
        }),
      ]),
    )
    expect(getAbilityMechanicResearchRecord('doom_bringer_devour').documentedDomains).toContain(
      'ability_interaction_exception',
    )
    expect(getInnateAbilityMechanics('bristleback_quill_spray')).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          kind: 'ability_dependency',
          upgrade: 'shard',
          variantAbilityName: 'bristleback_hairball',
          requiredAbilities: ['bristleback_viscous_nasal_goo'],
          triggersOnCastEffect: false,
        }),
      ]),
    )
    expect(
      getAbilityMechanicResearchRecord('bristleback_quill_spray').documentedDomains,
    ).toEqual(expect.arrayContaining(['ability_dependency', 'upgrade_variant']))

    // Time Walk's dependency belongs to its Scepter component.
    expect(getInnateAbilityMechanics('faceless_void_time_walk')).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          kind: 'ability_dependency',
          upgrade: 'scepter',
          requiredAbilities: ['faceless_void_time_lock'],
        }),
      ]),
    )
    for (const [abilityName, requiredAbility] of Object.entries({"batrider_flamebreak":"batrider_sticky_napalm","bounty_hunter_shuriken_toss":"bounty_hunter_jinada","faceless_void_time_walk":"faceless_void_time_lock","gyrocopter_homing_missile":"gyrocopter_rocket_barrage","legion_commander_duel":"legion_commander_press_the_attack","medusa_mystic_snake":"medusa_stone_gaze","mirana_arrow":"mirana_starfall","pangolier_shield_crash":"pangolier_swashbuckle","slardar_slithereen_crush":"slardar_amplify_damage","spectre_dispersion":"spectre_spectral_dagger","ursa_earthshock":"ursa_enrage","venomancer_venomous_gale":"venomancer_plague_ward","winter_wyvern_cold_embrace":"winter_wyvern_splinter_blast","abaddon_borrowed_time":"abaddon_death_coil","axe_berserkers_call":"axe_battle_hunger","bristleback_bristleback":"bristleback_quill_spray","crystal_maiden_freezing_field":"crystal_maiden_frostbite","dark_willow_cursed_crown":"dark_willow_bramble_maze","drow_ranger_multishot":"drow_ranger_frost_arrows","earthshaker_fissure":"earthshaker_aftershock","elder_titan_natural_order":"elder_titan_ancestral_spirit","luna_eclipse":"luna_lucent_beam","furion_sprout":"furion_force_of_nature","shadow_shaman_shackles":"shadow_shaman_mass_serpent_ward","spirit_breaker_charge_of_darkness":"spirit_breaker_greater_bash","spirit_breaker_nether_strike":"spirit_breaker_greater_bash","undying_flesh_golem":"undying_tombstone","spectre_shadow_step":"spectre_spectral_dagger",})) {
      expect(shippedAbilityNames.has(abilityName)).toBe(true)
      expect(shippedAbilityNames.has(requiredAbility)).toBe(true)
      expect(getInnateAbilityMechanics(abilityName)).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            kind: 'ability_dependency',
            requiredAbilities: [requiredAbility],
          }),
        ]),
      )
      expect(getAbilityMechanicResearchRecord(abilityName).documentedDomains).toContain(
        'ability_dependency',
      )
    }
  })

  it('makes the innate-rule coverage gap explicit without treating missing rules as negative proof', () => {
    const report = auditInnateInteractionCoverage(INNATE_HERO_CATALOG, INNATE_RULES)

    expect(report.totalInnates).toBe(INNATE_HERO_CATALOG.length)
    expect(report.innatesWithRegisteredRules).toBe(13)
    expect(report.innatesWithoutRegisteredRules).toBe(report.totalInnates - 13)
    expect(report.heroesWithoutRegisteredRules).not.toContain('phantomlancer')
    expect(report.heroesWithoutRegisteredRules).not.toContain('terrorblade')
    expect(report.heroesWithoutRegisteredRules).not.toContain('beastmaster')
    expect(report.heroesWithoutRegisteredRules).not.toContain('earthspirit')
    expect(report.heroesWithoutRegisteredRules).not.toContain('zeus')
    expect(report.heroesWithoutRegisteredRules).not.toContain('lonedruid')
    expect(report.heroesWithoutRegisteredRules).not.toContain('monkey_king')
    expect(report.records).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          heroName: 'bane',
          innateName: 'Ichor of Nyctasha',
          interactionStatus: 'catalogue_only',
          ruleIds: [],
        }),
        expect.objectContaining({
          heroName: 'tinker',
          innateName: 'Eureka!',
          interactionStatus: 'catalogue_only',
          ruleIds: [],
        }),
        expect.objectContaining({
          heroName: 'earthspirit',
          innateName: 'Stone Remnant',
          interactionStatus: 'rule_registered',
          ruleIds: ['earth-spirit-stone-remnant-magnetize-unlock'],
        }),
        expect.objectContaining({
          heroName: 'monkey_king',
          innateName: 'Mischief',
          interactionStatus: 'rule_registered',
          ruleIds: ['monkey-king-mischief-wukongs-command-unlock'],
        }),
        expect.objectContaining({
          heroName: 'skywrathmage',
          innateName: 'Shield of the Scion',
          interactionStatus: 'rule_registered',
          ruleIds: ['skywrath-shield-of-the-scion-magical-spell-damage'],
        }),
        expect.objectContaining({
          heroName: 'trollwarlord',
          innateName: 'Battle Stance',
          interactionStatus: 'rule_registered',
          ruleIds: ['troll-warlord-battle-stance-whirling-axes'],
        }),
        expect.objectContaining({
          heroName: 'visage',
          innateName: 'Silent as the Grave',
          interactionStatus: 'rule_registered',
          ruleIds: ['visage-silent-as-the-grave-familiars'],
        }),
        expect.objectContaining({
          heroName: 'sandking',
          innateName: 'Caustic Finale',
          interactionStatus: 'rule_registered',
          ruleIds: ['sand-king-caustic-finale-burrowstrike'],
        }),
        expect.objectContaining({
          heroName: 'venomancer',
          innateName: 'Poison Sting',
          interactionStatus: 'rule_registered',
          ruleIds: ['venomancer-poison-sting-plague-ward'],
        }),
        expect.objectContaining({
          heroName: 'skeletonking',
          innateName: 'Vampiric Spirit',
          interactionStatus: 'rule_registered',
          ruleIds: ['wraith-king-vampiric-spirit-reincarnation'],
        }),
        expect.objectContaining({
          heroName: 'zeus',
          innateName: 'Static Field',
          interactionStatus: 'rule_registered',
          ruleIds: ['zeus-static-field-ability-draft-lightning-spells'],
        }),
        expect.objectContaining({
          heroName: 'lonedruid',
          innateName: 'Summon Spirit Bear',
          interactionStatus: 'rule_registered',
          ruleIds: [
            'lone-druid-summon-spirit-bear-savage-roar',
            'lone-druid-summon-spirit-bear-spirit-link',
          ],
        }),
        expect.objectContaining({
          heroName: 'lina',
          innateName: 'Slow Burn',
          interactionStatus: 'catalogue_only',
          ruleIds: [],
        }),
      ]),
    )
  })
})


describe('evaluateInnateModelMatrix', () => {
  it('evaluates the same in-pool abilities across known hero models only', () => {
    const modelBoundRule: InnateRule = {
      heroName: 'test_hero',
      id: 'test-model-bound-innate',
      innateName: 'Test Innate',
      effect: 'custom',
      abilityNames: ['foreign_spell'],
      reason: 'This interaction belongs to the test hero model.',
      verifiedPatch: 'test-fixture',
      evidence: 'Test fixture only',
    }
    const results = evaluateInnateModelMatrix({
      modelContexts: [
        { heroName: 'test_hero' },
        { heroName: 'other_hero' },
        { heroName: 'test_hero' },
      ],
      candidates: [
        { abilityName: 'test_spell', displayName: 'Test Spell' },
        { abilityName: 'foreign_spell', displayName: 'Foreign Spell' },
      ],
      rules: [modelBoundRule, exactMatchRule],
    })

    expect(results).toHaveLength(2)
    expect(results).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          heroName: 'test_hero',
          abilityName: 'test_spell',
          ruleId: 'test-exact',
          modelContextId: 'test_hero',
        }),
        expect.objectContaining({
          heroName: 'test_hero',
          abilityName: 'foreign_spell',
          ruleId: 'test-model-bound-innate',
          modelContextId: 'test_hero',
        }),
      ]),
    )
    expect(results.every((match) => match.modelContextId !== 'other_hero')).toBe(true)
  })

  it('keeps same-model ally and enemy contexts separate and scopes abilities to each actor', () => {
    const allyRule: InnateRule = { ...exactMatchRule, heroName: 'test_hero', id: 'ally-context-rule', abilityNames: ['ally_spell'] }
    const enemyRule: InnateRule = { ...exactMatchRule, heroName: 'test_hero', id: 'enemy-context-rule', abilityNames: ['enemy_spell'] }
    const results = evaluateInnateModelMatrix({
      modelContexts: [
        { contextId: 'ally-seat', heroName: 'test_hero', ownerSide: 'friendly', ownerId: 'ally-seat', ownerRole: 'teammate', candidateAbilityNames: ['ally_spell'] },
        { contextId: 'enemy-seat', heroName: 'test_hero', ownerSide: 'enemy', ownerId: 'enemy-seat', ownerRole: 'opponent', candidateAbilityNames: ['enemy_spell'] },
      ],
      candidates: [{ abilityName: 'ally_spell', displayName: 'Ally Spell' }, { abilityName: 'enemy_spell', displayName: 'Enemy Spell' }, { abilityName: 'unowned_spell', displayName: 'Unowned Spell' }],
      rules: [allyRule, enemyRule],
    })
    expect(results).toHaveLength(2)
    expect(results.map((match) => [match.modelContextId, match.abilityName])).toEqual([['ally-seat', 'ally_spell'], ['enemy-seat', 'enemy_spell']])
    expect(results).toEqual(expect.arrayContaining([
      expect.objectContaining({ ownerSide: 'friendly', ownerId: 'ally-seat', ownerRole: 'teammate' }),
      expect.objectContaining({ ownerSide: 'enemy', ownerId: 'enemy-seat', ownerRole: 'opponent' }),
    ]))
  })

  it('does not evaluate model-bound rules when the hero model is unknown', () => {
    expect(
      evaluateInnateModifiers({
        heroName: null,
        candidates: [{ abilityName: 'test_spell', displayName: 'Test Spell' }],
        rules: [exactMatchRule],
      }),
    ).toEqual([])
  })

  it('does not mix ability-granted adaptations into a hero-model matrix', () => {
    const grantedRule: InnateRule = {
      heroName: 'bane',
      scope: 'ability_granted',
      grantedByAbilityNames: ['bane_nightmare'],
      id: 'test-ability-granted',
      innateName: 'Nightmare',
      effect: 'utility',
      abilityNames: ['bane_nightmare'],
      reason: 'Granted by drafting Nightmare.',
      verifiedPatch: 'test-fixture',
      evidence: 'Test fixture only',
    }
    const results = evaluateInnateModelMatrix({
      modelContexts: [{ heroName: 'bane' }, { heroName: 'other_hero' }],
      candidates: [{ abilityName: 'bane_nightmare', displayName: 'Nightmare' }],
      rules: [grantedRule],
      draftedAbilityNames: ['bane_nightmare'],
    })

    expect(results).toEqual([])
    expect(
      evaluateInnateModifiers({
        heroName: 'other_hero',
        candidates: [{ abilityName: 'bane_nightmare', displayName: 'Nightmare' }],
        rules: [grantedRule],
        draftedAbilityNames: ['bane_nightmare'],
      }),
    ).toHaveLength(1)
  })
})

describe('ABILITY_DRAFT_COMMUNITY_EVIDENCE', () => {
  it('keeps findings uniquely identified, dated, sourced, and explicit about how to reproduce', () => {
    const ids = ABILITY_DRAFT_COMMUNITY_EVIDENCE.map((finding) => finding.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const finding of ABILITY_DRAFT_COMMUNITY_EVIDENCE) {
      expect(finding.sourceUrl).toMatch(/^https:\/\/www\.reddit\.com\//)
      expect(finding.publishedAt).toMatch(/^20\d{2}-\d{2}-\d{2}$/)
      expect(finding.summary.trim()).not.toBe('')
      expect(finding.validationTask.trim()).not.toBe('')
      expect(finding.mode).toBeTruthy()
      expect(finding.confidence).toBeTruthy()
      expect(finding.status).toBeTruthy()
    }
  })

  it('does not promote single player reports into active innate rules', () => {
    const activeRuleIds = new Set(INNATE_RULES.map((rule) => rule.id))
    for (const finding of ABILITY_DRAFT_COMMUNITY_EVIDENCE) {
      expect(activeRuleIds.has(finding.id)).toBe(false)
      if (finding.confidence === 'single_report') {
        expect(finding.status).not.toBe('reproduced')
      }
    }
  })
})


describe('directed cross-model interaction scopes', () => {
  it('keeps production cross-owner rules limited to the reviewed teammate illusion case', () => {
    const crossOwnerRules = INNATE_RULES.filter(
      (rule) => rule.interactionScope !== undefined && rule.interactionScope !== 'owner',
    )

    expect(crossOwnerRules.map((rule) => rule.id)).toEqual([
      'phantom-lancer-illusory-armaments-allied-hero-illusions',
    ])
    expect(crossOwnerRules[0]).toMatchObject({
      interactionScope: 'teammates',
      mechanicSelectors: [{ kind: 'illusion', copySources: ['ally_heroes'] }],
    })
    expect(crossOwnerRules[0].evidence).toContain('Phantasm with Aghanim')
  })

  it('restricts teammates scope to other actors on the same known side', () => {
    const teammateRule: InnateRule = {
      ...exactMatchRule,
      heroName: 'source_model',
      id: 'teammate-only-model-rule',
      abilityNames: ['shared_spell'],
      interactionScope: 'teammates',
    }
    const results = evaluateInnateModelMatrix({
      modelContexts: [
        {
          contextId: 'source-seat',
          heroName: 'source_model',
          ownerSide: 'friendly',
          ownerId: 'source-seat',
          ownerRole: 'self',
          candidateAbilityNames: ['shared_spell'],
          draftedAbilityNames: [],
        },
        {
          contextId: 'ally-seat',
          heroName: null,
          ownerSide: 'friendly',
          ownerId: 'ally-seat',
          ownerRole: 'teammate',
          candidateAbilityNames: ['shared_spell'],
          draftedAbilityNames: [],
        },
        {
          contextId: 'opponent-seat',
          heroName: null,
          ownerSide: 'enemy',
          ownerId: 'opponent-seat',
          ownerRole: 'opponent',
          candidateAbilityNames: ['shared_spell'],
          draftedAbilityNames: [],
        },
        {
          contextId: 'unknown-seat',
          heroName: null,
          ownerSide: 'unknown',
          ownerId: 'unknown-seat',
          ownerRole: 'unknown',
          candidateAbilityNames: ['shared_spell'],
          draftedAbilityNames: [],
        },
      ],
      candidates: [{ abilityName: 'shared_spell', displayName: 'Shared Spell' }],
      rules: [teammateRule],
    })

    expect(results).toHaveLength(1)
    expect(results[0]).toMatchObject({
      ruleId: 'teammate-only-model-rule',
      modelContextId: 'source-seat',
      affectedContextId: 'ally-seat',
      affectedOwnerSide: 'friendly',
      affectedOwnerRole: 'teammate',
      abilityName: 'shared_spell',
    })
  })

  it.each(['team', 'all'] as const)(
    'requires a known team side for the source actor in %s scope',
    (interactionScope) => {
      const rule: InnateRule = {
        ...exactMatchRule,
        heroName: 'source_model',
        id: `known-side-${interactionScope}-rule`,
        abilityNames: ['source_spell'],
        interactionScope,
      }
      const sourceContext: InnateModelContext = {
        contextId: 'source-seat',
        heroName: 'source_model',
        ownerSide: 'unknown',
        ownerId: 'source-seat',
        ownerRole: 'self',
        candidateAbilityNames: ['source_spell'],
        draftedAbilityNames: [],
      }
      const candidates = [{ abilityName: 'source_spell', displayName: 'Source Spell' }]

      expect(
        evaluateInnateModelMatrix({
          modelContexts: [sourceContext],
          candidates,
          rules: [rule],
        }),
      ).toEqual([])

      const knownSideContext: InnateModelContext = {
        ...sourceContext,
        ownerSide: 'friendly',
      }
      const knownSideMatches = evaluateInnateModelMatrix({
        modelContexts: [knownSideContext],
        candidates,
        rules: [rule],
      })

      expect(knownSideMatches).toHaveLength(1)
      expect(knownSideMatches[0]).toMatchObject({
        ruleId: `known-side-${interactionScope}-rule`,
        modelContextId: 'source-seat',
        affectedContextId: 'source-seat',
        ownerRole: 'self',
      })
    },
  )

  it('routes team and opponent model effects to the correct ability owners', () => {
    const teamRule: InnateRule = {
      ...exactMatchRule,
      heroName: 'ally_model',
      id: 'team-model-rule',
      abilityNames: ['self_spell'],
      interactionScope: 'team',
    }
    const opponentRule: InnateRule = {
      ...exactMatchRule,
      heroName: 'enemy_model',
      id: 'opponent-model-rule',
      abilityNames: ['self_spell'],
      interactionScope: 'opponents',
    }
    const results = evaluateInnateModelMatrix({
      modelContexts: [
        {
          contextId: 'self-seat',
          heroName: null,
          ownerSide: 'friendly',
          ownerId: 'self-seat',
          ownerRole: 'self',
          candidateAbilityNames: ['self_spell'],
          draftedAbilityNames: [],
        },
        {
          contextId: 'ally-seat',
          heroName: 'ally_model',
          ownerSide: 'friendly',
          ownerId: 'ally-seat',
          ownerRole: 'teammate',
          candidateAbilityNames: ['ally_spell'],
          draftedAbilityNames: [],
        },
        {
          contextId: 'enemy-seat',
          heroName: 'enemy_model',
          ownerSide: 'enemy',
          ownerId: 'enemy-seat',
          ownerRole: 'opponent',
          candidateAbilityNames: ['enemy_spell'],
          draftedAbilityNames: [],
        },
        {
          contextId: 'unassigned-seat',
          heroName: null,
          ownerSide: 'unknown',
          ownerId: 'unassigned-seat',
          ownerRole: 'unknown',
          candidateAbilityNames: ['self_spell'],
          draftedAbilityNames: [],
        },
      ],
      candidates: [
        { abilityName: 'self_spell', displayName: 'Self Spell' },
        { abilityName: 'ally_spell', displayName: 'Ally Spell' },
        { abilityName: 'enemy_spell', displayName: 'Enemy Spell' },
      ],
      rules: [teamRule, opponentRule],
    })

    expect(results).toHaveLength(2)
    expect(results).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          ruleId: 'team-model-rule',
          modelContextId: 'ally-seat',
          ownerRole: 'teammate',
          abilityName: 'self_spell',
          affectedContextId: 'self-seat',
          affectedOwnerRole: 'self',
        }),
        expect.objectContaining({
          ruleId: 'opponent-model-rule',
          modelContextId: 'enemy-seat',
          ownerRole: 'opponent',
          abilityName: 'self_spell',
          affectedContextId: 'self-seat',
          affectedOwnerRole: 'self',
        }),
      ]),
    )
    expect(results.some((match) => match.affectedContextId === 'unassigned-seat')).toBe(false)
  })

  it('keeps omitted interaction scopes owner-only and refuses cross-seat edges without known sides', () => {
    const ownerOnlyRule: InnateRule = {
      ...exactMatchRule,
      heroName: 'ally_model',
      id: 'owner-only-model-rule',
      abilityNames: ['self_spell'],
    }
    const unknownSideRule: InnateRule = {
      ...ownerOnlyRule,
      id: 'unknown-side-model-rule',
      interactionScope: 'opponents',
    }
    const contexts = [
      {
        contextId: 'ally-seat',
        heroName: 'ally_model',
        ownerSide: 'friendly' as const,
        ownerId: 'ally-seat',
        ownerRole: 'teammate' as const,
        candidateAbilityNames: ['ally_spell'],
        draftedAbilityNames: [],
      },
      {
        contextId: 'unassigned-seat',
        heroName: null,
        ownerSide: 'unknown' as const,
        ownerId: 'unassigned-seat',
        ownerRole: 'unknown' as const,
        candidateAbilityNames: ['self_spell'],
        draftedAbilityNames: [],
      },
    ]
    const candidates = [
      { abilityName: 'self_spell', displayName: 'Self Spell' },
      { abilityName: 'ally_spell', displayName: 'Ally Spell' },
    ]

    expect(
      evaluateInnateModelMatrix({ modelContexts: contexts, candidates, rules: [ownerOnlyRule] }),
    ).toEqual([])
    expect(
      evaluateInnateModelMatrix({ modelContexts: contexts, candidates, rules: [unknownSideRule] }),
    ).toEqual([])
  })

  it('allows an explicitly global rule across known player sides only', () => {
    const globalRule: InnateRule = {
      ...exactMatchRule,
      heroName: 'ally_model',
      id: 'global-model-rule',
      abilityNames: ['enemy_spell'],
      interactionScope: 'all',
    }
    const results = evaluateInnateModelMatrix({
      modelContexts: [
        {
          contextId: 'ally-seat',
          heroName: 'ally_model',
          ownerSide: 'friendly',
          candidateAbilityNames: ['ally_spell'],
        },
        {
          contextId: 'enemy-seat',
          heroName: null,
          ownerSide: 'enemy',
          candidateAbilityNames: ['enemy_spell'],
        },
      ],
      candidates: [
        { abilityName: 'ally_spell', displayName: 'Ally Spell' },
        { abilityName: 'enemy_spell', displayName: 'Enemy Spell' },
      ],
      rules: [globalRule],
    })

    expect(results).toHaveLength(1)
    expect(results[0]).toMatchObject({
      modelContextId: 'ally-seat',
      affectedContextId: 'enemy-seat',
      abilityName: 'enemy_spell',
    })
  })
})


describe('verified cross-model rule scopes', () => {
  it('matches Phantom Lancer innate on a teammate-owned Chaos Knight Scepter illusion of allied heroes', () => {
    const results = evaluateInnateModelMatrix({
      modelContexts: [
        {
          contextId: 'phantom-lancer-seat',
          heroName: 'phantomlancer',
          ownerSide: 'friendly',
          ownerId: 'phantom-lancer-seat',
          ownerRole: 'self',
          candidateAbilityNames: [],
          draftedAbilityNames: [],
        },
        {
          contextId: 'chaos-knight-teammate-seat',
          heroName: null,
          ownerSide: 'friendly',
          ownerId: 'chaos-knight-teammate-seat',
          ownerRole: 'teammate',
          candidateAbilityNames: ['chaos_knight_phantasm'],
          draftedAbilityNames: [],
        },
        {
          contextId: 'enemy-chaos-knight-seat',
          heroName: null,
          ownerSide: 'enemy',
          ownerId: 'enemy-chaos-knight-seat',
          ownerRole: 'opponent',
          candidateAbilityNames: ['chaos_knight_phantasm'],
          draftedAbilityNames: [],
        },
      ],
      candidates: [
        {
          abilityName: 'chaos_knight_phantasm',
          displayName: 'Phantasm',
          mechanics: getInnateAbilityMechanics('chaos_knight_phantasm'),
        },
      ],
      rules: INNATE_RULES,
    })

    expect(results).toHaveLength(1)
    expect(results[0]).toMatchObject({
      ruleId: 'phantom-lancer-illusory-armaments-allied-hero-illusions',
      modelContextId: 'phantom-lancer-seat',
      ownerRole: 'self',
      affectedContextId: 'chaos-knight-teammate-seat',
      affectedOwnerRole: 'teammate',
      abilityName: 'chaos_knight_phantasm',
      upgrade: 'scepter',
      variantDisplayName: 'Allied hero illusions',
    })
  })
})

import { describe, expect, it } from 'vitest'
import {
  defaultMechanicRuleAdApplicability,
  isMechanicNumericBonusEligible,
  isMechanicRuleAdApplicable,
  mechanicSnapshotPatchFromCurrentPatch,
  validateAbilityDraftMechanicSnapshot,
  type AbilityDraftMechanicSnapshot,
  type MechanicAbilitySlotIndex,
  type MechanicDraftAbilitySlot,
  type MechanicDraftModelSnapshot,
  type MechanicModelBaseStats,
  type MechanicRuleAdApplicability,
  type MechanicSnapshotValue,
} from '@core/domain/mechanic-snapshot-contract'

const known = <T>(value: T): MechanicSnapshotValue<T> => ({ state: 'known', value })
const unknown = <T>(reason: string): MechanicSnapshotValue<T> => ({ state: 'unknown', reason })

const applicableRule = (): MechanicRuleAdApplicability => ({
  state: 'verified',
  adApplicable: true,
  verifiedPatch: '7.42a',
  sourceUrl: 'https://www.dota2.com/newsentry/test',
})

const baseStats = (): MechanicModelBaseStats => ({
  primaryAttribute: known('agi'),
  strength: known(20),
  agility: unknown('Agility was not supplied by hero metadata.'),
  intelligence: known(18),
  strengthGain: known(2),
  agilityGain: known(2.5),
  intelligenceGain: known(1.8),
  baseArmor: known(2),
  baseHealth: known(120),
  baseMana: known(75),
  baseAttackMin: known(24),
  baseAttackMax: known(28),
  attackRate: known(1.7),
  projectileSpeed: known(0),
  moveSpeed: known(310),
})

const model = (): MechanicDraftModelSnapshot => ({
  modelHeroId: known(1),
  heroName: known('antimage'),
  recognition: {
    state: 'recognized',
    confidence: 0.97,
    source: 'hero_defining_ability',
  },
  baseStats: baseStats(),
  attack: {
    attackType: known('Melee'),
    attackRange: known(150),
  },
  innate: {
    state: 'known',
    name: 'Persecutor',
    verifiedPatch: '7.42a',
    sourceUrl: 'https://liquipedia.net/dota2/Anti-Mage',
  },
})

function pickedSlot<Index extends MechanicAbilitySlotIndex>(
  slotIndex: Index,
  sourceHeroId: number,
): MechanicDraftAbilitySlot & { slotIndex: Index } {
  return {
    slotIndex,
    state: 'picked',
    abilityId: known(1000 + slotIndex),
    abilityName: known(`ability_from_hero_${sourceHeroId}`),
    sourceHeroId: known(sourceHeroId),
    recognition: {
      state: 'recognized',
      confidence: 0.95,
      source: 'template_match',
    },
  }
}

function createSnapshot(): AbilityDraftMechanicSnapshot {
  return {
    schemaVersion: 1,
    mode: 'ability_draft',
    patch: {
      state: 'known',
      version: '7.42a',
      source: 'steam-news',
      sourceUrl: 'https://www.dota2.com/newsentry/689774670193362169',
      publishedAt: '2026-11-24T00:00:00.000Z',
    },
    model: model(),
    abilities: [
      pickedSlot(0, 2),
      pickedSlot(1, 3),
      pickedSlot(2, 4),
      pickedSlot(3, 5),
    ],
    quarantine: [],
  }
}

describe('Ability Draft mechanic snapshot contract', () => {
  it('keeps the selected model separate from four abilities owned by other heroes', () => {
    const snapshot = createSnapshot()

    expect(snapshot.model.heroName).toEqual(known('antimage'))
    expect(snapshot.abilities.map((slot) => slot.sourceHeroId)).toEqual([
      known(2),
      known(3),
      known(4),
      known(5),
    ])
    expect(validateAbilityDraftMechanicSnapshot(snapshot)).toEqual({ valid: true, issues: [] })
    expect(
      isMechanicNumericBonusEligible(applicableRule(), snapshot, {
        requiresModelIdentity: true,
        slotIndexes: [0, 1],
      }),
    ).toBe(true)
  })

  it('requires exactly four ordered ability slots', () => {
    const snapshot = createSnapshot()
    const invalid = {
      ...snapshot,
      abilities: snapshot.abilities.slice(0, 3),
    }

    const result = validateAbilityDraftMechanicSnapshot(invalid)
    expect(result.valid).toBe(false)
    expect(result.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ path: 'abilities', message: 'Exactly four ability slots are required.' }),
      ]),
    )
  })

  it('keeps unknown numbers distinct from a known numeric zero', () => {
    const snapshot = createSnapshot()
    expect(snapshot.model.baseStats.agility).toEqual({
      state: 'unknown',
      reason: 'Agility was not supplied by hero metadata.',
    })
    expect(snapshot.model.baseStats.projectileSpeed).toEqual(known(0))
    expect(validateAbilityDraftMechanicSnapshot(snapshot).valid).toBe(true)

    const invalid = {
      ...snapshot,
      model: {
        ...snapshot.model,
        baseStats: {
          ...snapshot.model.baseStats,
          strength: Number.NaN,
        },
      },
    }
    expect(validateAbilityDraftMechanicSnapshot(invalid).valid).toBe(false)
  })

  it('uses the authoritative current-patch parser result, not a UI-supplied string', () => {
    expect(
      mechanicSnapshotPatchFromCurrentPatch({
        state: 'known',
        version: '7.42a',
        title: '7.42a Gameplay Patch',
        publishedAt: '2026-11-24T00:00:00.000Z',
        sourceUrl: 'https://www.dota2.com/newsentry/689774670193362169',
        fetchedAt: '2026-12-19T02:00:00.000Z',
        source: 'steam-news',
      }),
    ).toEqual({
      state: 'known',
      version: '7.42a',
      source: 'steam-news',
      sourceUrl: 'https://www.dota2.com/newsentry/689774670193362169',
      publishedAt: '2026-11-24T00:00:00.000Z',
    })

    const snapshot = createSnapshot()
    snapshot.patch = {
      state: 'unknown',
      reason: 'Steam News could not resolve the current gameplay patch.',
    }
    expect(
      isMechanicNumericBonusEligible(applicableRule(), snapshot, {
        requiresModelIdentity: false,
        slotIndexes: [0, 1],
      }),
    ).toBe(false)
  })

  it('keeps Ability Draft rules disabled unless verified evidence explicitly enables them', () => {
    const disabled = defaultMechanicRuleAdApplicability()
    expect(disabled).toMatchObject({
      state: 'disabled',
      adApplicable: false,
      reasonCode: 'not_verified_for_ability_draft',
    })
    expect(isMechanicRuleAdApplicable(disabled)).toBe(false)
    expect(
      isMechanicRuleAdApplicable({
        state: 'needs_retest',
        adApplicable: false,
        sourcePatch: '7.41d',
        sourceUrl: 'https://www.dota2.com/newsentry/test',
        reason: 'Requires an in-game retest.',
      }),
    ).toBe(false)
    expect(
      isMechanicRuleAdApplicable({
        state: 'verified',
        adApplicable: true,
        verifiedPatch: '7.42a',
        sourceUrl: 'https://www.dota2.com/newsentry/test',
      }),
    ).toBe(true)
    expect(
      isMechanicRuleAdApplicable({
        state: 'verified',
        adApplicable: true,
        verifiedPatch: '',
        sourceUrl: 'http://untrusted.invalid/rule',
      }),
    ).toBe(false)
  })

  it('lets a verified model innate work independently of foreign ability slots', () => {
    const snapshot = createSnapshot()

    expect(
      isMechanicNumericBonusEligible(applicableRule(), snapshot, {
        requiresModelIdentity: true,
        requiresModelInnate: true,
        slotIndexes: [],
      }),
    ).toBe(true)

    snapshot.model.innate = {
      state: 'unknown',
      reason: 'The selected model innate has not been verified.',
    }
    expect(
      isMechanicNumericBonusEligible(applicableRule(), snapshot, {
        requiresModelIdentity: true,
        requiresModelInnate: true,
        slotIndexes: [],
      }),
    ).toBe(false)

    // Other model-based rules do not inherit an unrelated innate-data gap.
    expect(
      isMechanicNumericBonusEligible(applicableRule(), snapshot, {
        requiresModelIdentity: true,
        slotIndexes: [],
      }),
    ).toBe(true)
  })

  it('requires native-hero provenance only for rules that explicitly depend on it', () => {
    const snapshot = createSnapshot()
    snapshot.abilities[0].sourceHeroId = unknown('Catalog ownership is unresolved.')

    expect(
      isMechanicNumericBonusEligible(applicableRule(), snapshot, {
        requiresModelIdentity: false,
        slotIndexes: [0],
      }),
    ).toBe(true)
    expect(
      isMechanicNumericBonusEligible(applicableRule(), snapshot, {
        requiresModelIdentity: false,
        requiresAbilitySourceHeroIdentity: true,
        slotIndexes: [0],
      }),
    ).toBe(false)
  })

  it('rejects numerical bonuses when Ability Draft verification is missing or stale', () => {
    const snapshot = createSnapshot()
    const unverified = defaultMechanicRuleAdApplicability()

    expect(
      isMechanicNumericBonusEligible(unverified, snapshot, {
        requiresModelIdentity: true,
        requiresModelInnate: true,
        slotIndexes: [],
      }),
    ).toBe(false)
    expect(
      isMechanicNumericBonusEligible(
        {
          state: 'verified',
          adApplicable: true,
          verifiedPatch: '7.41d',
          sourceUrl: 'https://www.dota2.com/newsentry/test',
        },
        snapshot,
        {
          requiresModelIdentity: true,
          requiresModelInnate: true,
          slotIndexes: [],
        },
      ),
    ).toBe(false)
  })

  it('quarantines one slot without blocking unrelated ability pairs', () => {
    const snapshot = createSnapshot()
    snapshot.quarantine = [
      {
        target: { scope: 'ability_slot', slotIndex: 1 },
        reasonCode: 'tooltip_occlusion',
        reason: 'A tooltip covered the second picked-ability box.',
        source: 'scanner',
      },
    ]

    expect(
      isMechanicNumericBonusEligible(applicableRule(), snapshot, {
        requiresModelIdentity: false,
        slotIndexes: [0, 1],
      }),
    ).toBe(false)
    expect(
      isMechanicNumericBonusEligible(applicableRule(), snapshot, {
        requiresModelIdentity: false,
        slotIndexes: [0, 2],
      }),
    ).toBe(true)
    expect(validateAbilityDraftMechanicSnapshot(snapshot).valid).toBe(true)
  })

  it('applies model quarantine only to rules that depend on the model', () => {
    const snapshot = createSnapshot()
    snapshot.quarantine = [
      {
        target: { scope: 'model' },
        reasonCode: 'model_identity_conflict',
        reason: 'Defining ability and portrait recognition disagree.',
        source: 'mechanic_validator',
      },
    ]

    expect(
      isMechanicNumericBonusEligible(applicableRule(), snapshot, {
        requiresModelIdentity: true,
        slotIndexes: [0, 1],
      }),
    ).toBe(false)
    expect(
      isMechanicNumericBonusEligible(applicableRule(), snapshot, {
        requiresModelIdentity: false,
        slotIndexes: [0, 1],
      }),
    ).toBe(true)
  })

  it('quarantines an exact pair independent of slot order', () => {
    const snapshot = createSnapshot()
    snapshot.quarantine = [
      {
        target: { scope: 'ability_pair', slotIndexes: [0, 2] },
        reasonCode: 'dependency_unresolved',
        reason: 'The pair depends on an unverified companion ability.',
        source: 'mechanic_validator',
      },
    ]

    expect(
      isMechanicNumericBonusEligible(applicableRule(), snapshot, {
        requiresModelIdentity: false,
        slotIndexes: [2, 0],
      }),
    ).toBe(false)
    expect(
      isMechanicNumericBonusEligible(applicableRule(), snapshot, {
        requiresModelIdentity: false,
        slotIndexes: [0, 1],
      }),
    ).toBe(true)
  })

  it('does not grant numerical eligibility to partially identified abilities', () => {
    const snapshot = createSnapshot()
    const partiallyIdentified: AbilityDraftMechanicSnapshot = {
      ...snapshot,
      abilities: [
        snapshot.abilities[0],
        snapshot.abilities[1],
        {
          ...pickedSlot(2, 4),
          sourceHeroId: unknown('Ability catalog ownership is unavailable.'),
          recognition: {
            state: 'ambiguous' as const,
            confidence: 0.61,
            source: 'classifier' as const,
            reason: 'Two ability classes are too close.',
          },
        },
        snapshot.abilities[3],
      ] as const,
    }

    expect(validateAbilityDraftMechanicSnapshot(partiallyIdentified).valid).toBe(true)
    expect(
      isMechanicNumericBonusEligible(applicableRule(), partiallyIdentified, {
        requiresModelIdentity: false,
        slotIndexes: [0, 2],
      }),
    ).toBe(false)
    expect(
      isMechanicNumericBonusEligible(applicableRule(), partiallyIdentified, {
        requiresModelIdentity: false,
        slotIndexes: [0, 1],
      }),
    ).toBe(true)
  })

  it('requires an empty unselected slot to carry no guessed ability identity', () => {
    const snapshot = createSnapshot()
    const withEmptySlot: AbilityDraftMechanicSnapshot = {
      ...snapshot,
      abilities: [
        snapshot.abilities[0],
        snapshot.abilities[1],
        snapshot.abilities[2],
        {
          slotIndex: 3 as const,
          state: 'empty_unselected' as const,
          abilityId: { state: 'not_applicable' as const },
          abilityName: { state: 'not_applicable' as const },
          sourceHeroId: { state: 'not_applicable' as const },
          recognition: { state: 'not_applicable' as const },
        },
      ] as const,
    }

    expect(validateAbilityDraftMechanicSnapshot(withEmptySlot)).toEqual({ valid: true, issues: [] })
  })
})

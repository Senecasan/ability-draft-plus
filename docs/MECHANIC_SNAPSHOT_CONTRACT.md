# Ability Draft mechanic snapshot contract

Schema version: `1`

This contract is the boundary between scan/data preparation and the future mechanical
interaction engine. It is pure domain code; it does not depend on Electron, React, or the
overlay. It does not change ability scoring.

## Identity rules

The selected hero model and the owners of drafted abilities are separate identities.

- `model.modelHeroId` / `model.heroName` identify the body whose innate and base stats apply.
- Each `abilities[0..3]` slot carries its own `abilityId`, `abilityName`, and
  `sourceHeroId`.
- A model A with abilities originally owned by B, C, D, and E is a valid snapshot. No
  equality between the model ID and any ability source-hero ID is expected.

## Explicit unknown values

Use `{ state: 'known', value }`, `{ state: 'unknown', reason }`, or
`{ state: 'not_applicable' }`. Never encode unknown numbers as `0`, `null`, or
`NaN`. A known zero is valid and remains different from an unknown value.

Model metadata includes base attributes, gains, armor, health/mana, attack damage, BAT,
projectile speed, movement speed, attack type, and attack range. Missing hero metadata
must remain unknown rather than being filled with inferred defaults.

The patch field is populated from `mechanicSnapshotPatchFromCurrentPatch`, which accepts
the canonical Steam News patch parser result. UI text is not an authoritative patch source.
If the parser cannot resolve a current patch, the snapshot retains an explicit unknown
patch and numeric mechanical bonuses are disabled.

## Ability slots

There are always four ordered slots:

- `picked`: ability name is recognized; ability ID and source hero ID carry their own
  known/unknown state.
- `empty_unselected`: the image evidence confirms that no ability has been picked in
  this slot. All ability identity fields are `not_applicable`.
- `unknown`: a slot is present but its contents are ambiguous or unreadable.
- `not_scanned`: no observation exists for the slot. Its identity remains unknown.

The empty and not-scanned states must not be conflated.

## Ability Draft applicability

A rule is inactive by default. It can become active only through the explicit
`{ state: 'verified', adApplicable: true, verifiedPatch, sourceUrl }` state.
`needs_retest`, `unknown`, and `disabled` are never active. This prevents a native-hero
or native-ability dependency from being silently assumed to work in Ability Draft.

## Quarantine

Quarantine has three scopes:

- `model`: blocks numeric effects that depend on model identity.
- `ability_slot`: blocks only rules using that slot and pairs containing it.
- `ability_pair`: blocks only the specified pair; slot order does not matter.

An unreadable slot does not quarantine unrelated slots or every interaction in the
player's build. The gate `isMechanicNumericBonusEligible` also requires a known patch,
a recognized model when the rule depends on it, and recognized ability identities for
all participating slots.

## Current implementation boundary

The snapshot validator, applicability default, and numerical eligibility gate are
implemented and unit-tested. The scan pipeline has not yet been switched to emit or
consume this snapshot; that is the next integration task after this contract is accepted.
Legacy scoring and the existing shadow comparison remain unchanged.

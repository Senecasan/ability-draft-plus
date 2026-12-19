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
`needs_retest`, `unknown`, and `disabled` are never active.

Use `isMechanicNumericBonusEligible(applicability, snapshot, options)` as the sole numeric
bonus gate. It combines explicit Ability Draft applicability with the snapshot checks and
requires `verifiedPatch` to equal the snapshot's current patch exactly. A rule verified
for an older patch cannot silently remain active after a patch change.

Rules that depend only on the selected hero model use `slotIndexes: []`; this includes
model-native effects and avoids accidentally binding them to the original owners of drafted
abilities. Such rules set `requiresModelIdentity: true`, and innate-specific rules also set
`requiresModelInnate: true`. The latter requires an innate fact verified on the same patch.
Native ability ownership is checked only when a rule sets
`requiresAbilitySourceHeroIdentity: true`; unknown ownership does not poison unrelated
rules whose mechanics depend only on the identified ability itself.

## Quarantine

Quarantine has three scopes:

- `model`: blocks numeric effects that depend on model identity.
- `ability_slot`: blocks only rules using that slot and pairs containing it.
- `ability_pair`: blocks only the specified pair; slot order does not matter.

An unreadable slot does not quarantine unrelated slots or every interaction in the
player's build. The numeric gate also requires a known patch, a recognized model when the rule
depends on it, and recognized ability identities for all participating slots. Slot and
pair quarantine remains local to the rule's declared dependencies.

## Current implementation boundary

The scan processor now emits a typed `mechanicSnapshot` alongside the existing normalized
mechanic context. It is built from the accepted selected-ability scan, the four per-player
slot coordinates in the active layout, the selected model or positive OCR/GSI model assignment,
the hero/ability catalogs, hero metadata, and the authoritative current-patch snapshot.

An ability owner is resolved independently through the hero catalog; it is never inferred
from the selected model. A slot is `empty_unselected` only when the scan supplies the
measured empty-box pixel deviation below `PICK_TEMPLATE_EMPTY_STD`. A rejected or ambiguous
scan is quarantined only at its slot. Missing scan evidence remains `not_scanned`.

Model recognition provenance is retained as either defining-ability or portrait-tile
identification; an explicit user model selection is recorded as `manual_review`. Missing
metadata stays `unknown`, including numeric metadata, while known zero remains zero.
The current-patch lookup now exposes its full authoritative snapshot to the typed contract.

The snapshot remains internal to the scan processor. It is not sent to the overlay and does
not feed legacy scoring or ranking. The existing shadow comparison remains unchanged.

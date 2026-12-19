# Community mechanic crosswalk backlog

**Snapshot:** 2026-12-19  
**Branch:** `work/stage-313-game-data-capture-and-dataset`  
**Dataset:** `resources/research/community_mechanic_reports.json`

The intake contains 32 unresolved entity references across 31 distinct labels. They remain unresolved because the current canonical catalogs do not provide a safe, type-compatible key. Do not assign a canonical name from label similarity alone.

All linked claims remain `needs_reproduction`. Resolving a crosswalk entry only identifies the entity; it does not verify the reported mechanic or make it eligible for recommendation scoring.

## Triage summary

| Entity type | References | Triage rule |
|---|---:|---|
| `innate_or_facet` | 14 | Identify exact hero-owned innate/facet and add a reviewed mechanic-fact source before mapping. |
| `ability_group` | 8 | Replace broad groups with individually named abilities or retain as an explicitly unresolved group. |
| `unknown` | 6 | Establish the actual entity type and canonical identity before mapping. |
| `upgrade` | 2 | Requires an upgrade-aware catalog; current catalogs do not model standalone Scepter/Shard items. |
| `ability` | 2 | Map only after the canonical ability is present in `ability_tags` or `mechanic_facts`. |

## Innates and facets

| Report label | Claim ID | Next evidence needed |
|---|---|---|
| Rotting Mitts | `reddit-1lhio6i-undying-rotting-mitts` | Confirm whether this is an innate, facet, or other hero-owned effect; identify exact Undying dependency. |
| Ice Rind | `reddit-1lhio6i-aa-ice-rind-scope` | Identify exact owner and distinguish hero-spell restriction from ability-grant behavior. |
| Phoenix innate miss-chance effect | `reddit-1lhio6i-phoenix-innate-scope` | Obtain canonical innate name and determine whether the trigger is miss, attack, or damage based. |
| Slow Burn | `reddit-1lhio6i-lina-slow-burn-scope` | Confirm canonical Lina facet/innate name and whether it applies to non-native drafted spells. |
| Slardar innate | `reddit-1lhio6i-slardar-innate-scaling` | Identify the exact innate and separately list the drafted abilities used in the scaling claim. |
| Pudge innate | `reddit-1lhio6i-pudge-innate-scaling` | Identify the exact innate and separately list the drafted abilities used in the scaling claim. |
| Lone Druid item facet | `reddit-1lhio6i-lone-druid-facet-scaling` | Confirm the facet's canonical name and whether item scaling is facet-owned or hero-model-owned. |
| Templar Assassin innate | `reddit-1s5xflj-ta-psi-blades-innate` | Confirm whether the report refers to an innate or to Psi Blades; do not map it to the ability unless the report is corrected. |
| Axe innate | `reddit-1qkz7db-axe-innate-disabled` | Identify the exact innate and the reported Ability Draft availability condition. |
| Dream Stalker | `reddit-1qbcbyd-largo-attack-triggered-buffs` | Confirm the owner and canonical source of this buff; retain Largo transfer behavior as a separate claim. |
| Moonstorm | `reddit-1qbcbyd-largo-facet-transfers` | Identify the hero and canonical facet key. |
| Engorged | `reddit-1qbcbyd-largo-facet-transfers` | Determine whether this is a facet, sub-ability, modifier, or upgrade-granted effect. |
| Tangled | `reddit-1qbcbyd-largo-facet-transfers` | Identify the hero and canonical facet key. |
| Web movement-speed bonus | `reddit-1yhie2f-broodmother-web-movement-speed` | Identify the precise Broodmother innate/facet and distinguish owned Spin Web from other web sources. |

## Ability groups

| Report label | Claim ID | Next evidence needed |
|---|---|---|
| Non-Warlock drafted spells | `reddit-1lhio6i-warlock-cross-spell-imps` | List each tested spell; keep the group unresolved until individual abilities are named. |
| Non-Lina drafted spells | `reddit-1lhio6i-lina-slow-burn-scope` | List each tested spell and preserve the spell-owner comparison. |
| Drafted ultimate abilities | `reddit-1lhio6i-slardar-innate-scaling` | Enumerate the exact ultimate abilities tested. |
| Drafted ultimate abilities | `reddit-1lhio6i-pudge-innate-scaling` | Enumerate the exact ultimate abilities tested. |
| Ability slot reordering | `reddit-1qkz7db-earthshaker-innate-disabled` | Treat as a draft UI/state condition, not an ability or innate; document a reproduction sequence. |
| Unspecified attack-interaction abilities | `reddit-1yhie2f-luna-moon-glaives-infinite-attacks` | Identify each ability in the reported recursive attack chain. |
| Other castable abilities | `reddit-1yhie2f-huskar-nothl-projection-cast-lock` | List each cast attempted during Nothl Projection and record cast acceptance separately from effect resolution. |
| Other web sources | `reddit-1yhie2f-broodmother-web-movement-speed` | Name each web provider and record owner, team, and overlap behavior. |

## Unknown entities

| Report label | Claim ID | Next evidence needed |
|---|---|---|
| Poison Sting passive | `reddit-1s5xflj-venomancer-wards-poison-sting` | Establish whether this is Venomancer's innate, a passive ability, or a modifier. |
| Primal Companion | `reddit-1s5xflj-brewmaster-primal-companion` | Identify the entity type and whether it creates a controlled unit or changes an existing unit. |
| Poison Sting innate | `reddit-1pdpjdo-venom-wards-fiends-grip` | Confirm canonical owner and whether the effect is the same Poison Sting claim above. |
| Fist of Death buff | `reddit-1qbcbyd-largo-targeted-buff-transfer` | Identify the source ability/modifier and exact recipient semantics. |
| Flying vision effect | `reddit-1yhie2f-visage-silent-as-grave-vision` | Keep unresolved until the reported vision source and intended vision type are identified. |
| Dark Portrait illusion buff | `reddit-1yhie2f-largo-encore-grimstroke-dark-portrait` | Identify the exact modifier copied by Encore; do not assume the ability name is the buff identity. |

## Upgrade entities

| Report label | Claim ID | Next evidence needed |
|---|---|---|
| Aghanim's Scepter | `reddit-1pdpjdo-venom-wards-fiends-grip` | Add or identify an upgrade catalog before mapping this standalone item reference. |
| Aghanim's Shard upgrade | `reddit-1yhie2f-antimage-counterspell-shard-fix` | Add or identify an upgrade catalog and bind the report to the exact Shard-granted variant. |

## Named abilities

| Report label | Claim ID | Next evidence needed |
|---|---|---|
| Encore | `reddit-1yhie2f-largo-encore-grimstroke-dark-portrait` | Confirm the canonical ability name and add its reviewed ability record before mapping. |
| Dark Portrait | `reddit-1yhie2f-largo-encore-grimstroke-dark-portrait` | Confirm the canonical ability key and whether it is represented in the Ability Draft pool or only as an upgrade variant. |

## Promotion checklist

A reference can move from unresolved to mapped only when all of the following hold:

1. Its entity type is known and compatible with the target catalog: `hero_model → hero_meta`, `ability → ability_tags/mechanic_facts`, or `innate_or_facet → mechanic_facts`.
2. The canonical key exists in that catalog and the crosswalk audit confirms the exact entity-type/catalog match.
3. The mapping does not resolve an entire broad group to one representative ability.
4. The linked report remains `needs_reproduction` until the behavior itself has patch-scoped evidence.

Upgrade, ability-group, unit, and unknown references remain unresolved until the project has a suitable canonical catalog or a more precise entity identity.

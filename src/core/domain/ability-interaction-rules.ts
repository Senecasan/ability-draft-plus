import type { AbilityInteractionRule } from './ability-interaction-engine'

/**
 * Patch-reviewed pair interactions. Add facts here only after verifying the
 * event source, target condition, Ability Draft unlock and important exclusions.
 */
export const ABILITY_INTERACTION_RULES: readonly AbilityInteractionRule[] = [
  {
    id: 'batrider-sticky-napalm-owner-damage-events',
    reactorAbilityNames: ['batrider_sticky_napalm'],
    interactionNameKey: 'tooltip.abilityInteractions.names.stickyNapalm',
    reason: 'tooltip.abilityInteractions.stickyNapalm',
    sourceTrigger: 'damage_dealt',
    sourceDamageAttribution: 'ability_owner',
    sourceDamageMechanisms: ['direct', 'periodic', 'attack_modifier', 'conditional'],
    excludedDamageProperties: ['hp_removal', 'no_reflection', 'item_source'],
    sourceTargetTeams: ['enemy'],
    targetDebuffRequired: true,
    targetStatusIdsRequired: ['sticky_napalm'],
    procDamagePerStackByLevel: [6, 12, 18, 24],
    maxStacks: 10,
    verifiedPatch: '7.42a',
    evidence:
      'https://liquipedia.net/dota2/Batrider and https://liquipedia.net/dota2/Damage_Instance — Sticky Napalm adds proc damage for damage instances sourced from Batrider, including spell damage, on enemies carrying the debuff. It excludes controlled-unit damage, no-reflection events, HP removal and named item sources. 7.42 values: 6/12/18/24 proc damage per stack, up to 10 stacks.',
  },
  {
    id: 'jakiro-liquid-frost-owner-damage-events',
    reactorAbilityNames: ['jakiro_macropyre'],
    interactionNameKey: 'tooltip.abilityInteractions.names.liquidFrost',
    reason: 'tooltip.abilityInteractions.liquidFrost',
    sourceTrigger: 'damage_dealt',
    sourceDamageAttribution: 'ability_owner',
    sourceDamageMechanisms: ['direct', 'periodic', 'attack_modifier', 'conditional'],
    excludedDamageProperties: ['hp_removal', 'no_reflection', 'item_source'],
    sourceTargetTeams: ['enemy'],
    targetDebuffRequired: true,
    targetStatusIdsRequired: ['liquid_frost'],
    requiredAbilities: ['jakiro_liquid_fire'],
    requiredUpgrade: 'shard',
    procDamagePerEventByLevel: [15, 20, 25, 30],
    verifiedPatch: '7.42a',
    evidence:
      'https://liquipedia.net/dota2/Jakiro and https://liquipedia.net/dota2/Ability_Draft — Liquid Frost reacts to damage instances sourced from Jakiro on an enemy affected by its debuff; controlled-unit damage, no-reflection events, HP removal and named item sources are excluded. Ability Draft lists Liquid Frost as bound to Macropyre; the Shard unlock remains conditional.',
  },
]

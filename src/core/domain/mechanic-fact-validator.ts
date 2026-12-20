import {
  MECHANIC_ABILITY_DRAFT_AVAILABILITY,
  MECHANIC_EFFECT_KINDS,
  MECHANIC_EVENT_TYPES,
  MECHANIC_EVIDENCE_CONFIDENCE,
  MECHANIC_EVIDENCE_SOURCE_TYPES,
  MECHANIC_EVIDENCE_STATES,
  MECHANIC_FACT_SCHEMA_VERSION,
  MECHANIC_RELATIONSHIP_KINDS,
  MECHANIC_SOURCE_ATTRIBUTIONS,
  MECHANIC_SOURCE_KINDS,
  MECHANIC_TARGET_SCOPES,
  MECHANIC_TARGET_TEAMS,
  MECHANIC_UNIT_OWNERSHIPS,
  MECHANIC_UNIT_TYPES,
  type MechanicFactDataset,
  type MechanicFactValidationIssue,
  type MechanicFactValidationResult,
} from './mechanic-fact-model'
import { ABILITY_STATUS_TYPES } from './ability-effect-model'
import { ABILITY_MECHANIC_RESOURCE_OPERATIONS } from './innate-ability-mechanics'

type UnknownRecord = Record<string, unknown>

const enumSets = {
  sourceKinds: new Set<string>(MECHANIC_SOURCE_KINDS),
  eventTypes: new Set<string>(MECHANIC_EVENT_TYPES),
  effectKinds: new Set<string>(MECHANIC_EFFECT_KINDS),
  sourceAttributions: new Set<string>(MECHANIC_SOURCE_ATTRIBUTIONS),
  targetTeams: new Set<string>(MECHANIC_TARGET_TEAMS),
  targetScopes: new Set<string>(MECHANIC_TARGET_SCOPES),
  ownerships: new Set<string>(MECHANIC_UNIT_OWNERSHIPS),
  unitTypes: new Set<string>(MECHANIC_UNIT_TYPES),
  relationships: new Set<string>(MECHANIC_RELATIONSHIP_KINDS),
  evidenceStates: new Set<string>(MECHANIC_EVIDENCE_STATES),
  confidence: new Set<string>(MECHANIC_EVIDENCE_CONFIDENCE),
  evidenceSources: new Set<string>(MECHANIC_EVIDENCE_SOURCE_TYPES),
  availability: new Set<string>(MECHANIC_ABILITY_DRAFT_AVAILABILITY),
  resourceOperations: new Set<string>(ABILITY_MECHANIC_RESOURCE_OPERATIONS),
  statusTypes: new Set<string>(ABILITY_STATUS_TYPES),
  dispelClasses: new Set<string>(['basic', 'strong', 'death_only', 'undispellable', 'unknown']),
  debuffImmunity: new Set<string>([
    'blocked',
    'pierces',
    'partially_pierces',
    'not_applicable',
    'unknown',
  ]),
  statusStacking: new Set<string>([
    'additive',
    'refresh',
    'strongest',
    'independent',
    'unique_source',
    'unknown',
  ]),
  statusMagnitudeUnits: new Set<string>([
    'percent',
    'flat',
    'seconds',
    'units',
    'units_per_second',
    'damage_per_second',
    'health_per_second',
    'mana_per_second',
    'damage_absorbed',
    'mana',
    'health',
    'stacks',
  ]),
  statusMagnitudeOperations: new Set<string>([
    'add',
    'multiply',
    'set_base',
    'set_absolute',
    'subtract',
  ]),
}

function addError(issues: MechanicFactValidationIssue[], path: string, message: string): void {
  issues.push({ path, severity: 'error', message })
}

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function includes(set: ReadonlySet<string>, value: unknown): value is string {
  return typeof value === 'string' && set.has(value)
}

function validateCondition(
  value: unknown,
  path: string,
  issues: MechanicFactValidationIssue[],
): void {
  if (!isRecord(value) || !isNonEmptyString(value.kind)) {
    issues.push({ path, severity: 'error', message: 'Condition must be an object with a kind.' })
    return
  }

  switch (value.kind) {
    case 'ability':
      if (!isNonEmptyString(value.abilityName)) {
        addError(issues, `${path}.abilityName`, 'Ability name is required.')
      }
      if (!['required', 'excluded', 'unknown'].includes(String(value.state))) {
        addError(issues, `${path}.state`, 'Invalid condition state.')
      }
      return
    case 'hero_model':
    case 'target_hero_model':
      if (!isNonEmptyString(value.heroName)) {
        addError(issues, `${path}.heroName`, 'Hero model name is required.')
      }
      if (!['required', 'excluded', 'unknown'].includes(String(value.state))) {
        addError(issues, `${path}.state`, 'Invalid condition state.')
      }
      return
    case 'talent':
      if (!isNonEmptyString(value.talentName)) {
        addError(issues, `${path}.talentName`, 'Talent name is required.')
      }
      if (!['required', 'excluded', 'unknown'].includes(String(value.state))) {
        addError(issues, `${path}.state`, 'Invalid condition state.')
      }
      return
    case 'upgrade':
      if (!['shard', 'scepter'].includes(String(value.upgrade))) {
        addError(issues, `${path}.upgrade`, 'Upgrade must be shard or scepter.')
      }
      if (!['required', 'excluded', 'unknown'].includes(String(value.state))) {
        addError(issues, `${path}.state`, 'Invalid condition state.')
      }
      return
    case 'status':
      if (!isNonEmptyString(value.statusId)) {
        addError(issues, `${path}.statusId`, 'Status ID is required.')
      }
      if (!['present', 'absent', 'unknown'].includes(String(value.state))) {
        addError(issues, `${path}.state`, 'Invalid status condition state.')
      }
      if (!['source', 'target', 'owner', 'unknown'].includes(String(value.subject))) {
        addError(issues, `${path}.subject`, 'Invalid status subject.')
      }
      return
    case 'stack_threshold':
      if (!['source', 'target', 'owner'].includes(String(value.subject))) {
        addError(issues, `${path}.subject`, 'Invalid stack subject.')
      }
      if (
        !['gt', 'gte', 'lt', 'lte'].includes(String(value.comparator)) ||
        !isFiniteNumber(value.value) ||
        value.value < 0
      ) {
        addError(issues, path, 'Stack threshold requires a comparator and finite value.')
      }
      return
    case 'health_threshold':
      if (!['source', 'target', 'owner'].includes(String(value.subject))) {
        addError(issues, `${path}.subject`, 'Invalid health subject.')
      }
      if (
        !['gt', 'gte', 'lt', 'lte'].includes(String(value.comparator)) ||
        !isFiniteNumber(value.valuePercent) ||
        value.valuePercent < 0 ||
        value.valuePercent > 100
      ) {
        addError(issues, path, 'Health threshold must be between 0 and 100 percent.')
      }
      return
    case 'target_property':
      if (
        ![
          'is_hero',
          'is_building',
          'is_illusion',
          'is_magic_immune',
          'is_invulnerable',
          'is_visible',
        ].includes(String(value.property)) ||
        typeof value.expected !== 'boolean'
      ) {
        issues.push({ path, severity: 'error', message: 'Target property condition is malformed.' })
      }
      return
    case 'timing':
      if (!['before', 'during', 'after'].includes(String(value.relation))) {
        addError(issues, `${path}.relation`, 'Invalid timing relation.')
      }
      if (!includes(enumSets.eventTypes, value.event)) {
        addError(issues, `${path}.event`, 'Unknown timing event.')
      }
      if (
        value.withinSeconds !== undefined &&
        (!isFiniteNumber(value.withinSeconds) || value.withinSeconds < 0)
      ) {
        addError(issues, `${path}.withinSeconds`, 'Timing window must be a non-negative number.')
      }
      return
    default:
      addError(issues, `${path}.kind`, `Unknown condition kind: ${String(value.kind)}.`)
  }
}

function validateTarget(value: unknown, path: string, issues: MechanicFactValidationIssue[]): void {
  if (!isRecord(value)) {
    issues.push({ path, severity: 'error', message: 'Target selector must be an object.' })
    return
  }
  if (value.team !== undefined && !includes(enumSets.targetTeams, value.team)) {
    addError(issues, `${path}.team`, 'Unknown target team.')
  }
  if (value.scope !== undefined && !includes(enumSets.targetScopes, value.scope)) {
    addError(issues, `${path}.scope`, 'Unknown target scope.')
  }
  if (value.ownership !== undefined && !includes(enumSets.ownerships, value.ownership)) {
    addError(issues, `${path}.ownership`, 'Unknown unit ownership.')
  }
  if (value.unitTypes !== undefined) {
    if (!Array.isArray(value.unitTypes)) {
      addError(issues, `${path}.unitTypes`, 'unitTypes must be an array.')
    } else {
      value.unitTypes.forEach((unitType, index) => {
        if (!includes(enumSets.unitTypes, unitType)) {
          addError(issues, `${path}.unitTypes[${index}]`, 'Unknown unit type.')
        }
      })
    }
  }
  if (value.copySources !== undefined) {
    const allowedCopySources = [
      'caster',
      'target',
      'ally_heroes',
      'enemy_heroes',
      'enemy_heroes_crossing_wall',
    ]
    if (!Array.isArray(value.copySources) || value.copySources.length === 0) {
      addError(issues, `${path}.copySources`, 'copySources must be a non-empty array.')
    } else {
      value.copySources.forEach((copySource, index) => {
        if (typeof copySource !== 'string' || !allowedCopySources.includes(copySource)) {
          addError(issues, `${path}.copySources[${index}]`, 'Unknown illusion copy source.')
        }
      })
    }
  }
  for (const key of ['heroOnly', 'buildingOnly'] as const) {
    if (value[key] !== undefined && typeof value[key] !== 'boolean') {
      addError(issues, `${path}.${key}`, `${key} must be boolean.`)
    }
  }
}

function validateDamageDescriptor(
  value: unknown,
  path: string,
  issues: MechanicFactValidationIssue[],
): void {
  if (
    !isRecord(value) ||
    !['physical', 'magical', 'pure'].includes(String(value.type)) ||
    !['direct', 'periodic', 'summon', 'attack_modifier', 'conditional'].includes(
      String(value.mechanism),
    ) ||
    !['ability_owner', 'controlled_unit', 'environment', 'target', 'unknown'].includes(
      String(value.attribution),
    ) ||
    (value.targetTeam !== undefined &&
      !['ally', 'enemy', 'ally_or_enemy'].includes(String(value.targetTeam)))
  ) {
    addError(issues, path, 'Damage descriptor is incomplete or invalid.')
    return
  }
  if (value.properties !== undefined) {
    if (!isRecord(value.properties)) {
      addError(issues, `${path}.properties`, 'Damage event properties must be an object.')
    } else {
      for (const [key, propertyValue] of Object.entries(value.properties)) {
        if (!['hp_removal', 'no_reflection', 'item_source'].includes(key)) {
          addError(issues, `${path}.properties.${key}`, 'Unknown damage event property.')
        } else if (typeof propertyValue !== 'boolean') {
          addError(
            issues,
            `${path}.properties.${key}`,
            'Damage event property values must be boolean.',
          )
        }
      }
    }
  }
}

function validateEventCounters(
  value: unknown,
  path: string,
  issues: MechanicFactValidationIssue[],
): void {
  if (!Array.isArray(value)) {
    addError(issues, path, 'eventCounters must be an array.')
    return
  }
  value.forEach((counter, counterIndex) => {
    const counterPath = `${path}[${counterIndex}]`
    if (!isRecord(counter)) {
      addError(issues, counterPath, 'Event counter must be an object.')
      return
    }
    if (!Array.isArray(counter.events) || counter.events.length === 0) {
      addError(issues, `${counterPath}.events`, 'Event counter requires at least one event source.')
    } else {
      counter.events.forEach((event, eventIndex) => {
        const eventPath = `${counterPath}.events[${eventIndex}]`
        if (!isRecord(event) || !includes(enumSets.eventTypes, event.event)) {
          addError(issues, `${eventPath}.event`, 'Event counter source must use a supported event.')
          return
        }
        if (
          event.sourceAttribution !== undefined &&
          !includes(enumSets.sourceAttributions, event.sourceAttribution)
        ) {
          addError(
            issues,
            `${eventPath}.sourceAttribution`,
            'Invalid event-counter source attribution.',
          )
        }
        if (
          event.countedMissReasons !== undefined &&
          (!Array.isArray(event.countedMissReasons) ||
            !event.countedMissReasons.every((reason: unknown) =>
              ['evasion', 'blind', 'uphill_disadvantage'].includes(String(reason)),
            ))
        ) {
          addError(
            issues,
            `${eventPath}.countedMissReasons`,
            'countedMissReasons must contain only reviewed incoming-attack miss causes.',
          )
        }
        if (
          Array.isArray(event.countedMissReasons) &&
          event.countedMissReasons.length > 0 &&
          event.event !== 'incoming_attack_counted'
        ) {
          addError(
            issues,
            `${eventPath}.countedMissReasons`,
            'countedMissReasons is only valid for incoming_attack_counted events.',
          )
        }
        if (
          event.requiredUpgrade !== undefined &&
          !['shard', 'scepter'].includes(String(event.requiredUpgrade))
        ) {
          addError(
            issues,
            `${eventPath}.requiredUpgrade`,
            'requiredUpgrade must be shard or scepter.',
          )
        }
      })
    }
    if (
      counter.requiredCountByLevel !== undefined &&
      (!Array.isArray(counter.requiredCountByLevel) ||
        !counter.requiredCountByLevel.every(
          (count: unknown) => Number.isInteger(count) && (count as number) > 0,
        ))
    ) {
      addError(
        issues,
        `${counterPath}.requiredCountByLevel`,
        'Event counter thresholds must be positive integers.',
      )
    }
    if (
      counter.resetsAfterTrigger !== undefined &&
      typeof counter.resetsAfterTrigger !== 'boolean'
    ) {
      addError(issues, `${counterPath}.resetsAfterTrigger`, 'resetsAfterTrigger must be boolean.')
    }
  })
}

function validateDamageEventFilter(
  value: unknown,
  path: string,
  issues: MechanicFactValidationIssue[],
): void {
  if (!isRecord(value)) {
    addError(issues, path, 'Damage event filter must be an object.')
    return
  }
  if (
    !['ability_owner', 'controlled_unit', 'environment'].includes(String(value.sourceAttribution))
  ) {
    addError(
      issues,
      `${path}.sourceAttribution`,
      'Damage event filter requires a known attribution.',
    )
  }
  if (
    !Array.isArray(value.damageMechanisms) ||
    value.damageMechanisms.length === 0 ||
    !value.damageMechanisms.every((mechanism) =>
      ['direct', 'periodic', 'summon', 'attack_modifier', 'conditional'].includes(
        String(mechanism),
      ),
    )
  ) {
    addError(
      issues,
      `${path}.damageMechanisms`,
      'At least one supported damage mechanism is required.',
    )
  }
  if (
    !Array.isArray(value.targetTeams) ||
    value.targetTeams.length === 0 ||
    !value.targetTeams.every((team) => ['ally', 'enemy', 'ally_or_enemy'].includes(String(team)))
  ) {
    addError(issues, `${path}.targetTeams`, 'At least one supported target team is required.')
  }
  for (const key of [
    'requiredTargetStatusIds',
    'requiredDraftedAbilityNames',
    'excludedSourceAbilityNames',
  ] as const) {
    const field = value[key]
    if (field !== undefined && (!Array.isArray(field) || !field.every(isNonEmptyString))) {
      addError(issues, `${path}.${key}`, `${key} must contain non-empty strings.`)
    }
  }
  if (value.excludedDamageProperties !== undefined) {
    if (
      !Array.isArray(value.excludedDamageProperties) ||
      !value.excludedDamageProperties.every((property) =>
        ['hp_removal', 'no_reflection', 'item_source'].includes(String(property)),
      )
    ) {
      addError(issues, `${path}.excludedDamageProperties`, 'Unknown damage event exclusion.')
    }
  }
}

function validateFact(value: unknown, index: number, issues: MechanicFactValidationIssue[]): void {
  const path = `facts[${index}]`
  if (!isRecord(value)) {
    issues.push({ path, severity: 'error', message: 'Fact must be an object.' })
    return
  }

  if (!isNonEmptyString(value.id)) {
    addError(issues, `${path}.id`, 'Fact ID is required.')
  }

  const source = value.source
  if (!isRecord(source)) {
    addError(issues, `${path}.source`, 'Source identity is required.')
  } else {
    if (!includes(enumSets.sourceKinds, source.kind)) {
      addError(issues, `${path}.source.kind`, 'Unknown source kind.')
    }
    if (!isNonEmptyString(source.name)) {
      addError(issues, `${path}.source.name`, 'Source name is required.')
    }
    for (const key of ['heroName', 'variantId'] as const) {
      if (source[key] !== undefined && !isNonEmptyString(source[key])) {
        addError(issues, `${path}.source.${key}`, `${key} must be a non-empty string.`)
      }
    }
    if (
      (source.kind === 'hero_innate' || source.kind === 'hero_model_adaptation') &&
      !isNonEmptyString(source.heroName)
    ) {
      addError(issues, `${path}.source.heroName`, 'heroName is required for hero-model facts.')
    }
  }

  if (!isRecord(value.patch) || !isNonEmptyString(value.patch.verifiedFrom)) {
    addError(issues, `${path}.patch`, 'patch.verifiedFrom is required.')
  } else if (
    value.patch.verifiedThrough !== undefined &&
    !isNonEmptyString(value.patch.verifiedThrough)
  ) {
    addError(
      issues,
      `${path}.patch.verifiedThrough`,
      'verifiedThrough must be a non-empty patch string.',
    )
  }

  if (!includes(enumSets.availability, value.abilityDraftAvailability)) {
    addError(issues, `${path}.abilityDraftAvailability`, 'Invalid Ability Draft availability.')
  }

  if (!isRecord(value.trigger) || !includes(enumSets.eventTypes, value.trigger.event)) {
    addError(issues, `${path}.trigger`, 'A supported trigger event is required.')
  } else if (
    value.trigger.sourceAttribution !== undefined &&
    !includes(enumSets.sourceAttributions, value.trigger.sourceAttribution)
  ) {
    addError(issues, `${path}.trigger.sourceAttribution`, 'Invalid event source attribution.')
  }

  if (isRecord(value.trigger)) {
    if (value.trigger.damage !== undefined) {
      validateDamageDescriptor(value.trigger.damage, `${path}.trigger.damage`, issues)
    }
    if (value.trigger.damageEventFilter !== undefined) {
      validateDamageEventFilter(
        value.trigger.damageEventFilter,
        `${path}.trigger.damageEventFilter`,
        issues,
      )
    }
    if (value.trigger.eventCounters !== undefined) {
      validateEventCounters(value.trigger.eventCounters, `${path}.trigger.eventCounters`, issues)
    }
    for (const key of ['damageTickIntervalSeconds', 'damageTickFirstIntervalSeconds'] as const) {
      const field = value.trigger[key]
      if (field !== undefined && (!isFiniteNumber(field) || field <= 0)) {
        addError(issues, `${path}.trigger.${key}`, `${key} must be a positive finite number.`)
      }
    }
    if (
      value.trigger.damageTickCountByLevel !== undefined &&
      (!Array.isArray(value.trigger.damageTickCountByLevel) ||
        !value.trigger.damageTickCountByLevel.every(
          (count: unknown) => Number.isInteger(count) && (count as number) >= 0,
        ))
    ) {
      addError(
        issues,
        `${path}.trigger.damageTickCountByLevel`,
        'Damage tick counts must be non-negative integers.',
      )
    }
    if (
      value.trigger.triggersOnCastEffect !== undefined &&
      typeof value.trigger.triggersOnCastEffect !== 'boolean'
    ) {
      addError(
        issues,
        `${path}.trigger.triggersOnCastEffect`,
        'triggersOnCastEffect must be boolean.',
      )
    }
  }

  if (value.target !== undefined) validateTarget(value.target, `${path}.target`, issues)

  let effectsCount = 0
  if (!Array.isArray(value.effects)) {
    addError(issues, `${path}.effects`, 'effects must be an array.')
  } else {
    effectsCount = value.effects.length
    value.effects.forEach((effect, effectIndex) => {
      const effectPath = `${path}.effects[${effectIndex}]`
      if (!isRecord(effect)) {
        addError(issues, effectPath, 'Effect must be an object.')
        return
      }
      if (!includes(enumSets.effectKinds, effect.kind)) {
        addError(issues, `${effectPath}.kind`, 'Unknown effect kind.')
      }
      if (effect.target !== undefined) validateTarget(effect.target, `${effectPath}.target`, issues)
      if (effect.kind === 'status') {
        if (!isRecord(effect.status)) {
          addError(issues, `${effectPath}.status`, 'Status effect requires a status fact.')
        } else {
          if (
            !isNonEmptyString(effect.status.id) ||
            !includes(enumSets.statusTypes, effect.status.type)
          ) {
            addError(
              issues,
              `${effectPath}.status`,
              'Status ID and known status type are required.',
            )
          }
          if (!['buff', 'debuff', 'neutral'].includes(String(effect.status.disposition))) {
            addError(issues, `${effectPath}.status.disposition`, 'Invalid status disposition.')
          }
          if (
            effect.status.dispel !== undefined &&
            !includes(enumSets.dispelClasses, effect.status.dispel)
          ) {
            addError(issues, `${effectPath}.status.dispel`, 'Invalid dispel class.')
          }
          if (
            effect.status.debuffImmunity !== undefined &&
            !includes(enumSets.debuffImmunity, effect.status.debuffImmunity)
          ) {
            addError(
              issues,
              `${effectPath}.status.debuffImmunity`,
              'Invalid debuff immunity interaction.',
            )
          }
          if (
            effect.status.stacking !== undefined &&
            !includes(enumSets.statusStacking, effect.status.stacking)
          ) {
            addError(issues, `${effectPath}.status.stacking`, 'Invalid status stacking behavior.')
          }
          if (
            effect.status.statusResistanceAffectsDuration !== undefined &&
            typeof effect.status.statusResistanceAffectsDuration !== 'boolean'
          ) {
            addError(
              issues,
              `${effectPath}.status.statusResistanceAffectsDuration`,
              'statusResistanceAffectsDuration must be boolean.',
            )
          }
          if (
            effect.status.targetTeam !== undefined &&
            !['ally', 'enemy', 'ally_or_enemy'].includes(String(effect.status.targetTeam))
          ) {
            addError(issues, `${effectPath}.status.targetTeam`, 'Invalid status target team.')
          }
          if (
            effect.status.targetScope !== undefined &&
            ![
              'self',
              'primary_target',
              'allies_in_area',
              'enemies_in_area',
              'units_in_area',
              'controlled_units',
              'created_units',
              'units_in_path',
              'buildings',
            ].includes(String(effect.status.targetScope))
          ) {
            addError(issues, `${effectPath}.status.targetScope`, 'Invalid status target scope.')
          }
          if (
            effect.status.durationSecondsByLevel !== undefined &&
            (!Array.isArray(effect.status.durationSecondsByLevel) ||
              !effect.status.durationSecondsByLevel.every(
                (duration: unknown) => isFiniteNumber(duration) && duration >= 0,
              ))
          ) {
            addError(
              issues,
              `${effectPath}.status.durationSecondsByLevel`,
              'Status durations must be non-negative finite numbers.',
            )
          }
          if (effect.status.magnitude !== undefined) {
            const magnitude = effect.status.magnitude
            if (
              !isRecord(magnitude) ||
              !includes(enumSets.statusMagnitudeUnits, magnitude.unit) ||
              !includes(enumSets.statusMagnitudeOperations, magnitude.operation)
            ) {
              addError(
                issues,
                `${effectPath}.status.magnitude`,
                'Status magnitude requires a supported unit and operation.',
              )
            } else {
              if (
                magnitude.valuesByLevel !== undefined &&
                (!Array.isArray(magnitude.valuesByLevel) ||
                  !magnitude.valuesByLevel.every(isFiniteNumber))
              ) {
                addError(
                  issues,
                  `${effectPath}.status.magnitude.valuesByLevel`,
                  'Status magnitude values must be finite numbers.',
                )
              }
              if (magnitude.perStack !== undefined && typeof magnitude.perStack !== 'boolean') {
                addError(
                  issues,
                  `${effectPath}.status.magnitude.perStack`,
                  'perStack must be boolean.',
                )
              }
              if (
                magnitude.maximumStacks !== undefined &&
                (!isFiniteNumber(magnitude.maximumStacks) ||
                  !Number.isInteger(magnitude.maximumStacks) ||
                  magnitude.maximumStacks < 1)
              ) {
                addError(
                  issues,
                  `${effectPath}.status.magnitude.maximumStacks`,
                  'maximumStacks must be a positive integer.',
                )
              }
            }
          }
          if (effect.status.conditions !== undefined) {
            if (!Array.isArray(effect.status.conditions)) {
              addError(
                issues,
                `${effectPath}.status.conditions`,
                'Status conditions must be an array.',
              )
            } else {
              effect.status.conditions.forEach((condition: unknown, conditionIndex: number) => {
                const conditionPath = `${effectPath}.status.conditions[${conditionIndex}]`
                if (!isRecord(condition)) {
                  addError(issues, conditionPath, 'Status condition must be an object.')
                } else if (condition.kind === 'alt_cast') {
                  if (!['enabled', 'disabled'].includes(String(condition.state))) {
                    addError(issues, `${conditionPath}.state`, 'Invalid alternate-cast state.')
                  }
                  if (!isNonEmptyString(condition.descriptionKey)) {
                    addError(
                      issues,
                      `${conditionPath}.descriptionKey`,
                      'Alternate-cast condition requires a description key.',
                    )
                  }
                } else if (condition.kind === 'talent') {
                  if (
                    !isNonEmptyString(condition.talentName) ||
                    !isNonEmptyString(condition.descriptionKey)
                  ) {
                    addError(
                      issues,
                      conditionPath,
                      'Talent condition requires a talent name and description key.',
                    )
                  }
                } else {
                  addError(issues, `${conditionPath}.kind`, 'Unknown status condition kind.')
                }
              })
            }
          }
        }
      }
      if (effect.kind === 'damage') {
        if (effect.damage === undefined) {
          addError(issues, `${effectPath}.damage`, 'Damage effect requires a damage descriptor.')
        } else {
          validateDamageDescriptor(effect.damage, `${effectPath}.damage`, issues)
        }
      }
      if (effect.transformation !== undefined) {
        if (
          effect.kind !== 'transformation' ||
          !isRecord(effect.transformation) ||
          !isNonEmptyString(effect.transformation.id) ||
          !['enabled', 'disabled'].includes(String(effect.transformation.state))
        ) {
          addError(
            issues,
            `${effectPath}.transformation`,
            'Transformation effect requires a supported ID and enabled/disabled state.',
          )
        }
      }
      if (effect.kind === 'dispel') {
        if (
          !isRecord(effect.dispel) ||
          !['basic', 'strong', 'unknown'].includes(String(effect.dispel.strength))
        ) {
          addError(issues, `${effectPath}.dispel`, 'Dispel effect requires a supported strength.')
        }
      } else if (effect.dispel !== undefined) {
        addError(issues, `${effectPath}.dispel`, 'Only a dispel effect may define dispel strength.')
      }
      if (effect.kind === 'unit_creation') {
        if (
          !isRecord(effect.unitCreation) ||
          !includes(enumSets.unitTypes, effect.unitCreation.unitType)
        ) {
          addError(
            issues,
            `${effectPath}.unitCreation`,
            'Unit creation requires a supported unitType.',
          )
        } else {
          if (
            effect.unitCreation.ownership !== undefined &&
            !includes(enumSets.ownerships, effect.unitCreation.ownership)
          ) {
            addError(
              issues,
              `${effectPath}.unitCreation.ownership`,
              'Invalid created-unit ownership.',
            )
          }
          if (
            effect.unitCreation.copySource !== undefined &&
            ![
              'caster',
              'target',
              'ally_heroes',
              'enemy_heroes',
              'enemy_heroes_crossing_wall',
              'unknown',
            ].includes(String(effect.unitCreation.copySource))
          ) {
            addError(
              issues,
              `${effectPath}.unitCreation.copySource`,
              'Invalid illusion copy source.',
            )
          }
          if (
            effect.unitCreation.strong !== undefined &&
            typeof effect.unitCreation.strong !== 'boolean'
          ) {
            addError(issues, `${effectPath}.unitCreation.strong`, 'strong must be boolean.')
          }
        }
      }
      if (effect.magnitude !== undefined) {
        if (
          !isRecord(effect.magnitude) ||
          ![
            'flat',
            'percent',
            'seconds',
            'units',
            'units_per_second',
            'damage',
            'damage_per_second',
            'attacks',
            'charges',
            'mana',
            'health',
            'stacks',
            'none',
          ].includes(String(effect.magnitude.unit)) ||
          !['add', 'multiply', 'set', 'cap', 'refresh', 'reset'].includes(
            String(effect.magnitude.operation),
          )
        ) {
          addError(issues, `${effectPath}.magnitude`, 'Magnitude unit and operation are required.')
        } else if (
          effect.magnitude.valuesByLevel !== undefined &&
          (!Array.isArray(effect.magnitude.valuesByLevel) ||
            !effect.magnitude.valuesByLevel.every(isFiniteNumber))
        ) {
          addError(
            issues,
            `${effectPath}.magnitude.valuesByLevel`,
            'Magnitude values must be finite numbers.',
          )
        }
        if (isRecord(effect.magnitude)) {
          for (const bound of ['minimum', 'maximum'] as const) {
            if (effect.magnitude[bound] !== undefined && !isFiniteNumber(effect.magnitude[bound])) {
              addError(
                issues,
                `${effectPath}.magnitude.${bound}`,
                `${bound} must be a finite number.`,
              )
            }
          }
          if (
            isFiniteNumber(effect.magnitude.minimum) &&
            isFiniteNumber(effect.magnitude.maximum) &&
            effect.magnitude.minimum > effect.magnitude.maximum
          ) {
            addError(issues, `${effectPath}.magnitude`, 'Magnitude minimum cannot exceed maximum.')
          }
          if (
            effect.magnitude.perStack !== undefined &&
            typeof effect.magnitude.perStack !== 'boolean'
          ) {
            addError(issues, `${effectPath}.magnitude.perStack`, 'perStack must be boolean.')
          }
          if (
            effect.magnitude.maximumStacks !== undefined &&
            (!isFiniteNumber(effect.magnitude.maximumStacks) ||
              !Number.isInteger(effect.magnitude.maximumStacks) ||
              effect.magnitude.maximumStacks < 1)
          ) {
            addError(
              issues,
              `${effectPath}.magnitude.maximumStacks`,
              'maximumStacks must be a positive integer.',
            )
          }
        }
      }
      for (const key of ['abilityName', 'resourceName', 'notes'] as const) {
        if (effect[key] !== undefined && !isNonEmptyString(effect[key])) {
          addError(issues, `${effectPath}.${key}`, `${key} must be a non-empty string.`)
        }
      }
      if (effect.resourceOperation !== undefined) {
        if (!includes(enumSets.resourceOperations, effect.resourceOperation)) {
          addError(issues, `${effectPath}.resourceOperation`, 'Unknown resource operation.')
        }
        if (effect.kind !== 'resource_change') {
          addError(
            issues,
            `${effectPath}.resourceOperation`,
            'Resource operations are only valid on resource_change effects.',
          )
        }
        if (!isNonEmptyString(effect.resourceName)) {
          addError(
            issues,
            `${effectPath}.resourceName`,
            'A typed resource operation requires an exact resource name.',
          )
        }
      }
      if (effect.cooldownTargetAbilityNames !== undefined) {
        if (
          !Array.isArray(effect.cooldownTargetAbilityNames) ||
          !effect.cooldownTargetAbilityNames.every(isNonEmptyString)
        ) {
          addError(
            issues,
            `${effectPath}.cooldownTargetAbilityNames`,
            'Cooldown target ability names must be non-empty strings.',
          )
        }
      }
    })
  }

  const conditions = Array.isArray(value.conditions) ? value.conditions : []
  const conditionCount = conditions.length
  if (value.conditions !== undefined && !Array.isArray(value.conditions)) {
    addError(issues, `${path}.conditions`, 'conditions must be an array.')
  } else {
    conditions.forEach((condition: unknown, conditionIndex: number) =>
      validateCondition(condition, `${path}.conditions[${conditionIndex}]`, issues),
    )
  }
  const exclusions = Array.isArray(value.exclusions) ? value.exclusions : []
  if (value.exclusions !== undefined && !Array.isArray(value.exclusions)) {
    addError(issues, `${path}.exclusions`, 'exclusions must be an array.')
  } else {
    exclusions.forEach((condition: unknown, conditionIndex: number) =>
      validateCondition(condition, `${path}.exclusions[${conditionIndex}]`, issues),
    )
  }

  let relationshipCount = 0
  const relationships = Array.isArray(value.relationships) ? value.relationships : []
  if (value.relationships !== undefined && !Array.isArray(value.relationships)) {
    addError(issues, `${path}.relationships`, 'relationships must be an array.')
  } else {
    relationshipCount = relationships.length
    relationships.forEach((relationship: unknown, relationshipIndex: number) => {
      const relationshipPath = `${path}.relationships[${relationshipIndex}]`
      if (!isRecord(relationship) || !includes(enumSets.relationships, relationship.kind)) {
        addError(issues, relationshipPath, 'Relationship kind is required and must be supported.')
        return
      }
      if (
        !isNonEmptyString(relationship.targetFactId) &&
        !isNonEmptyString(relationship.targetAbilityName) &&
        !isNonEmptyString(relationship.targetStatusId) &&
        !isNonEmptyString(relationship.targetStatusType) &&
        !isNonEmptyString(relationship.targetStatusFamily)
      ) {
        addError(
          issues,
          relationshipPath,
          'Relationship must identify a target fact, ability, status ID, type, or family.',
        )
      }
      if (
        relationship.targetStatusId !== undefined &&
        !isNonEmptyString(relationship.targetStatusId)
      ) {
        addError(
          issues,
          `${relationshipPath}.targetStatusId`,
          'Target status ID must be non-empty.',
        )
      }
      if (
        relationship.targetStatusType !== undefined &&
        !includes(enumSets.statusTypes, relationship.targetStatusType)
      ) {
        addError(issues, `${relationshipPath}.targetStatusType`, 'Unknown target status type.')
      }
      if (
        relationship.targetStatusFamily !== undefined &&
        ![
          'crowd_control',
          'hard_disable',
          'movement_control',
          'attack_control',
          'cast_control',
          'passive_suppression',
          'damage_amplification',
          'defensive_buff',
          'offensive_buff',
          'mobility_buff',
          'sustain',
          'vision',
          'resource_control',
        ].includes(String(relationship.targetStatusFamily))
      ) {
        addError(issues, `${relationshipPath}.targetStatusFamily`, 'Unknown target status family.')
      }
      if (
        relationship.targetStatusDisposition !== undefined &&
        !['buff', 'debuff', 'neutral'].includes(String(relationship.targetStatusDisposition))
      ) {
        addError(
          issues,
          `${relationshipPath}.targetStatusDisposition`,
          'Invalid target status disposition.',
        )
      }
      if (
        relationship.targetStatusTeam !== undefined &&
        !['ally', 'enemy', 'ally_or_enemy'].includes(String(relationship.targetStatusTeam))
      ) {
        addError(issues, `${relationshipPath}.targetStatusTeam`, 'Invalid target status team.')
      }
      if (relationship.evidenceSourceUrls !== undefined) {
        if (
          !Array.isArray(relationship.evidenceSourceUrls) ||
          !relationship.evidenceSourceUrls.every(isNonEmptyString)
        ) {
          addError(
            issues,
            `${relationshipPath}.evidenceSourceUrls`,
            'Relationship evidence URLs must be non-empty strings.',
          )
        }
      }
      if (relationship.conditions !== undefined) {
        if (!Array.isArray(relationship.conditions)) {
          addError(
            issues,
            `${relationshipPath}.conditions`,
            'Relationship conditions must be an array.',
          )
        } else {
          relationship.conditions.forEach((condition: unknown, conditionIndex: number) =>
            validateCondition(
              condition,
              `${relationshipPath}.conditions[${conditionIndex}]`,
              issues,
            ),
          )
        }
      }
    })
  }

  if (value.notes !== undefined && !isNonEmptyString(value.notes)) {
    addError(issues, `${path}.notes`, 'notes must be a non-empty string when present.')
  }
  if (
    effectsCount === 0 &&
    relationshipCount === 0 &&
    conditionCount === 0 &&
    !isNonEmptyString(value.notes)
  ) {
    addError(issues, path, 'A fact must describe at least one effect, relationship, or condition.')
  }

  const evidence = value.evidence
  if (!isRecord(evidence)) {
    addError(issues, `${path}.evidence`, 'Evidence record is required.')
  } else {
    if (!includes(enumSets.evidenceStates, evidence.state)) {
      addError(issues, `${path}.evidence.state`, 'Invalid evidence state.')
    }
    if (!includes(enumSets.confidence, evidence.confidence)) {
      addError(issues, `${path}.evidence.confidence`, 'Invalid evidence confidence.')
    }
    for (const key of ['reviewer', 'reproductionId'] as const) {
      if (evidence[key] !== undefined && !isNonEmptyString(evidence[key])) {
        addError(issues, `${path}.evidence.${key}`, `${key} must be a non-empty string.`)
      }
    }
    if (!Array.isArray(evidence.sources) || evidence.sources.length === 0) {
      addError(issues, `${path}.evidence.sources`, 'At least one evidence source is required.')
    } else {
      evidence.sources.forEach((source, sourceIndex) => {
        const sourcePath = `${path}.evidence.sources[${sourceIndex}]`
        if (!isRecord(source) || !includes(enumSets.evidenceSources, source.sourceType)) {
          addError(issues, sourcePath, 'Evidence source type is required and must be supported.')
          return
        }
        if (source.url !== undefined && !isNonEmptyString(source.url)) {
          addError(issues, `${sourcePath}.url`, 'Evidence URL must be a non-empty string.')
        }
        if (source.reviewedAt !== undefined && !isNonEmptyString(source.reviewedAt)) {
          addError(
            issues,
            `${sourcePath}.reviewedAt`,
            'reviewedAt must be a non-empty date/string.',
          )
        }
      })
      if (
        evidence.state === 'verified' &&
        !evidence.sources.some(
          (source: unknown) =>
            isRecord(source) &&
            [
              'official_game_data',
              'official_patch_note',
              'secondary_reference',
              'reproduced_test',
            ].includes(String(source.sourceType)),
        )
      ) {
        addError(
          issues,
          `${path}.evidence.sources`,
          'Verified facts require an authoritative reference or reproduced test.',
        )
      }
    }
  }
}

export function validateMechanicFactDataset(value: unknown): MechanicFactValidationResult {
  const issues: MechanicFactValidationIssue[] = []
  if (!isRecord(value)) {
    return {
      valid: false,
      issues: [{ path: '$', severity: 'error', message: 'Dataset must be an object.' }],
    }
  }

  if (value.schemaVersion !== MECHANIC_FACT_SCHEMA_VERSION) {
    issues.push({
      path: '$.schemaVersion',
      severity: 'error',
      message: `Unsupported mechanic fact schema version: ${String(value.schemaVersion)}.`,
    })
  }

  if (value.generatedAt !== undefined && !isNonEmptyString(value.generatedAt)) {
    addError(issues, '$.generatedAt', 'generatedAt must be a non-empty date/string.')
  }

  if (!Array.isArray(value.facts)) {
    addError(issues, '$.facts', 'facts must be an array.')
  } else {
    const ids = new Set<string>()
    value.facts.forEach((fact, index) => {
      if (isRecord(fact) && isNonEmptyString(fact.id)) {
        if (ids.has(fact.id)) {
          addError(issues, `facts[${index}].id`, `Duplicate fact ID: ${fact.id}.`)
        }
        ids.add(fact.id)
      }
      validateFact(fact, index, issues)
    })
  }

  return {
    valid: !issues.some((issue) => issue.severity === 'error'),
    issues,
  }
}

export function isMechanicFactDataset(value: unknown): value is MechanicFactDataset {
  return validateMechanicFactDataset(value).valid
}

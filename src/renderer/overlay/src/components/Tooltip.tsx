import { useRef, useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import type {
  EnrichedScanSlot,
  HeroModelDisplay,
  SynergyPairDisplay,
  HeroSynergyDisplay,
} from '@shared/types'
import {
  PERSONAL_SCORE_DELTA_EPSILON,
  ROLE_SCORE_DELTA_EPSILON,
} from '@shared/constants/thresholds'

export type TooltipData =
  | { type: 'ability'; slot: EnrichedScanSlot }
  | { type: 'hero'; model: HeroModelDisplay }

interface TooltipProps {
  data: TooltipData | null
  anchorRect: DOMRect | null
}

const MARGIN = 10
const MAX_SYNERGIES = 5

const STATUS_RELATIONSHIP_LABELS: Record<string, { requires: string; benefits: string }> = {
  en: {
    requires: 'Requires target status',
    benefits: 'Benefits against target status',
  },
  ru: {
    requires: 'Требуется статус на цели',
    benefits: 'Получает бонус против статуса на цели',
  },
  es: {
    requires: 'Requiere este estado en el objetivo',
    benefits: 'Obtiene una bonificación contra este estado',
  },
  fi: {
    requires: 'Kohteella on oltava tämä tila',
    benefits: 'Hyötyy tätä tilaa kantavaa kohdetta vastaan',
  },
  fil: {
    requires: 'Kailangan ang status na ito sa target',
    benefits: 'May bonus laban sa target na may ganitong status',
  },
  'pt-BR': {
    requires: 'Exige este efeito no alvo',
    benefits: 'Recebe bônus contra alvos com este efeito',
  },
  uk: {
    requires: 'На цілі має бути цей статус',
    benefits: 'Отримує бонус проти цілі з цим статусом',
  },
  'zh-CN': {
    requires: '目标必须具有此状态',
    benefits: '对具有此状态的目标获得加成',
  },
}

function statusRelationshipLabel(language: string, relationship: 'requires' | 'benefits'): string {
  const languageKey = language.toLowerCase().split('-')[0]
  return (
    STATUS_RELATIONSHIP_LABELS[language]?.[relationship] ??
    STATUS_RELATIONSHIP_LABELS[languageKey]?.[relationship] ??
    STATUS_RELATIONSHIP_LABELS.en[relationship]
  )
}

const STATUS_FAMILY_LABELS: Record<string, Record<string, string>> = {
  en: {
    crowd_control: 'crowd control',
    hard_disable: 'hard disable',
    movement_control: 'movement control',
    attack_control: 'attack control',
    cast_control: 'cast control',
    passive_suppression: 'passive suppression',
    damage_amplification: 'damage amplification',
    defensive_buff: 'defensive buff',
    offensive_buff: 'offensive buff',
    mobility_buff: 'mobility buff',
    sustain: 'sustain',
    vision: 'vision',
    resource_control: 'resource control',
  },
  ru: {
    crowd_control: 'контроль',
    hard_disable: 'жёсткий контроль',
    movement_control: 'контроль передвижения',
    attack_control: 'контроль атак',
    cast_control: 'контроль применения',
    passive_suppression: 'отключение пассивок',
    damage_amplification: 'усиление входящего урона',
    defensive_buff: 'защитный бафф',
    offensive_buff: 'усиление атаки',
    mobility_buff: 'усиление мобильности',
    sustain: 'восстановление и поддержка',
    vision: 'обзор и обнаружение',
    resource_control: 'контроль ресурсов',
  },
  es: {
    crowd_control: 'control de masas',
    hard_disable: 'control fuerte',
    movement_control: 'control de movimiento',
    attack_control: 'control de ataques',
    cast_control: 'control de lanzamiento',
    passive_suppression: 'supresión de pasivas',
    damage_amplification: 'amplificación de daño',
    defensive_buff: 'mejora defensiva',
    offensive_buff: 'mejora ofensiva',
    mobility_buff: 'movilidad',
    sustain: 'sostenimiento',
    vision: 'visión',
    resource_control: 'control de recursos',
  },
  fi: {
    crowd_control: 'joukkokontrolli',
    hard_disable: 'vahva käytöstäpoisto',
    movement_control: 'liikkeenhallinta',
    attack_control: 'hyökkäysten hallinta',
    cast_control: 'loitsujen hallinta',
    passive_suppression: 'passiivien esto',
    damage_amplification: 'vahingon vahvistus',
    defensive_buff: 'puolustava vahvistus',
    offensive_buff: 'hyökkäysvahvistus',
    mobility_buff: 'liikkuvuus',
    sustain: 'ylläpito',
    vision: 'näkyvyys',
    resource_control: 'resurssien hallinta',
  },
  fil: {
    crowd_control: 'crowd control',
    hard_disable: 'malakas na disable',
    movement_control: 'kontrol sa galaw',
    attack_control: 'kontrol sa atake',
    cast_control: 'kontrol sa cast',
    passive_suppression: 'pagpigil sa passive',
    damage_amplification: 'pagpapalakas ng damage',
    defensive_buff: 'defensive buff',
    offensive_buff: 'offensive buff',
    mobility_buff: 'mobility buff',
    sustain: 'sustain',
    vision: 'vision',
    resource_control: 'kontrol sa resource',
  },
  'pt-BR': {
    crowd_control: 'controle de grupo',
    hard_disable: 'controle pesado',
    movement_control: 'controle de movimento',
    attack_control: 'controle de ataques',
    cast_control: 'controle de conjuração',
    passive_suppression: 'supressão de passivas',
    damage_amplification: 'amplificação de dano',
    defensive_buff: 'bônus defensivo',
    offensive_buff: 'bônus ofensivo',
    mobility_buff: 'mobilidade',
    sustain: 'sustentação',
    vision: 'visão',
    resource_control: 'controle de recursos',
  },
  uk: {
    crowd_control: 'контроль',
    hard_disable: 'жорсткий контроль',
    movement_control: 'контроль пересування',
    attack_control: 'контроль атак',
    cast_control: 'контроль застосування',
    passive_suppression: 'вимкнення пасивок',
    damage_amplification: 'підсилення вхідної шкоди',
    defensive_buff: 'захисний баф',
    offensive_buff: 'підсилення атаки',
    mobility_buff: 'мобільність',
    sustain: 'відновлення та підтримка',
    vision: 'огляд і виявлення',
    resource_control: 'контроль ресурсів',
  },
  'zh-CN': {
    crowd_control: '群体控制',
    hard_disable: '强控制',
    movement_control: '移动控制',
    attack_control: '攻击控制',
    cast_control: '施法控制',
    passive_suppression: '被动压制',
    damage_amplification: '伤害增幅',
    defensive_buff: '防御增益',
    offensive_buff: '攻击增益',
    mobility_buff: '机动增益',
    sustain: '续航',
    vision: '视野',
    resource_control: '资源控制',
  },
}

function statusFamilyLabel(language: string, family: string): string {
  const languageKey = language.toLowerCase().split('-')[0]
  return (
    STATUS_FAMILY_LABELS[language]?.[family] ??
    STATUS_FAMILY_LABELS[languageKey]?.[family] ??
    STATUS_FAMILY_LABELS.en[family] ??
    family.replace(/_/g, ' ')
  )
}

function formatStatusFollowup(
  language: string,
  match: {
    statusRelationship?: 'requires' | 'benefits'
    statusTypes?: readonly string[]
    statusFamily?: string
    statusMatchKind?: 'exact' | 'type' | 'family'
    sourceNames: readonly string[]
  },
): string {
  const relationship = statusRelationshipLabel(language, match.statusRelationship ?? 'requires')
  const family = match.statusFamily ? ` (${statusFamilyLabel(language, match.statusFamily)})` : ''
  const statuses = (match.statusTypes ?? []).map((status) => status.replace(/_/g, ' ')).join(', ')
  return `${relationship}${family}: ${statuses} — ${match.sourceNames.join(', ')}`
}

// Coerced defensively — v1-era databases can hold text-typed numerics (#77)
function formatWinrate(value: number | null): string {
  const n = typeof value === 'number' ? value : Number(value)
  if (value == null || Number.isNaN(n)) return 'N/A'
  return `${(n * 100).toFixed(1)}%`
}

function formatPickRate(value: number | null): string {
  const n = typeof value === 'number' ? value : Number(value)
  if (value == null || Number.isNaN(n)) return 'N/A'
  return n.toFixed(2)
}

function formatSynergyWr(wr: number): string {
  const n = typeof wr === 'number' ? wr : Number(wr)
  if (Number.isNaN(n)) return 'N/A'
  return `${(n * 100).toFixed(1)}%`
}

// Personal (linked Windrun profile) stat line, shared by ability and hero
// tooltips. The arrow marks whether personalization moved the score up or down
// vs the global-only ranking; negligible shifts render no arrow.
function PersonalStatLine({
  games,
  winrate,
  scoreDelta,
  t,
}: {
  games?: number
  winrate?: number
  scoreDelta?: number
  t: (key: string, opts?: Record<string, string>) => string
}): React.ReactElement | null {
  if (games == null || winrate == null) return null

  const delta = scoreDelta ?? 0
  const arrow =
    delta > PERSONAL_SCORE_DELTA_EPSILON ? '▲' : delta < -PERSONAL_SCORE_DELTA_EPSILON ? '▼' : null
  const arrowClass =
    delta > PERSONAL_SCORE_DELTA_EPSILON ? 'tooltip-personal-up' : 'tooltip-personal-down'

  return (
    <div className="tooltip-stat tooltip-personal">
      {t('tooltip.personalStats', {
        value: formatWinrate(winrate),
        games: String(games),
      })}
      {arrow && <span className={arrowClass}> {arrow}</span>}
    </div>
  )
}

// Role-fit line (role-aware suggestions): which effective position this ability
// fits best and whether the role layer moved its score up or down. Negligible
// shifts render nothing — same anti-noise rule as the personal line.
function RoleStatLine({
  scoreDelta,
  position,
  t,
}: {
  scoreDelta?: number
  position?: number
  t: (key: string, opts?: Record<string, string>) => string
}): React.ReactElement | null {
  if (scoreDelta == null || position == null) return null
  if (Math.abs(scoreDelta) <= ROLE_SCORE_DELTA_EPSILON) return null

  const up = scoreDelta > 0
  return (
    <div className="tooltip-stat tooltip-role">
      {t('tooltip.roleFit', { position: String(position) })}
      <span className={up ? 'tooltip-role-up' : 'tooltip-role-down'}> {up ? '▲' : '▼'}</span>
    </div>
  )
}

// Layer C pairing line: how the picked model's chassis moved this ability (or
// how the user's drafted abilities moved this model). Same anti-noise epsilon.
function PairingStatLine({
  scoreDelta,
  t,
}: {
  scoreDelta?: number
  t: (key: string, opts?: Record<string, string>) => string
}): React.ReactElement | null {
  if (scoreDelta == null) return null
  if (Math.abs(scoreDelta) <= ROLE_SCORE_DELTA_EPSILON) return null

  const up = scoreDelta > 0
  return (
    <div className="tooltip-stat tooltip-role">
      {t('tooltip.pairingFit')}
      <span className={up ? 'tooltip-role-up' : 'tooltip-role-down'}> {up ? '▲' : '▼'}</span>
    </div>
  )
}

// Needs-engine reason chips ('covers:<need>' / 'duplicate:<need>' / 'curated')
// — the explainability half of the tags feature: WHY the role layer moved this.
function RoleReasonChips({
  reasons,
  t,
}: {
  reasons?: string[]
  t: (key: string, opts?: Record<string, string>) => string
}): React.ReactElement | null {
  if (!reasons || reasons.length === 0) return null
  return (
    <div className="tooltip-role-chips">
      {reasons.map((reason) => {
        const [kind, key, via] = reason.split(':')
        if (kind === 'curated') {
          return (
            <span key={reason} className="tooltip-role-chip tooltip-role-chip-curated">
              {t('tooltip.roleCurated')}
            </span>
          )
        }
        // Full-credit alternative match: the chip names the MATCHED tag, not
        // the need it satisfied ("Covers your missing nuke" — Shadow Realm
        // ruling). Partial credit says so explicitly and keeps the need name.
        const need = t(`tooltip.roleNeeds.${via ?? key}`)
        return (
          <span
            key={reason}
            className={`tooltip-role-chip${kind === 'duplicate' ? ' tooltip-role-chip-dup' : ''}`}
          >
            {kind === 'duplicate'
              ? t('tooltip.roleDuplicate', { need })
              : kind === 'partial'
                ? t('tooltip.rolePartial', { need: t(`tooltip.roleNeeds.${key}`) })
                : t('tooltip.roleCovers', { need })}
          </span>
        )
      })}
    </div>
  )
}

function positionTooltip(el: HTMLDivElement, anchorRect: DOMRect): void {
  const tooltipWidth = el.offsetWidth
  const tooltipHeight = el.offsetHeight
  const vw = window.innerWidth
  const vh = window.innerHeight

  // Prefer left of anchor
  let x = anchorRect.left - tooltipWidth - MARGIN
  if (x < MARGIN) {
    // Try right of anchor
    x = anchorRect.right + MARGIN
    if (x + tooltipWidth > vw - MARGIN) {
      x = vw - tooltipWidth - MARGIN
    }
  }
  if (x < MARGIN) x = MARGIN

  // Y starts at anchor top, clamped to viewport
  let y = anchorRect.top
  if (y + tooltipHeight > vh - MARGIN) {
    y = vh - tooltipHeight - MARGIN
  }
  if (y < MARGIN) y = MARGIN

  el.style.left = `${x}px`
  el.style.top = `${y}px`
}

export function Tooltip({ data, anchorRect }: TooltipProps): React.ReactElement | null {
  const { t } = useTranslation()
  const prevAnchorRef = useRef<DOMRect | null>(null)

  // Use callback ref to position immediately when DOM mounts/updates
  const tooltipCallbackRef = useCallback(
    (el: HTMLDivElement | null) => {
      if (el && anchorRect) {
        positionTooltip(el, anchorRect)
        prevAnchorRef.current = anchorRect
      }
    },
    [anchorRect],
  )

  if (!data) return null

  return (
    <div
      ref={tooltipCallbackRef}
      className="overlay-tooltip"
      role="tooltip"
      id="overlay-tooltip"
      style={{ left: -9999, top: -9999 }}
    >
      {data.type === 'ability' ? (
        <AbilityTooltipContent slot={data.slot} t={t} />
      ) : (
        <HeroTooltipContent model={data.model} t={t} />
      )}
    </div>
  )
}

function AbilityTooltipContent({
  slot,
  t,
}: {
  slot: EnrichedScanSlot
  t: (key: string, opts?: Record<string, string | number>) => string
}): React.ReactElement {
  const { i18n } = useTranslation()
  if (slot.isUnknown) {
    return (
      <>
        <div className="tooltip-title">{t('tooltip.unknownAbility')}</div>
        <div className="tooltip-stat">{t('tooltip.unknownHint')}</div>
      </>
    )
  }

  return (
    <>
      {/* Badges */}
      {slot.isSynergySuggestionForMySpot && (
        <div className="tooltip-badge tooltip-badge-synergy">
          &#x2726; {t('tooltip.synergyPick')}
        </div>
      )}
      {slot.isGeneralTopTier &&
        !slot.isSynergySuggestionForMySpot &&
        (slot.isCuratedForRole ? (
          <div className="tooltip-badge tooltip-badge-curated">
            &#x2726; {t('tooltip.curatedPick')}
          </div>
        ) : slot.isPersonallyDriven ? (
          <div className="tooltip-badge tooltip-badge-personal">
            &#x2605; {t('tooltip.personalPick')}
          </div>
        ) : (
          <div className="tooltip-badge tooltip-badge-top">&#x2605; {t('tooltip.topPick')}</div>
        ))}

      <div className="tooltip-title">{slot.displayName}</div>
      <div className="tooltip-stat">
        {t('tooltip.winrate', { value: formatWinrate(slot.winrate) })}
      </div>
      <div className="tooltip-stat">
        {t('tooltip.pickRate', { value: formatPickRate(slot.pickRate) })}
      </div>
      <PersonalStatLine
        games={slot.personalGames}
        winrate={slot.personalWinrate}
        scoreDelta={slot.personalScoreDelta}
        t={t}
      />
      <RoleStatLine scoreDelta={slot.roleScoreDelta} position={slot.roleBestPosition} t={t} />
      <RoleReasonChips reasons={slot.roleReasons} t={t} />
      <PairingStatLine scoreDelta={slot.pairingScoreDelta} t={t} />
      {slot.draftPlanMatches?.map((match) => (
        <div key={match.matchId} className="tooltip-stat tooltip-aghs">
          {match.plan === 'statusFollowup'
            ? formatStatusFollowup(i18n.language, match)
            : match.plan === 'statusCounter'
              ? t(`tooltip.statusCounters.${match.statusCounterKind}`, {
                  statuses: (match.statusTypes ?? [])
                    .map((status) => status.replace(/_/g, ' '))
                    .join(', '),
                  source: match.sourceNames.join(', '),
                  strength: t(`tooltip.statusCounters.strength.${match.statusDispelStrength}`),
                })
              : t(`tooltip.draftPlans.${match.plan}`, { sources: match.sourceNames.join(', ') })}
          {match.effects.length > 0 && (
            <span>
              {' · '}
              {match.effects.map((effect) => t(`tooltip.draftPlanEffects.${effect}`)).join(', ')}
            </span>
          )}
          {match.conditionNotes?.map((note) => (
            <span key={note}> · {t(note)}</span>
          ))}
          {match.confidence !== 'verified' && (
            <span> · {t(`tooltip.draftPlans.${match.confidence}`)}</span>
          )}
        </div>
      ))}
      {slot.innateMatches?.map((match) => (
        <div key={match.matchId} className="tooltip-stat tooltip-aghs">
          {t('tooltip.innateMatch', {
            innateName: match.innateName,
            reason: t(match.reason),
          })}
          {match.modelDisplayName && <span> · {match.modelDisplayName}</span>}
          {match.ownerRole && <span> · {t(`tooltip.innateOwner.${match.ownerRole}`)}</span>}
          {match.conditional && <span> · {t('tooltip.innateConditional')}</span>}
          {match.strong && <span> · {t('tooltip.innateStrongIllusion')}</span>}
          {match.requiredAbilities && match.requiredAbilities.length > 0 && (
            <span>
              {' · '}
              {t('tooltip.innateNeedsAbility', {
                abilities: match.requiredAbilities.join(', '),
              })}
            </span>
          )}
          {match.upgrade && (
            <span>
              {' · '}
              {t('tooltip.innateUpgradeRequired', {
                upgrade: t(
                  match.upgrade === 'scepter' ? 'tooltip.innateScepter' : 'tooltip.innateShard',
                ),
              })}
              {match.variantDisplayName ? ` — ${match.variantDisplayName}` : ''}
            </span>
          )}
        </div>
      ))}
      {slot.abilityInteractionMatches?.map((match) => (
        <div key={match.matchId} className="tooltip-stat tooltip-aghs">
          {t('tooltip.abilityInteractionMatch', {
            interaction: t(match.interactionNameKey),
            partner: match.partnerDisplayName,
          })}
          <span> · {t(match.reason)}</span>
          {match.targetDebuffRequired && (
            <span> · {t('tooltip.abilityInteractionTargetDebuff')}</span>
          )}
          {match.targetStatusIdsRequired && match.targetStatusIdsRequired.length > 0 && (
            <span>
              {' · '}
              {match.targetStatusIdsRequired.map((status) => status.replace(/_/g, ' ')).join(', ')}
            </span>
          )}
          {match.requiredAbilities && match.requiredAbilities.length > 0 && (
            <span>
              {' · '}
              {t('tooltip.innateNeedsAbility', {
                abilities: match.requiredAbilities.join(', '),
              })}
            </span>
          )}
          {match.requiredUpgrade && (
            <span>
              {' · '}
              {match.upgradeReadiness === 'available'
                ? t('tooltip.abilityInteractionUpgradeOwned', {
                    upgrade: t(
                      match.requiredUpgrade === 'scepter'
                        ? 'tooltip.innateScepter'
                        : 'tooltip.innateShard',
                    ),
                  })
                : t('tooltip.innateUpgradeRequired', {
                    upgrade: t(
                      match.requiredUpgrade === 'scepter'
                        ? 'tooltip.innateScepter'
                        : 'tooltip.innateShard',
                    ),
                  })}
            </span>
          )}
          {match.conditional && <span> · {t('tooltip.innateConditional')}</span>}
        </div>
      ))}
      {slot.inertOnModel && (
        <div className="tooltip-stat tooltip-inert">{t('tooltip.inertOnModel')}</div>
      )}
      {slot.mechanicDependencies
        ?.filter((dependency) => !dependency.satisfied)
        .map((dependency) => (
          <div className="tooltip-stat" key={dependency.abilityName}>
            {t('tooltip.abilityDependency', { name: dependency.displayName })}
            {dependency.upgrade && (
              <span>
                {' · '}
                {t('tooltip.innateUpgradeRequired', {
                  upgrade: t(
                    dependency.upgrade === 'scepter'
                      ? 'tooltip.innateScepter'
                      : 'tooltip.innateShard',
                  ),
                })}
              </span>
            )}
          </div>
        ))}
      {slot.unmetRequirement && (
        <div className="tooltip-stat tooltip-inert">
          {t(
            slot.unmetRequirement.kind === 'model'
              ? 'tooltip.requiresModel'
              : slot.unmetRequirement.kind === 'tag'
                ? 'tooltip.requiresTag'
                : 'tooltip.requiresAbility',
            { name: slot.unmetRequirement.displayName },
          )}
        </div>
      )}
      {slot.roleAvoided && (
        <div className="tooltip-stat tooltip-inert">{t('tooltip.roleAvoided')}</div>
      )}
      {slot.overrated && (
        <div className="tooltip-stat tooltip-inert">
          {t('tooltip.overrated', { value: formatWinrate(slot.winrate) })}
        </div>
      )}
      {/* Round-4 tag verdicts: Aghanim's stacking (own picks) beats the
          generic always-on marker note; the point-sink conflict is a warning */}
      {slot.shardStackWith ? (
        <div className="tooltip-stat tooltip-aghs">
          {t('tooltip.shardStack', { names: slot.shardStackWith.join(', ') })}
        </div>
      ) : (
        slot.goodShard && <div className="tooltip-stat tooltip-aghs">{t('tooltip.goodShard')}</div>
      )}
      {slot.scepterStackWith ? (
        <div className="tooltip-stat tooltip-aghs">
          {t('tooltip.scepterStack', { names: slot.scepterStackWith.join(', ') })}
        </div>
      ) : (
        slot.goodScepter && (
          <div className="tooltip-stat tooltip-aghs">{t('tooltip.goodScepter')}</div>
        )
      )}
      {slot.pointSinkConflictWith && (
        <div className="tooltip-stat tooltip-inert">
          {t('tooltip.pointSinkConflict', { names: slot.pointSinkConflictWith.join(', ') })}
        </div>
      )}
      {/* Round-5 dispel demand: names what the enemy holds, or how many
          dispellable debuffs are still in the pool when the enemy holds none */}
      {slot.dispelDemand && (
        <div className="tooltip-stat tooltip-aghs">
          {slot.dispelDemand.against.length > 0
            ? t(
                slot.dispelDemand.kind === 'purge' ? 'tooltip.purgeDemand' : 'tooltip.dispelDemand',
                { names: slot.dispelDemand.against.join(', ') },
              )
            : t('tooltip.dispelDemandPool', { n: slot.dispelDemand.poolCount })}
        </div>
      )}
      {slot.ampDemand && (
        <div className="tooltip-stat tooltip-aghs">
          {t(slot.ampDemand.kind === 'spell' ? 'tooltip.spellSteroid' : 'tooltip.ampDemand', {
            names: slot.ampDemand.amplifies.join(', '),
          })}
        </div>
      )}
      {/* Round-5 pick_asap: the community verdict with the live numbers next
          to it, so a stale verdict is visible — never a score term */}
      {slot.pickAsap && (
        <div className="tooltip-stat tooltip-aghs">
          {t('tooltip.pickAsap', {
            wr: formatWinrate(slot.winrate),
            pick: formatPickRate(slot.pickRate),
          })}
        </div>
      )}
      {/* Round-5 combo deny: boosted reads as a recommendation, unboosted as
          a warning (the deny would be a weak pick for you) */}
      {slot.denyCombo && (
        <div
          className={`tooltip-stat ${slot.denyCombo.boosted ? 'tooltip-aghs' : 'tooltip-inert'}`}
        >
          {t(slot.denyCombo.boosted ? 'tooltip.denyCombo' : 'tooltip.denyComboWeak', {
            names: slot.denyCombo.completes.join(', '),
          })}
        </div>
      )}
      {slot.contestedSoon && (slot.isGeneralTopTier || slot.isSynergySuggestionForMySpot) && (
        <div className="tooltip-stat tooltip-contested">{t('tooltip.contestedSoon')}</div>
      )}

      <SynergySection
        title={t('tooltip.strongSynergies')}
        items={slot.highWinrateCombinations}
        renderItem={renderAbilitySynergy}
      />
      <HeroSynergySection
        title={t('tooltip.heroSynergies')}
        items={slot.strongHeroSynergies}
        displayField="heroDisplayName"
      />
      <SynergySection
        title={t('tooltip.weakSynergies')}
        items={slot.lowWinrateCombinations}
        renderItem={renderWeakAbilitySynergy}
      />
      <HeroSynergySection
        title={t('tooltip.weakHeroSynergies')}
        items={slot.weakHeroSynergies}
        weak
        displayField="heroDisplayName"
      />
    </>
  )
}

function HeroTooltipContent({
  model,
  t,
}: {
  model: HeroModelDisplay
  t: (key: string, opts?: Record<string, string>) => string
}): React.ReactElement {
  return (
    <>
      {model.isGeneralTopTier &&
        (model.isCuratedForRole ? (
          <div className="tooltip-badge tooltip-badge-curated">
            &#x2726; {t('tooltip.curatedPick')}
          </div>
        ) : model.isPersonallyDriven ? (
          <div className="tooltip-badge tooltip-badge-personal">
            &#x2605; {t('tooltip.personalPick')}
          </div>
        ) : (
          <div className="tooltip-badge tooltip-badge-model">&#x2605; {t('tooltip.topModel')}</div>
        ))}

      <div className="tooltip-title">{model.heroDisplayName}</div>
      <div className="tooltip-stat">
        {t('tooltip.winrate', { value: formatWinrate(model.winrate) })}
      </div>
      <div className="tooltip-stat">
        {t('tooltip.pickRate', { value: formatPickRate(model.pickRate) })}
      </div>
      <PersonalStatLine
        games={model.personalGames}
        winrate={model.personalWinrate}
        scoreDelta={model.personalScoreDelta}
        t={t}
      />
      <RoleStatLine scoreDelta={model.roleScoreDelta} position={model.roleBestPosition} t={t} />
      <PairingStatLine scoreDelta={model.pairingScoreDelta} t={t} />
      {model.roleAvoided && (
        <div className="tooltip-stat tooltip-inert">{t('tooltip.roleAvoided')}</div>
      )}

      <HeroSynergySection
        title={t('tooltip.strongAbilities')}
        items={model.strongAbilitySynergies}
      />
      <HeroSynergySection
        title={t('tooltip.weakAbilities')}
        items={model.weakAbilitySynergies}
        weak
      />
    </>
  )
}

function SynergySection({
  title,
  items,
  renderItem,
}: {
  title: string
  items: SynergyPairDisplay[]
  renderItem: (item: SynergyPairDisplay, index: number) => React.ReactElement
}): React.ReactElement | null {
  if (items.length === 0) return null
  return (
    <>
      <div className="tooltip-section-title">{title}</div>
      {items.slice(0, MAX_SYNERGIES).map(renderItem)}
    </>
  )
}

function HeroSynergySection({
  title,
  items,
  weak,
  displayField = 'abilityDisplayName',
}: {
  title: string
  items: HeroSynergyDisplay[]
  weak?: boolean
  displayField?: 'abilityDisplayName' | 'heroDisplayName'
}): React.ReactElement | null {
  if (items.length === 0) return null
  return (
    <>
      <div className="tooltip-section-title">{title}</div>
      {items.slice(0, MAX_SYNERGIES).map((item, i) => (
        <div
          key={i}
          className={`tooltip-combo tooltip-combo-hero${weak ? ' tooltip-combo-weak' : ''}`}
        >
          - {item[displayField]}{' '}
          <span className={weak ? 'tooltip-combo-weak' : 'tooltip-combo-winrate'}>
            ({formatSynergyWr(item.synergyWinrate)} WR)
          </span>
        </div>
      ))}
    </>
  )
}

function renderAbilitySynergy(item: SynergyPairDisplay, i: number): React.ReactElement {
  return (
    <div key={i} className="tooltip-combo">
      - {item.ability2DisplayName}{' '}
      <span className="tooltip-combo-winrate">({formatSynergyWr(item.synergyWinrate)} WR)</span>
    </div>
  )
}

function renderWeakAbilitySynergy(item: SynergyPairDisplay, i: number): React.ReactElement {
  return (
    <div key={i} className="tooltip-combo tooltip-combo-weak">
      - {item.ability2DisplayName}{' '}
      <span className="tooltip-combo-weak">({formatSynergyWr(item.synergyWinrate)} WR)</span>
    </div>
  )
}

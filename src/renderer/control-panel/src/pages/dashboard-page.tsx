import { useTranslation } from 'react-i18next'
import { Activity, Brain, Monitor, Database, Calendar } from 'lucide-react'
import {
  getRoleShiftCoverageStatus,
  type RoleShiftCoverageStatus,
} from '@core/domain/role-shift-coverage'
import { StatusCard } from '@/components/dashboard/status-card'
import { QuickActions } from '@/components/dashboard/quick-actions'
import { SystemInfoCard } from '@/components/dashboard/system-info-card'
import { FirstRunChecklist } from '@/components/dashboard/first-run-checklist'
import { useAppStore } from '@/hooks/use-app-store'

type StatusColor = 'green' | 'yellow' | 'red' | 'gray'

function mlStatusColor(status: string): StatusColor {
  switch (status) {
    case 'ready':
      return 'green'
    case 'initializing':
    case 'scanning':
      return 'yellow'
    case 'error':
      return 'red'
    default:
      return 'gray'
  }
}

export function DashboardPage() {
  const { t } = useTranslation('dashboard')
  const { t: tc } = useTranslation()

  const mlStatus = useAppStore((s) => s.mlStatus)
  const mlError = useAppStore((s) => s.mlError)
  const mlModelGaps = useAppStore((s) => s.mlModelGaps)
  const overlayActive = useAppStore((s) => s.overlayActive)
  const activeResolution = useAppStore((s) => s.activeResolution)
  const activeResolutionSource = useAppStore((s) => s.activeResolutionSource)
  const scraperLastUpdated = useAppStore((s) => s.scraperLastUpdated)
  const roleShiftCoverage = useAppStore((s) => s.roleShiftCoverage)
  const roleShiftStatus = getRoleShiftCoverageStatus(roleShiftCoverage)
  const roleShiftStatusLabel: Record<RoleShiftCoverageStatus, string> = {
    checking: t('statusCards.roleScoringChecking'),
    unavailable: t('statusCards.roleScoringUnavailable'),
    partial: t('statusCards.roleScoringPartial'),
    ready: t('statusCards.roleScoringReady'),
  }
  const roleShiftStatusColor = {
    checking: 'gray',
    unavailable: 'yellow',
    partial: 'yellow',
    ready: 'green',
  } as const
  const roleShiftCoverageDetail = roleShiftCoverage
    ? t('statusCards.roleScoringCoverage', {
        abilityCount: roleShiftCoverage.abilityRowsWithGpmShift,
        abilityTotal: roleShiftCoverage.abilityRows,
        heroCount: roleShiftCoverage.heroRowsWithGpmShift,
        heroTotal: roleShiftCoverage.heroRows,
      })
    : undefined

  const overlayValue =
    overlayActive && activeResolution
      ? `${tc('status.active')} · ${activeResolution}`
      : overlayActive
        ? tc('status.active')
        : tc('status.idle')

  return (
    <div className="space-y-6">
      <FirstRunChecklist />
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <StatusCard
          icon={Brain}
          label={t('statusCards.mlWorker')}
          value={tc(`status.${mlStatus}`)}
          color={mlStatusColor(mlStatus)}
          detail={mlStatus === 'error' && mlError ? mlError : undefined}
          badge={
            mlModelGaps?.missingFromModel.length
              ? t('statusCards.mlGapsBadge', { count: mlModelGaps.missingFromModel.length })
              : undefined
          }
        />
        <StatusCard
          icon={Monitor}
          label={t('statusCards.overlay')}
          value={overlayValue}
          color={overlayActive ? 'green' : 'gray'}
          detail={
            overlayActive && activeResolutionSource
              ? t(`resolutionSource.${activeResolutionSource}`)
              : undefined
          }
        />
        <StatusCard
          icon={Database}
          label={t('statusCards.database')}
          value={tc('status.connected')}
          color="green"
        />
        <StatusCard
          icon={Activity}
          label={t('statusCards.roleScoring')}
          value={roleShiftStatusLabel[roleShiftStatus]}
          color={roleShiftStatusColor[roleShiftStatus]}
          detail={roleShiftCoverageDetail}
        />
        <StatusCard
          icon={Calendar}
          label={t('statusCards.dataFreshness')}
          value={
            scraperLastUpdated
              ? new Date(scraperLastUpdated).toLocaleDateString()
              : t('statusCards.neverUpdated')
          }
          color={scraperLastUpdated ? 'green' : 'yellow'}
        />
      </div>

      <QuickActions />
      <SystemInfoCard />
    </div>
  )
}

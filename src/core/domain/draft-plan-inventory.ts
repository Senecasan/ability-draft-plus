import type { DraftPlanKind } from './draft-plan-engine'

/** Keep this list aligned with the legacy planner's public plan union. */
export const DRAFT_PLAN_KINDS: readonly DraftPlanKind[] = [
  'controlledUnits',
  'attackCarry',
  'statusFollowup',
  'statusCounter',
]

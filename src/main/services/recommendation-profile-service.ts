import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { app } from 'electron'
import log from 'electron-log/main'
import { parseRecommendationProfileIndex } from '@core/domain/recommendation-profile-index'

// @DEV-GUIDE: Loads the generated schema-v2 ability/hero profiles for the
// recommendation shadow evaluator only. This snapshot is independent of the
// legacy ability-tags loader and is never allowed to mutate scan scores or UI.
// Missing or invalid artifacts disable the shadow evaluator rather than
// fabricating profile rows or falling back to legacy semantic tags.

const logger = log.scope('recommendation-profiles')

export function loadRecommendationProfiles() {
  const base = app.isPackaged ? process.resourcesPath : join(app.getAppPath(), 'resources')
  try {
    const abilityProfiles = JSON.parse(
      readFileSync(join(base, 'data', 'current', 'ability_profiles.json'), 'utf8'),
    ) as unknown
    const heroProfiles = JSON.parse(
      readFileSync(join(base, 'data', 'current', 'hero_profiles.json'), 'utf8'),
    ) as unknown
    const manifest = JSON.parse(
      readFileSync(join(base, 'data', 'current', 'manifest.json'), 'utf8'),
    ) as unknown
    const parsed = parseRecommendationProfileIndex({ abilityProfiles, heroProfiles, manifest })
    if (parsed === null) {
      logger.warn('Schema-v2 recommendation profiles invalid — shadow evaluation disabled')
      return undefined
    }
    logger.info('Schema-v2 recommendation profiles loaded', {
      currentPatch: parsed.currentPatch,
      ...parsed.diagnostics,
    })
    if (
      parsed.diagnostics.invalidAbilityProfileCount > 0 ||
      parsed.diagnostics.invalidHeroProfileCount > 0 ||
      parsed.diagnostics.staleAbilityProfileCount > 0 ||
      parsed.diagnostics.staleHeroProfileCount > 0 ||
      parsed.diagnostics.unknownTagCount > 0
    ) {
      logger.warn('Recommendation profile parser downgraded or dropped unsupported records', {
        invalidAbilityProfiles: parsed.diagnostics.invalidAbilityProfileCount,
        invalidHeroProfiles: parsed.diagnostics.invalidHeroProfileCount,
        staleAbilityProfiles: parsed.diagnostics.staleAbilityProfileCount,
        staleHeroProfiles: parsed.diagnostics.staleHeroProfileCount,
        unknownTags: parsed.diagnostics.unknownTagCount,
      })
    }
    return parsed
  } catch (error) {
    logger.info('Schema-v2 recommendation profiles not available — shadow evaluation disabled', {
      error: error instanceof Error ? error.message : String(error),
    })
    return undefined
  }
}

export {
  normalizeWinrate,
  normalizePickOrder,
  calculateConsolidatedScore,
  blendPersonal,
  calculatePersonalizedScore,
} from './scoring'
export { identifyHeroModels } from './hero-identification'
export {
  getAbilitySynergySplit,
  getHeroSynergiesForAbility,
  getAbilitySynergiesForHero,
} from './synergy-enrichment'
export {
  filterRelevantOPCombinations,
  filterRelevantTrapCombinations,
  filterRelevantHeroSynergies,
  filterRelevantHeroTraps,
} from './op-trap-filter'
export { determineTopTierEntities } from './top-tier'
export { processScanResults } from './scan-processor'
export type { ScanProcessorInput, ScanProcessorOutput } from './scan-processor'
export type {
  ScoredEntity,
  TopTierEntity,
  IdentifiedHeroModel,
  DraftSessionState,
  HeroLookup,
  AbilityLookup,
  SynergyLookup,
  SettingsLookup,
  PersonalStatsLookup,
  ScanProcessorDeps,
} from './types'

export { ABILITY_DRAFT_COMPATIBILITY } from './ability-draft-compatibility'
export type {
  AbilityDraftCompatibilityRecord,
  AbilityDraftCompatibilityKind,
  AbilityDraftCompatibilityConfidence,
} from './ability-draft-compatibility'

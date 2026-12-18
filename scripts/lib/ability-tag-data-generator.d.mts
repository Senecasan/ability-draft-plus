export interface AbilityTagVocabularies {
  abilityTags: string[]
  mechanicalTags: string[]
  communityAbilityTags: string[]
  heroTags: string[]
}
export interface GeneratedAbilityTagData {
  abilityTags: {
    abilities: Record<string, Record<string, unknown>>
    [key: string]: unknown
  }
  heroMeta: Record<string, Record<string, unknown>>
}
export declare function readClosedVocabularies(source: string): AbilityTagVocabularies
export declare function generateAbilityTagData(input: {
  abilitySeed: unknown
  heroMetaSeed: unknown
  abilityOverrides: unknown
  heroTagOverrides: unknown
  vocabularies: AbilityTagVocabularies
}): GeneratedAbilityTagData

#!/usr/bin/env node
import { appendFile, readFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { fetchDotaconstants, fetchLatestDotaconstantsRevision } from './game-data/sources/dotaconstants.mjs'
import { buildUpstreamCheckReport, renderUpstreamCheckMarkdown } from './game-data/upstream-check.mjs'
import { normalizeDotaconstants, validateGameData } from './game-data/core.mjs'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const SOURCE = resolve(ROOT, 'resources/data/source')
const CURRENT = resolve(ROOT, 'resources/data/current')

async function readJson(path) {
  return JSON.parse(await readFile(path, 'utf8'))
}

async function writeGitHubOutputs(report, markdown) {
  if (process.env.GITHUB_STEP_SUMMARY) {
    await appendFile(process.env.GITHUB_STEP_SUMMARY, markdown + '\n', 'utf8')
  }
  if (process.env.GITHUB_OUTPUT) {
    const outputs = [
      'update_available=' + String(report.updateAvailable),
      'pinned_revision=' + report.pinnedSourceRevision,
      'candidate_revision=' + report.candidateSourceRevision,
      'report_json=' + JSON.stringify({ markdown }),
    ]
    await appendFile(process.env.GITHUB_OUTPUT, outputs.join('\n') + '\n', 'utf8')
  }
}

async function main() {
  const [
    lock,
    currentCatalog,
    currentAbilityProfiles,
    currentHeroProfiles,
    aliases,
    abilitySeed,
    heroSeed,
    interactions,
  ] = await Promise.all([
    readJson(resolve(SOURCE, 'game-data.lock.json')),
    readJson(resolve(CURRENT, 'catalog.json')),
    readJson(resolve(CURRENT, 'ability_profiles.json')),
    readJson(resolve(CURRENT, 'hero_profiles.json')),
    readJson(resolve(SOURCE, 'game-data.aliases.json')),
    readJson(resolve(SOURCE, 'ability_tags.seed.json')),
    readJson(resolve(SOURCE, 'hero_meta.seed.json')),
    readJson(resolve(SOURCE, 'special_interactions.seed.json')),
  ])

  const pinnedRevision = lock.sources.dotaconstants.ref
  const latestRevision = await fetchLatestDotaconstantsRevision()
  let candidateCatalog = currentCatalog
  let profileCoverage = {
    abilityProfiles: currentAbilityProfiles.profiles.length,
    abilitiesNeedingReview: currentAbilityProfiles.profiles.filter(
      (profile) => profile.review.status === 'unreviewed',
    ).length,
    heroProfiles: currentHeroProfiles.profiles.length,
    heroesNeedingReview: currentHeroProfiles.profiles.filter(
      (profile) => profile.review.status === 'unreviewed',
    ).length,
  }

  if (latestRevision !== pinnedRevision.toLowerCase()) {
    const upstream = await fetchDotaconstants(latestRevision)
    const candidate = normalizeDotaconstants({
      abilities: upstream.abilities,
      heroes: upstream.heroes,
      heroAbilities: upstream.heroAbilities,
      abilityProfiles: abilitySeed,
      heroProfiles: heroSeed,
    })
    candidate.specialInteractions = interactions
    const validation = validateGameData(candidate)
    if (!validation.valid) {
      throw new Error(
        'Candidate upstream snapshot failed validation:\n' +
        validation.issues.join('\n'),
      )
    }
    candidateCatalog = candidate.catalog
    profileCoverage = {
      abilityProfiles: candidate.abilityProfiles.profiles.length,
      abilitiesNeedingReview: candidate.abilityProfiles.profiles.filter(
        (profile) => profile.review.status === 'unreviewed',
      ).length,
      heroProfiles: candidate.heroProfiles.profiles.length,
      heroesNeedingReview: candidate.heroProfiles.profiles.filter(
        (profile) => profile.review.status === 'unreviewed',
      ).length,
    }
  }

  const report = buildUpstreamCheckReport({
    pinnedRevision,
    latestRevision,
    gamePatch: lock.gamePatch,
    patchNotes: lock.patchNotes,
    previousCatalog: currentCatalog,
    candidateCatalog,
    aliases,
    profileCoverage,
  })
  const markdown = renderUpstreamCheckMarkdown(report)
  await writeGitHubOutputs(report, markdown)

  process.stdout.write(JSON.stringify({
    status: report.status,
    updateAvailable: report.updateAvailable,
    pinnedSourceRevision: report.pinnedSourceRevision,
    candidateSourceRevision: report.candidateSourceRevision,
    gamePatch: report.gamePatch,
    summary: report.changes.summary,
    safety: report.safety,
  }, null, 2) + '\n')
}

main().catch((error) => {
  process.stderr.write(
    (error instanceof Error ? (error.stack ?? error.message) : String(error)) + '\n',
  )
  process.exitCode = 1
})
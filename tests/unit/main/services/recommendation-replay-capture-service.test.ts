import { mkdir, mkdtemp, readFile, readdir, rm, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import type { RecommendationReplaySnapshotDraft } from '@core/domain/recommendation-replay'
import { createRecommendationReplayCaptureService } from '../../../../src/main/services/recommendation-replay-capture-service'

const temporaryDirectories: string[] = []

async function makeDirectory(): Promise<string> {
  const directory = await mkdtemp(join(tmpdir(), 'ability-draft-replays-'))
  temporaryDirectories.push(directory)
  return directory
}

function snapshot(abilityId = 'spell_a'): RecommendationReplaySnapshotDraft {
  return {
    schemaVersion: 2,
    context: {
      draftPhase: 'opening',
      phaseSource: 'gsi_clock',
      teamSide: 'radiant',
      mySpotState: 'known',
      pool: {
        completeness: 'complete',
        totalSlotCount: 1,
        observedSlotCount: 1,
        unknownSlotCount: 0,
        uniqueAbilityCount: 1,
      },
      modelAttribution: {
        status: 'not_started',
        pickedModelCount: 0,
        attributedModelCount: 0,
      },
    },
    profileIndex: {
      currentPatch: '7.42a',
      diagnostics: {
        abilityProfileCount: 1,
        heroProfileCount: 0,
        invalidAbilityProfileCount: 0,
        invalidHeroProfileCount: 0,
        staleAbilityProfileCount: 0,
        staleHeroProfileCount: 0,
        unknownTagCount: 0,
      },
      abilityProfiles: [],
      heroProfiles: [],
    },
    input: {
      myPlayerIndex: 0,
      myHeroModelId: null,
      pickedAbilities: [],
      poolAbilityIds: [abilityId],
      identifiedHeroModels: [],
      modelAssignments: [],
      candidates: [{ abilityId, statisticalScore: 0.8 }],
      rolePositions: [],
      legacyTopPickIds: [abilityId],
    },
    baselineReport: {
      status: 'ready',
      coverage: {
        currentPatch: '7.42a',
        poolAbilityCount: 1,
        candidateCount: 1,
        candidatesWithProfiles: 1,
        candidatesMissingProfiles: 0,
        eligibleCandidateCount: 1,
        blockedCandidateCount: 0,
        abilityProfileCount: 1,
        heroProfileCount: 0,
        invalidAbilityProfileCount: 0,
        invalidHeroProfileCount: 0,
        staleAbilityProfileCount: 0,
        staleHeroProfileCount: 0,
        unknownTagCount: 0,
      },
      legacyTopPickId: abilityId,
      shadowTopPickId: abilityId,
      topPickAgreement: true,
      legacyTopPickRank: 1,
      legacyTopPickIds: [abilityId],
      shadowTopPickIds: [abilityId],
      shadowTopCandidates: [],
      blockedCandidateCount: 0,
      blockedCandidates: [],
      topKOverlap: {
        legacyCount: 1,
        shadowCount: 1,
        intersectionCount: 1,
        jaccard: 1,
      },
      teamNeeds: [],
      diagnostics: {
        ownPicksWithoutProfile: 0,
        ownPicksUnreviewed: 0,
        enemyPicksWithoutProfile: 0,
        enemyPicksUnreviewed: 0,
        poolAbilitiesWithoutProfile: 0,
        poolAbilitiesUnreviewed: 0,
      },
    },
  }
}

afterEach(async () => {
  await Promise.all(
    temporaryDirectories.splice(0).map((directory) =>
      rm(directory, { recursive: true, force: true }),
    ),
  )
})

describe('recommendation replay capture service', () => {
  it('is a no-op unless explicitly enabled', async () => {
    const root = await makeDirectory()
    const directory = join(root, 'captures')
    const service = createRecommendationReplayCaptureService({ directory, enabled: false })

    service.capture(snapshot(), '11111111-1111-4111-8111-111111111111')
    await service.flush()

    await expect(readdir(directory)).rejects.toMatchObject({ code: 'ENOENT' })
  })

  it('writes deduplicated local snapshots and enforces the per-run cap', async () => {
    const root = await makeDirectory()
    const directory = join(root, 'captures')
    const service = createRecommendationReplayCaptureService({
      directory,
      enabled: true,
      maxCapturesPerRun: 2,
      now: () => new Date('2026-12-20T05:30:00.000Z'),
    })

    service.capture(snapshot('spell_a'), '11111111-1111-4111-8111-111111111111')
    service.capture(snapshot('spell_a'), '11111111-1111-4111-8111-111111111111')
    service.capture(snapshot('spell_b'), '11111111-1111-4111-8111-111111111111')
    service.capture(snapshot('spell_c'), '11111111-1111-4111-8111-111111111111')
    await service.flush()

    const files = (await readdir(directory)).filter((file) => file.endsWith('.json'))
    expect(files).toHaveLength(2)
    const records = await Promise.all(
      files.map(async (file) => JSON.parse(await readFile(join(directory, file), 'utf8'))),
    )
    expect(records.map((record) => record.capturedAt)).toEqual([
      '2026-12-20T05:30:00.000Z',
      '2026-12-20T05:30:00.000Z',
    ])
    expect(records.every((record) => record.captureSource === 'accepted-runtime-scan')).toBe(
      true,
    )
    expect(
      records.every(
        (record) => record.draftSessionId === '11111111-1111-4111-8111-111111111111',
      ),
    ).toBe(true)
    const serialized = JSON.stringify(records)
    expect(serialized).toContain('spell_a')
    expect(serialized).toContain('spell_b')
    expect(serialized).not.toMatch(
      /steam.?id|account.?id|player.?name|match.?id|screenshot|imageBase64/i,
    )
  })

  it('records an otherwise identical snapshot again for a new local draft session', async () => {
    const root = await makeDirectory()
    const directory = join(root, 'captures')
    const service = createRecommendationReplayCaptureService({
      directory,
      enabled: true,
      now: () => new Date('2026-12-20T05:30:00.000Z'),
    })

    service.capture(snapshot(), '11111111-1111-4111-8111-111111111111')
    service.capture(snapshot(), '22222222-2222-4222-8222-222222222222')
    await service.flush()

    const files = (await readdir(directory)).filter((file) => file.endsWith('.json'))
    expect(files).toHaveLength(2)
    const records = await Promise.all(
      files.map(async (file) => JSON.parse(await readFile(join(directory, file), 'utf8'))),
    )
    expect(records.map((record) => record.draftSessionId).sort()).toEqual([
      '11111111-1111-4111-8111-111111111111',
      '22222222-2222-4222-8222-222222222222',
    ])
  })

  it('removes the oldest stored replay before exceeding the retention limit', async () => {
    const root = await makeDirectory()
    const directory = join(root, 'captures')
    const oldFiles = [
      'replay-2026-12-17T00-00-00-000Z-1.json',
      'replay-2026-12-18T00-00-00-000Z-2.json',
      'replay-2026-12-19T00-00-00-000Z-3.json',
    ]
    await mkdir(directory, { recursive: true })
    for (const [index, file] of oldFiles.entries()) {
      const path = join(directory, file)
      await writeFile(path, '{}', 'utf8')
      const timestamp = new Date(Date.UTC(2026, 11, 17 + index, 0, 0, index))
      await utimes(path, timestamp, timestamp)
    }

    const service = createRecommendationReplayCaptureService({
      directory,
      enabled: true,
      maxStoredCaptures: 3,
      now: () => new Date('2026-12-20T05:30:00.000Z'),
    })
    service.capture(snapshot('spell_new'), '11111111-1111-4111-8111-111111111111')
    await service.flush()

    const files = (await readdir(directory)).filter((file) => file.endsWith('.json'))
    expect(files).toHaveLength(3)
    expect(files).not.toContain(oldFiles[0])
    expect(files).toContain(oldFiles[1])
    expect(files).toContain(oldFiles[2])
    expect(files.some((file) => file.includes('2026-12-20T05-30-00-000Z'))).toBe(true)
  })

  it('reports write failures without rejecting the scan caller', async () => {
    const root = await makeDirectory()
    const blocker = join(root, 'not-a-directory')
    await writeFile(blocker, 'file')
    const errors: unknown[] = []
    const service = createRecommendationReplayCaptureService({
      directory: join(blocker, 'captures'),
      enabled: true,
      onError: (error) => errors.push(error),
    })

    service.capture(snapshot(), '11111111-1111-4111-8111-111111111111')
    await service.flush()

    expect(errors).toHaveLength(1)
    expect(errors[0]).toBeInstanceOf(Error)
  })
})

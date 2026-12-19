import { describe, expect, it } from 'vitest'
import {
  buildUpstreamCheckReport,
  renderUpstreamCheckMarkdown,
} from '../../../scripts/game-data/upstream-check.mjs'

const previousCatalog = {
  heroes: [{ id: 'antimage', stats: { baseHealth: 120 } }],
  abilities: [{
    id: 'antimage_blink',
    sourceFingerprint: 'a'.repeat(64),
  }],
}

const candidateCatalog = {
  heroes: [
    { id: 'antimage', stats: { baseHealth: 200 } },
    { id: 'bex', stats: { baseHealth: 200 } },
  ],
  abilities: [
    { id: 'antimage_blink', sourceFingerprint: 'b'.repeat(64) },
    { id: 'bex_cosmic_horrors', sourceFingerprint: 'c'.repeat(64) },
  ],
}

const common = {
  pinnedRevision: 'a'.repeat(40),
  latestRevision: 'a'.repeat(40),
  gamePatch: '7.42a',
  patchNotes: {
    provider: 'Valve Dota 2 official gameplay patch notes',
    title: '7.42a Gameplay Patch',
    url: 'https://www.dota2.com/newsentry/example',
    publishedAt: '2026-11-24',
  },
  previousCatalog,
  candidateCatalog: previousCatalog,
  aliases: { abilities: {}, heroes: {} },
  profileCoverage: {
    abilityProfiles: 513,
    abilitiesNeedingReview: 0,
    heroProfiles: 128,
    heroesNeedingReview: 1,
  },
  checkedAt: '2026-12-19T12:00:00.000Z',
}

describe('read-only game-data upstream checker', () => {
  it('reports the current source pin without claiming that a patch was revalidated', () => {
    const report = buildUpstreamCheckReport(common)
    expect(report).toMatchObject({
      status: 'up_to_date',
      updateAvailable: false,
      gamePatch: '7.42a',
      safety: {
        requiresManualPatchReview: false,
        patchVersionChanged: false,
        sourceLockModified: false,
        generatedSnapshotModified: false,
        runtimeActivated: false,
      },
    })
    expect(report.changes.summary.abilitiesAdded).toBe(0)
    expect(report.changes.summary.heroesAdded).toBe(0)
  })

  it('flags a changed upstream revision and requires patch review without changing the patch lock', () => {
    const report = buildUpstreamCheckReport({
      ...common,
      latestRevision: 'b'.repeat(40),
      candidateCatalog,
      profileCoverage: {
        abilityProfiles: 514,
        abilitiesNeedingReview: 1,
        heroProfiles: 128,
        heroesNeedingReview: 1,
      },
    })
    expect(report).toMatchObject({
      status: 'pending_manual_source_review',
      updateAvailable: true,
      pinnedSourceRevision: 'a'.repeat(40),
      candidateSourceRevision: 'b'.repeat(40),
      gamePatch: '7.42a',
      safety: {
        requiresManualPatchReview: true,
        patchVersionChanged: false,
        sourceLockModified: false,
        generatedSnapshotModified: false,
        runtimeActivated: false,
      },
    })
    expect(report.changes.summary).toMatchObject({
      abilitiesAdded: 1,
      abilitySourceChanges: 1,
      heroesAdded: 1,
      heroNumericChanges: 1,
    })
  })

  it('keeps rename detection explicit instead of guessing by fuzzy IDs', () => {
    const renamedCatalog = {
      heroes: previousCatalog.heroes,
      abilities: [{
        id: 'antimage_new_blink',
        sourceFingerprint: 'b'.repeat(64),
      }],
    }
    const report = buildUpstreamCheckReport({
      ...common,
      latestRevision: 'c'.repeat(40),
      candidateCatalog: renamedCatalog,
      aliases: {
        abilities: { antimage_new_blink: ['antimage_blink'] },
        heroes: {},
      },
    })
    expect(report.changes.abilities.renamed).toEqual([
      { from: 'antimage_blink', to: 'antimage_new_blink' },
    ])
    expect(report.changes.summary.abilitiesRenamed).toBe(1)
    expect(renderUpstreamCheckMarkdown(report)).toContain(
      "'antimage_blink' → 'antimage_new_blink'",
    )
  })

  it('renders patch-review instructions and states that no files were modified', () => {
    const report = buildUpstreamCheckReport({
      ...common,
      latestRevision: 'b'.repeat(40),
      candidateCatalog,
    })
    const markdown = renderUpstreamCheckMarkdown(report)
    expect(markdown).toContain('Требуется ручная проверка источника')
    expect(markdown).toContain('gameplay patch notes Valve')
    expect(markdown).toContain('не меняла lock, snapshot, gameplay patch или runtime')
    expect(markdown).toContain('bex_cosmic_horrors')
    expect(markdown).toContain('antimage_blink (aaaaaaaaaa → bbbbbbbbbb)')
    expect(markdown).toContain('antimage.baseHealth: 120 → 200')
  })

  it('rejects malformed or partial source revisions', () => {
    expect(() => buildUpstreamCheckReport({
      ...common,
      latestRevision: 'not-a-commit',
    })).toThrow('full 40-character SHA')
  })
})
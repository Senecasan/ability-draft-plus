import { diffCatalogs } from './core.mjs'

// @DEV-GUIDE: Read-only summary of upstream catalogue drift. This module never
// promotes a source revision, gameplay patch, ability profile or mechanic fact.
// A changed upstream revision is a review trigger, not proof of a new Dota patch.

export function buildUpstreamCheckReport(args) {
  const {
    pinnedRevision,
    latestRevision,
    gamePatch,
    patchNotes,
    previousCatalog,
    candidateCatalog,
    aliases,
    profileCoverage,
    checkedAt = new Date().toISOString(),
  } = args

  if (!/^[a-f0-9]{40}$/i.test(pinnedRevision ?? '')) {
    throw new Error('Pinned Dotaconstants revision must be a full 40-character SHA')
  }
  if (!/^[a-f0-9]{40}$/i.test(latestRevision ?? '')) {
    throw new Error('Latest Dotaconstants revision must be a full 40-character SHA')
  }
  if (typeof gamePatch !== 'string' || !/^[0-9]+\.[0-9]+[a-z]?$/.test(gamePatch)) {
    throw new Error('A manually pinned gameplay patch is required')
  }

  const updateAvailable = pinnedRevision.toLowerCase() !== latestRevision.toLowerCase()
  const changes = diffCatalogs(previousCatalog, candidateCatalog, aliases)
  return {
    schemaVersion: 1,
    checkedAt,
    status: updateAvailable ? 'pending_manual_source_review' : 'up_to_date',
    updateAvailable,
    pinnedSourceRevision: pinnedRevision.toLowerCase(),
    candidateSourceRevision: latestRevision.toLowerCase(),
    gamePatch,
    patchNotes,
    changes,
    profileCoverage,
    safety: {
      requiresManualPatchReview: updateAvailable,
      patchVersionChanged: false,
      sourceLockModified: false,
      generatedSnapshotModified: false,
      runtimeActivated: false,
      note: updateAvailable
        ? 'A source revision changed. Verify Valve gameplay patch notes and inspect the catalogue diff before changing the source lock or generating a promoted snapshot.'
        : 'No source revision change was detected. No game-data files were modified.',
    },
  }
}

function describeList(values, limit = 30) {
  if (!Array.isArray(values) || values.length === 0) return '—'
  const visible = values.slice(0, limit).map((value) =>
    typeof value === 'string' ? value : value.id ?? value.from ?? JSON.stringify(value),
  )
  const suffix = values.length > limit ? '; и ещё ' + (values.length - limit) : ''
  return visible.map((value) => "'" + value + "'").join(', ') + suffix
}

function describeRenames(values, limit = 30) {
  if (!Array.isArray(values) || values.length === 0) return '—'
  const visible = values.slice(0, limit).map((value) =>
    "'" + value.from + "' → '" + value.to + "'",
  )
  const suffix = values.length > limit ? '; и ещё ' + (values.length - limit) : ''
  return visible.join(', ') + suffix
}

function describeAbilitySourceChanges(values, limit = 30) {
  if (!Array.isArray(values) || values.length === 0) return '—'
  const visible = values.slice(0, limit).map((value) =>
    value.id + ' (' + String(value.previous).slice(0, 10) + ' → ' + String(value.current).slice(0, 10) + ')',
  )
  const suffix = values.length > limit ? '; и ещё ' + (values.length - limit) : ''
  return visible.join(', ') + suffix
}

function describeHeroChanges(values, limit = 30) {
  if (!Array.isArray(values) || values.length === 0) return '—'
  const visible = values.slice(0, limit).map((value) =>
    value.heroId + '.' + value.field + ': ' +
    (value.previous ?? '—') + ' → ' + (value.current ?? '—'),
  )
  const suffix = values.length > limit ? '; и ещё ' + (values.length - limit) : ''
  return visible.join('; ') + suffix
}

export function renderUpstreamCheckMarkdown(report) {
  const summary = report.changes.summary
  const lines = [
    '# Dota game-data upstream check',
    '',
    report.updateAvailable
      ? '## Требуется ручная проверка источника'
      : '## Источник не изменился',
    '',
    '- Текущий gameplay patch lock: **' + report.gamePatch + '**',
    '- Valve patch notes: [' + (report.patchNotes?.title ?? 'не указаны') + '](' + (report.patchNotes?.url ?? '#') + ')',
    '- Закреплённая Dotaconstants revision: ' + report.pinnedSourceRevision,
    '- Кандидат Dotaconstants revision: ' + report.candidateSourceRevision,
    '- Время проверки: ' + report.checkedAt,
    '',
    '## Каталожные изменения относительно текущего snapshot',
    '',
    '| Область | Новые | Удалённые | Переименованные | Другие изменения |',
    '|---|---:|---:|---:|---:|',
    '| Способности | ' + summary.abilitiesAdded + ' | ' + summary.abilitiesRemoved + ' | ' + summary.abilitiesRenamed + ' | ' + summary.abilitySourceChanges + ' изменённых upstream-записей |',
    '| Герои | ' + summary.heroesAdded + ' | ' + summary.heroesRemoved + ' | ' + summary.heroesRenamed + ' | ' + summary.heroNumericChanges + ' числовых, ' + summary.heroSemanticChanges + ' семантических изменений |',
    '',
    'Профили способностей в candidate snapshot: ' + (report.profileCoverage?.abilityProfiles ?? '—') + '; непроверенные: ' + (report.profileCoverage?.abilitiesNeedingReview ?? '—') + '.',
    'Профили героев в candidate snapshot: ' + (report.profileCoverage?.heroProfiles ?? '—') + '; непроверенные: ' + (report.profileCoverage?.heroesNeedingReview ?? '—') + '.',
    '',
  ]

  if (report.updateAvailable) {
    lines.push(
      '### Новые способности',
      '',
      describeList(report.changes.abilities.added),
      '',
      '### Удалённые способности',
      '',
      describeList(report.changes.abilities.removed),
      '',
      '### Переименования способностей',
      '',
      describeRenames(report.changes.abilities.renamed),
      '',
      '### Изменённые upstream-записи способностей',
      '',
      describeAbilitySourceChanges(report.changes.abilities.sourceChanges),
      '',
      '### Новые модели героев',
      '',
      describeList(report.changes.heroes.added),
      '',
      '### Удалённые модели героев',
      '',
      describeList(report.changes.heroes.removed),
      '',
      '### Переименования моделей героев',
      '',
      describeRenames(report.changes.heroes.renamed),
      '',
      '### Изменения числовых характеристик героев',
      '',
      describeHeroChanges(report.changes.heroes.numericChanges),
      '',
      '### Семантические изменения моделей',
      '',
      describeHeroChanges(report.changes.heroes.semanticChanges),
      '',
      '## Следующие действия',
      '',
      '1. Сверить изменения с официальными gameplay patch notes Valve. Коммит Dotaconstants сам по себе не определяет версию игрового патча.',
      '2. Проверить, какие способности действительно доступны в Ability Draft; новые каталожные записи оставить в состоянии unknown до проверки.',
      '3. Проверить переименования, владельцев способностей и numeric/semantic изменения героев.',
      '4. Только после ручной проверки обновить resources/data/source/game-data.lock.json, выполнить npm run data:game:build и изучить patch diff.',
      '',
      '**Автоматизация не меняла lock, snapshot, gameplay patch или runtime.**',
    )
  } else {
    lines.push(
      'Изменений upstream revision не обнаружено. Ни lock, ни snapshot, ни runtime не изменялись.',
    )
  }
  return lines.join('\n')
}
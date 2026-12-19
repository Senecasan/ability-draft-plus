import { readFile } from 'node:fs/promises'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { validateCommunityMechanicReportDataset } from '../src/core/domain/community-mechanic-report-validator.ts'
import type { CommunityMechanicReportDataset } from '../src/core/domain/community-mechanic-report-model.ts'

async function main(): Promise<void> {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
  const datasetPath = resolve(root, 'resources/research/community_mechanic_reports.json')
  const dataset = JSON.parse(await readFile(datasetPath, 'utf8')) as CommunityMechanicReportDataset
  const result = validateCommunityMechanicReportDataset(dataset)

  if (!result.valid) {
    process.stderr.write('Community mechanic report validation failed:\\n')
    for (const issue of result.issues) {
      process.stderr.write('  ' + issue.path + ': ' + issue.message + '\\n')
    }
    process.exitCode = 1
    return
  }

  const claims = dataset.reports.flatMap((report) => report.claims)
  const pendingCount = claims.filter((claim) => claim.status === 'needs_reproduction').length
  const withoutPatchCount = dataset.reports.filter((report) => report.reportedPatch === null).length
  const matchIds = claims.filter((claim) => claim.matchId !== undefined).length
  process.stdout.write(
    'Community mechanic intake: ' +
      dataset.reports.length +
      ' Reddit threads, ' +
      claims.length +
      ' claims, ' +
      pendingCount +
      ' awaiting reproduction, ' +
      withoutPatchCount +
      ' threads without a reported patch, ' +
      matchIds +
      ' claims with a Match ID.\\n',
  )
}

main().catch((error: unknown) => {
  process.stderr.write(
    (error instanceof Error ? (error.stack ?? error.message) : String(error)) + '\\n',
  )
  process.exitCode = 1
})

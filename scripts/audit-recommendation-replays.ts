#!/usr/bin/env node
// @DEV-GUIDE: Offline CLI for replaying opt-in local recommendation snapshots.
// It is read-only with respect to capture files and does not initialize Electron or network services.
import { readFile, readdir, stat, mkdir, writeFile } from 'node:fs/promises'
import { basename, dirname, relative, resolve } from 'node:path'
import {
  auditRecommendationReplayFiles,
  formatRecommendationReplayAuditMarkdown,
  type RecommendationReplayAuditFile,
} from '../src/core/domain/recommendation-replay-audit.ts'

interface CliOptions {
  input: string
  output?: string
  format: 'json' | 'markdown'
}

function parseArgs(args: readonly string[]): CliOptions | null {
  let input: string | undefined
  let output: string | undefined
  let format: 'json' | 'markdown' = 'json'

  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index]
    if (argument === '--help' || argument === '-h') return null
    if (argument === '--input' || argument === '-i') {
      input = args[index + 1]
      index += 1
      continue
    }
    if (argument === '--output' || argument === '-o') {
      output = args[index + 1]
      index += 1
      continue
    }
    if (argument === '--format') {
      const value = args[index + 1]
      if (value !== 'json' && value !== 'markdown') {
        throw new Error('--format must be either json or markdown')
      }
      format = value
      index += 1
      continue
    }
    throw new Error('Unknown argument: ' + argument)
  }

  if (!input || input.startsWith('-')) {
    throw new Error('Missing required --input path')
  }
  return {
    input: resolve(input),
    ...(output ? { output: resolve(output) } : {}),
    format,
  }
}

async function collectReplayFiles(
  inputPath: string,
): Promise<Array<{ fileName: string; path: string }>> {
  const inputStat = await stat(inputPath)
  if (inputStat.isFile()) {
    if (!inputPath.toLowerCase().endsWith('.json')) {
      throw new Error('The input file must have a .json extension')
    }
    return [{ fileName: basename(inputPath), path: inputPath }]
  }
  if (!inputStat.isDirectory()) {
    throw new Error('The input path must be a JSON file or directory')
  }

  const result: Array<{ fileName: string; path: string }> = []

  async function visit(directory: string, depth: number): Promise<void> {
    if (depth > 8) throw new Error('Replay directory nesting exceeds the supported depth of 8')
    const entries = await readdir(directory, { withFileTypes: true })
    entries.sort((left, right) => left.name.localeCompare(right.name))

    for (const entry of entries) {
      const path = resolve(directory, entry.name)
      if (entry.isDirectory()) {
        await visit(path, depth + 1)
      } else if (
        entry.isFile() &&
        /^replay-.+\.json$/i.test(entry.name)
      ) {
        result.push({
          fileName: relative(inputPath, path).replace(/\\/g, '/'),
          path,
        })
      }
    }
  }

  await visit(inputPath, 0)
  return result
}

async function readReplayFiles(
  files: readonly { fileName: string; path: string }[],
): Promise<RecommendationReplayAuditFile[]> {
  const result: RecommendationReplayAuditFile[] = []
  for (const file of files) {
    try {
      const text = await readFile(file.path, 'utf8')
      try {
        result.push({ fileName: file.fileName, value: JSON.parse(text) as unknown })
      } catch {
        result.push({ fileName: file.fileName, readError: 'invalid_json' })
      }
    } catch {
      result.push({ fileName: file.fileName, readError: 'read_error' })
    }
  }
  return result
}

function usage(): string {
  return [
    'Usage:',
    '  npm run data:recommendation-replays:audit -- --input <directory-or-json-file> [options]',
    '',
    'Options:',
    '  -i, --input <path>     Required replay file or directory.',
    '  -o, --output <path>    Optional report output path.',
    '  --format <json|markdown>  Report format (default: json).',
    '  -h, --help             Show this help.',
    '',
    'The command only reads replay-*.json files from a directory. It does not',
    'modify captures, start Electron, contact the network, or count unmarked',
    'synthetic fixtures as accepted runtime captures.',
  ].join('\n')
}

async function main(): Promise<void> {
  const options = parseArgs(process.argv.slice(2))
  if (options === null) {
    process.stdout.write(usage() + '\n')
    return
  }

  const discovered = await collectReplayFiles(options.input)
  if (options.output && discovered.some((file) => file.path === options.output)) {
    throw new Error('Report output cannot overwrite an input replay file')
  }

  const files = await readReplayFiles(discovered)
  const report = auditRecommendationReplayFiles(files)
  const output =
    options.format === 'markdown'
      ? formatRecommendationReplayAuditMarkdown(report)
      : JSON.stringify(report, null, 2) + '\n'

  if (options.output) {
    await mkdir(dirname(options.output), { recursive: true })
    await writeFile(options.output, output, 'utf8')
    process.stdout.write('Replay audit report written: ' + options.output + '\n')
  } else {
    process.stdout.write(output)
  }

  process.stdout.write(
    'Accepted runtime captures: ' +
      report.summary.acceptedCaptureCount +
      '; exact replays: ' +
      report.summary.exactReplayCount +
      '; mismatches: ' +
      report.summary.replayMismatchCount +
      '; invalid/unverified files: ' +
      report.summary.invalidFileCount +
      '\n',
  )

  if (
    report.status !== 'replayable' ||
    report.summary.acceptedCaptureCount === 0 ||
    report.summary.replayMismatchCount > 0
  ) {
    process.exitCode = 1
  }
}

main().catch((error: unknown) => {
  process.stderr.write(
    (error instanceof Error ? error.message : String(error)) + '\n',
  )
  process.exitCode = 1
})

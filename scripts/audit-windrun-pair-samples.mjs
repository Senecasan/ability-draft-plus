#!/usr/bin/env node
// @DEV-GUIDE: Standalone read-only Windrun aggregate-data audit.
// It fetches source snapshots once, validates coverage and response consistency,
// compares pair-lift formulas, and writes a report without touching the application DB.

import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import {
  buildWindrunDataAuditReport,
  formatWindrunDataAuditMarkdown,
} from './lib/windrun-data-audit.mjs'

const DEFAULT_API_BASE = 'https://api.windrun.io/api/v2'
const REQUEST_TIMEOUT_MS = 30_000
const RUNTIME_ADDITIONS_PATH = 'resources/data/source/hero_database.runtime_additions.json'

const ENDPOINTS = [
  { key: 'staticAbilities', path: 'static/abilities', required: true, patchAware: false },
  { key: 'staticHeroes', path: 'static/heroes', required: true, patchAware: false },
  { key: 'staticPatches', path: 'static/patches', required: true, patchAware: false },
  { key: 'abilities', path: 'abilities', required: true, patchAware: true },
  { key: 'abilityHighSkill', path: 'ability-high-skill', required: true, patchAware: true },
  { key: 'heroes', path: 'heroes', required: false, patchAware: true },
  { key: 'abilityPairs', path: 'ability-pairs', required: true, patchAware: true },
  { key: 'abilityTriplets', path: 'ability-triplets', required: true, patchAware: true },
  { key: 'abilityShifts', path: 'ability-shifts', required: false, patchAware: true },
  { key: 'status', path: 'status', required: false, patchAware: false },
]

function parseArgs(args) {
  let patch
  let output
  let format = 'json'
  let apiBase = process.env.WINDRUN_API_BASE_URL ?? DEFAULT_API_BASE

  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index]
    if (argument === '--help' || argument === '-h') return null
    if (argument === '--patch' || argument === '-p') {
      patch = args[index + 1]
      index += 1
      if (!patch || patch.startsWith('-')) throw new Error('--patch requires a patch identifier')
      continue
    }
    if (argument === '--output' || argument === '-o') {
      output = args[index + 1]
      index += 1
      if (!output || output.startsWith('-')) throw new Error('--output requires a file path')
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
    if (argument === '--api-base') {
      apiBase = args[index + 1]
      index += 1
      if (!apiBase || apiBase.startsWith('-')) throw new Error('--api-base requires a URL')
      continue
    }
    throw new Error('Unknown argument: ' + argument)
  }

  const parsedBase = new URL(apiBase)
  if (parsedBase.protocol !== 'https:' && parsedBase.hostname !== 'localhost' && parsedBase.hostname !== '127.0.0.1') {
    throw new Error('--api-base must use HTTPS except for localhost development endpoints')
  }

  return {
    ...(patch ? { patch } : {}),
    ...(output ? { output: resolve(output) } : {}),
    format,
    apiBase: parsedBase.origin + parsedBase.pathname.replace(/\/$/, ''),
  }
}

function usage() {
  return [
    'Usage:',
    '  npm run data:windrun-audit -- [options]',
    '',
    'Options:',
    '  -p, --patch <patch>       Restrict statistical endpoints to one Dota patch.',
    '  -o, --output <path>       Write the report to a file instead of stdout.',
    '  --format <json|markdown>  Report format (default: json).',
    '  --api-base <url>          Override the API base URL.',
    '  -h, --help                Show this help.',
    '',
    'Environment:',
    '  WINDRUN_CLIENT_TAG        Optional provider client tag (sent as idf; never included in the report).',
    '  WINDRUN_API_BASE_URL      Optional API base URL override.',
    '',
    'The command only reads Windrun API v2 and the source-controlled runtime ability manifest.',
    'It never opens the app database, modifies files other than the requested report,',
    'or changes application scoring, candidate order, or overlay state.',
  ].join('\n')
}

async function loadRuntimeAbilityNames() {
  const manifestPath = resolve(RUNTIME_ADDITIONS_PATH)
  const raw = await readFile(manifestPath, 'utf8')
  const manifest = JSON.parse(raw)
  if (
    !manifest ||
    manifest.schemaVersion !== 1 ||
    !Array.isArray(manifest.abilities) ||
    !manifest.abilities.every((entry) => typeof entry?.name === 'string')
  ) {
    throw new Error('Runtime ability additions manifest has an unsupported shape')
  }
  return manifest.abilities.map((entry) => entry.name)
}

async function fetchEndpoint(endpoint, options) {
  const url = new URL(
    endpoint.path,
    options.apiBase.endsWith('/') ? options.apiBase : options.apiBase + '/',
  )
  if (endpoint.patchAware && options.patch) url.searchParams.set('patch', options.patch)
  if (options.clientTag) url.searchParams.set('idf', options.clientTag)

  const startedAt = Date.now()
  try {
    const response = await fetch(url, {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'ability-draft-plus-windrun-data-audit',
      },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })
    if (!response.ok) {
      return {
        ok: false,
        durationMs: Date.now() - startedAt,
        error: 'HTTP ' + response.status + ' ' + response.statusText,
      }
    }
    return {
      ok: true,
      durationMs: Date.now() - startedAt,
      payload: await response.json(),
    }
  } catch (error) {
    return {
      ok: false,
      durationMs: Date.now() - startedAt,
      error: error instanceof Error && error.name === 'TimeoutError'
        ? 'Request timed out'
        : 'Network request failed',
    }
  }
}

async function fetchAllEndpoints(options) {
  const results = await Promise.all(
    ENDPOINTS.map(async (endpoint) => [
      endpoint.key,
      await fetchEndpoint(endpoint, options),
    ]),
  )
  return Object.fromEntries(results)
}

async function writeReport(path, text) {
  await mkdir(dirname(path), { recursive: true })
  await writeFile(path, text, 'utf8')
}

async function main() {
  const options = parseArgs(process.argv.slice(2))
  if (options === null) {
    process.stdout.write(usage() + '\n')
    return
  }

  const runtimeAbilityNames = await loadRuntimeAbilityNames()
  const clientTag = process.env.WINDRUN_CLIENT_TAG ?? process.env.CLIENT_TAG
  const responses = await fetchAllEndpoints({
    apiBase: options.apiBase,
    patch: options.patch,
    ...(clientTag ? { clientTag } : {}),
  })
  const report = buildWindrunDataAuditReport({
    responses,
    apiBase: options.apiBase,
    patch: options.patch,
    runtimeAbilityNames,
    clientTagConfigured: Boolean(clientTag),
  })
  const output = options.format === 'markdown'
    ? formatWindrunDataAuditMarkdown(report)
    : JSON.stringify(report, null, 2) + '\n'

  if (options.output) {
    await writeReport(options.output, output)
    process.stderr.write('Windrun audit report written: ' + options.output + '\n')
  } else {
    process.stdout.write(output)
  }

  process.stderr.write(
    'Windrun audit status: ' + report.status +
    '; invalid checks: ' + report.dataQuality.summary.invalidRecordChecks +
    '; warnings: ' + report.dataQuality.summary.warningCount +
    '; patch scope: ' + (options.patch ?? 'aggregate') + '\n',
  )

  if (report.status !== 'complete' || report.dataQuality.summary.invalidRecordChecks > 0) {
    process.exitCode = 1
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((error) => {
    process.stderr.write(
      'Windrun data audit failed: ' +
      (error instanceof Error ? error.message : String(error)) +
      '\n',
    )
    process.exitCode = 1
  })
}

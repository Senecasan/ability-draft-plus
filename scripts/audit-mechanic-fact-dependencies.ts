#!/usr/bin/env node
import { readFile } from 'node:fs/promises'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { auditMechanicFactDependencies } from '../src/core/domain/mechanic-fact-dependency-audit.ts'
import type { MechanicFactDataset } from '../src/core/domain/mechanic-fact-model.ts'

async function main(): Promise<void> {
  const args = process.argv.slice(2)
  const strict = args.includes('--strict')
  if (args.some((arg) => arg !== '--strict')) {
    throw new Error('Only the optional --strict flag is supported.')
  }

  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
  const datasetPath = resolve(root, 'resources/data/mechanic_facts.json')
  const dataset = JSON.parse(await readFile(datasetPath, 'utf8')) as MechanicFactDataset
  const audit = auditMechanicFactDependencies(dataset)

  process.stdout.write(
    `Ability dependency source coverage: ${audit.resolvedReferenceCount}/${audit.referenceCount} references resolved; ${audit.unresolvedReferenceCount} references are missing source facts across ${audit.missingSourceAbilityNames.length} ability names.\n`,
  )

  if (audit.unresolvedReferences.length > 0) {
    const referencesByAbility = new Map<
      string,
      Array<{ dependentAbilityName: string; dependentFactId: string; referencePaths: readonly string[] }>
    >()
    for (const reference of audit.unresolvedReferences) {
      const current = referencesByAbility.get(reference.requiredAbilityName) ?? []
      current.push({
        dependentAbilityName: reference.dependentAbilityName,
        dependentFactId: reference.dependentFactId,
        referencePaths: reference.referencePaths,
      })
      referencesByAbility.set(reference.requiredAbilityName, current)
    }

    process.stdout.write('Missing source ability facts:\n')
    for (const abilityName of audit.missingSourceAbilityNames) {
      process.stdout.write(`  ${abilityName}\n`)
      for (const reference of referencesByAbility.get(abilityName) ?? []) {
        process.stdout.write(
          `    required by ${reference.dependentAbilityName} (${reference.dependentFactId}) at ${reference.referencePaths.join(', ')}\n`,
        )
      }
    }
  }

  if (strict && audit.unresolvedReferenceCount > 0) {
    process.stderr.write(
      `Strict dependency audit failed: ${audit.unresolvedReferenceCount} source ability fact references remain unresolved.\n`,
    )
    process.exitCode = 1
  }
}

main().catch((error: unknown) => {
  process.stderr.write(
    `${error instanceof Error ? (error.stack ?? error.message) : String(error)}\n`,
  )
  process.exitCode = 1
})

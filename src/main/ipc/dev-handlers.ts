import { ipcMain, app, shell } from 'electron'
import { spawn, execFile } from 'child_process'
import { mkdir, writeFile } from 'fs/promises'
import { existsSync, readFileSync, readdirSync } from 'fs'
import { join, resolve } from 'path'
import log from 'electron-log/main'
import type { AppStore } from '../store/app-store'
import type { DatabaseService } from '../services/database-service'
import { buildModelGapsPayload } from './ml-handlers'

// @DEV-GUIDE: Dev-only ML-pipeline cockpit (registered ONLY when !app.isPackaged;
// each handler double-checks). Image collection, dataset preparation, and upload
// live in this repository's training/ directory. The old diagnostic-cycle scripts
// still use the optional sibling ad_data_gather_script checkout.
//
// - dev:runGatherScript   — guided ability capture from a live Dota frame. The
//   operator confirms the 12 hero slots; no mouse/keyboard automation occurs.
// - dev:runModelsGather   — captures 48x48 hero tiles into userData/model-tiles.
// - dev:runDiagnosticCycle / dev:analyzeDiagnostics — legacy diagnostic tools;
//   these remain in the sibling checkout and are not part of this replacement.
// - dev:uploadDataset     — validates and uploads a prepared dataset using the
//   AWS CLI credential chain; no credentials are stored by the app.
// - dev:triggerRetrain    — dispatches train-model.yml only from an explicit
//   developer action; capture and upload do not trigger retraining.

const logger = log.scope('ipc-dev')

const GATHER_SCRIPT = 'gather_missing_data.py'
const DIAGNOSTIC_SCRIPT = 'diagnostic_draft_cycle.py'
const ANALYZER_SCRIPT = join('scripts', 'analyze-draft-diagnostics.mjs')
const UPLOAD_SCRIPT = 'upload_dataset.py'
// Fallback for consoles launched before AD_DATASET_BUCKET was set user-wide
const DEFAULT_DATASET_BUCKET = 'tiarinhino-ad-training-datasets'

function getGatherDir(): string {
  return resolve(app.getAppPath(), '..', 'ad_data_gather_script')
}

function getTrainingDir(): string {
  return resolve(app.getAppPath(), 'training')
}

/** A venv whose base interpreter was uninstalled fails with a confusing
 *  "did not find executable" error — validate pyvenv.cfg's home before trusting it. */
function isVenvHealthy(venvDir: string): boolean {
  const python = join(venvDir, 'Scripts', 'python.exe')
  const cfg = join(venvDir, 'pyvenv.cfg')
  if (!existsSync(python) || !existsSync(cfg)) return false
  try {
    const home = readFileSync(cfg, 'utf-8')
      .split(/\r?\n/)
      .find((line) => line.startsWith('home'))
      ?.split('=')[1]
      ?.trim()
    return home !== undefined && existsSync(home)
  } catch {
    return false
  }
}

function getPython(gatherDir: string): string {
  for (const venvName of ['.venv-capture', 'venv', 'venv_stable']) {
    const venvDir = join(gatherDir, venvName)
    if (isVenvHealthy(venvDir)) {
      return join(venvDir, 'Scripts', 'python.exe')
    }
  }
  return 'python'
}

/** Launch a process in a VISIBLE console the user can watch and Ctrl+C.
 *
 * A detached child of a GUI app gets NO console on Windows (DETACHED_PROCESS),
 * so a plain spawn runs the script invisibly. Route through \`cmd /c start\`,
 * which allocates a console window; the inner \`cmd /k\` keeps it open after
 * the script exits so its final output stays readable. */
/** Capture a (quick) script run's output for in-app display. */
function captureRun(
  exe: string,
  args: string[],
  cwd: string,
  timeoutMs: number,
): Promise<{ success: boolean; output?: string; error?: string }> {
  return new Promise((resolvePromise) => {
    execFile(
      exe,
      args,
      { cwd, timeout: timeoutMs, maxBuffer: 10 * 1024 * 1024 },
      (error, stdout, stderr) => {
        if (error) {
          const output = `${stdout}\n${stderr}`.trim()
          logger.error('Captured run failed', {
            args,
            error: error.message,
            outputTail: output.slice(-2000),
          })
          resolvePromise({
            success: false,
            error: error.killed ? 'Run timed out' : error.message,
            output,
          })
        } else {
          resolvePromise({ success: true, output: stdout.trim() })
        }
      },
    )
  })
}

function launchInConsole(exe: string, args: string[], cwd: string): void {
  const quotedArgs = args.map((a) => `"${a}"`).join(' ')
  const child = spawn(
    'cmd.exe',
    ['/d', '/s', '/c', `start "ADP ML pipeline" cmd /d /k ""${exe}" ${quotedArgs}"`],
    {
      cwd,
      detached: true,
      stdio: 'ignore',
      windowsVerbatimArguments: true,
      env: {
        ...process.env,
        AD_DATASET_BUCKET: process.env.AD_DATASET_BUCKET ?? DEFAULT_DATASET_BUCKET,
      },
    },
  )
  child.unref()
}

export function registerDevHandlers(appStore: AppStore, dbService: DatabaseService): void {
  ipcMain.handle(
    'dev:runGatherScript',
    async (_event, data: { dryRun: boolean; heroes?: string[]; purgeExisting?: boolean }) => {
      if (app.isPackaged) return { success: false, error: 'dev-only' }
      if (data.purgeExisting) {
        return {
          success: false,
          error:
            'Guided capture never deletes or archives existing samples. Existing data is preserved.',
        }
      }

      const trainingDir = getTrainingDir()
      if (!existsSync(join(trainingDir, GATHER_SCRIPT))) {
        return { success: false, error: 'In-repository collector not found at ' + trainingDir }
      }

      const payload = buildModelGapsPayload(appStore, dbService)
      if (!payload) {
        return { success: false, error: 'No model gaps detected — nothing to gather.' }
      }

      const invalid = (data.heroes ?? []).filter((hero) => !/^[a-z0-9_]+$/.test(hero))
      if (invalid.length > 0) {
        return { success: false, error: 'Invalid hero name(s): ' + invalid.join(', ') }
      }
      const missing = data.heroes?.length
        ? payload.missing.filter((item) => item.hero !== null && data.heroes?.includes(item.hero))
        : payload.missing
      if (missing.length === 0) {
        return {
          success: false,
          error: data.heroes?.length
            ? 'No model gaps were found for the selected heroes.'
            : 'No capture targets were found.',
        }
      }

      const dataDir = join(app.getPath('userData'), 'training-data')
      await mkdir(dataDir, { recursive: true })
      const gapsPath = join(dataDir, 'model-gaps.json')
      const captureDir = join(dataDir, 'ability-captures')
      await writeFile(gapsPath, JSON.stringify({ ...payload, missing }, null, 2), 'utf-8')

      const args = [
        GATHER_SCRIPT,
        '--gaps-file',
        gapsPath,
        '--output-dir',
        captureDir,
        '--capture-url',
        'http://127.0.0.1:58874',
      ]
      if (data.heroes?.length) args.push('--heroes', data.heroes.join(','))

      if (data.dryRun) {
        return captureRun(getPython(trainingDir), [...args, '--dry-run'], trainingDir, 120_000)
      }

      launchInConsole(getPython(trainingDir), args, trainingDir)
      logger.info('Guided ability collector launched', { targets: missing.length, captureDir })
      return {
        success: true,
        output:
          'Guided capture launched in a separate console (' +
          missing.length +
          ' ability target(s)). ' +
          'Keep Dota 2 in Ability Draft. The tool asks you to confirm all 12 hero positions before each capture; it does not control mouse or keyboard.',
      }
    },
  )

  ipcMain.handle(
    'dev:runModelsGather',
    async (_event, data: { dryRun: boolean; sets?: number; heroes?: string[] }) => {
      if (app.isPackaged) return { success: false, error: 'dev-only' }

      const trainingDir = getTrainingDir()
      if (!existsSync(join(trainingDir, GATHER_SCRIPT))) {
        return { success: false, error: 'In-repository collector not found at ' + trainingDir }
      }
      const sets = data.sets ?? 24
      if (!Number.isInteger(sets) || sets < 1 || sets > 100) {
        return { success: false, error: 'Sets must be an integer between 1 and 100.' }
      }
      const invalid = (data.heroes ?? []).filter((hero) => !/^[a-z0-9_]+$/.test(hero))
      if (invalid.length > 0) {
        return { success: false, error: 'Invalid hero name(s): ' + invalid.join(', ') }
      }

      const exportDir = join(app.getPath('userData'), 'model-tiles')
      const args = [
        GATHER_SCRIPT,
        '--mode',
        'models',
        '--sets',
        String(sets),
        '--models-export-dir',
        exportDir,
        '--capture-url',
        'http://127.0.0.1:58874',
      ]
      if (data.heroes?.length) args.push('--heroes', data.heroes.join(','))

      if (data.dryRun) {
        return captureRun(getPython(trainingDir), [...args, '--dry-run'], trainingDir, 60_000)
      }

      launchInConsole(getPython(trainingDir), args, trainingDir)
      logger.info('Guided model-tile collector launched', { sets, exportDir })
      return {
        success: true,
        output:
          'Guided model-tile capture launched (' +
          sets +
          ' unique tile(s) per hero). ' +
          'Confirm the 12 hero positions for each frame; 48x48 model tiles are stored separately from ability-classifier data.',
      }
    },
  )

  ipcMain.handle(
    'dev:runDiagnosticCycle',
    async (_event, data: { dryRun: boolean; iterations?: number; pickTimeS?: number }) => {
      if (app.isPackaged) return { success: false, error: 'dev-only' }

      const gatherDir = getGatherDir()
      if (!existsSync(join(gatherDir, DIAGNOSTIC_SCRIPT))) {
        return {
          success: false,
          error: `Diagnostic script not found at ${gatherDir}`,
        }
      }
      const iterations = data.iterations ?? 3
      if (!Number.isInteger(iterations) || iterations < 0 || iterations > 50) {
        return {
          success: false,
          error: 'Iterations must be an integer between 0 (full pass) and 50.',
        }
      }
      // 0 = no timer commands: the lobby runs the game's own defaults
      // (60s prep / 7s pick / 5s round break) — the real-match cadence
      const pickTimeS = data.pickTimeS ?? 0
      if (
        !Number.isInteger(pickTimeS) ||
        pickTimeS < 0 ||
        (pickTimeS > 0 && pickTimeS < 3) ||
        pickTimeS > 120
      ) {
        return {
          success: false,
          error: 'Pick time must be 0 (game defaults) or 3-120 seconds.',
        }
      }

      const args = [
        DIAGNOSTIC_SCRIPT,
        '--iterations',
        String(iterations),
        '--pick-time',
        String(pickTimeS),
      ]
      if (data.dryRun) {
        return captureRun(getPython(gatherDir), [...args, '--dry-run'], gatherDir, 60_000)
      }

      launchInConsole(getPython(gatherDir), args, gatherDir)
      logger.info('Diagnostic draft cycle launched in console', { iterations })
      return {
        success: true,
        output:
          'Launched in a separate console window. KEEP THIS APP RUNNING with the ' +
          'overlay activated and experimental auto-rescan enabled — it records the ' +
          'scan diagnostics the analyzer needs. Analyze when the run finishes.',
      }
    },
  )

  ipcMain.handle('dev:analyzeDiagnostics', async () => {
    if (app.isPackaged) return { success: false, error: 'dev-only' }

    const runsDir = join(getGatherDir(), 'diagnostic_runs')
    let latest: string | null = null
    try {
      const runs = readdirSync(runsDir)
        .filter((d) => d.startsWith('run-'))
        .sort()
      latest = runs.length > 0 ? join(runsDir, runs[runs.length - 1]) : null
    } catch {
      latest = null
    }
    if (!latest) {
      return { success: false, error: `No diagnostic runs found in ${runsDir}` }
    }

    const result = await captureRun(
      'node',
      [ANALYZER_SCRIPT, '--run', latest],
      app.getAppPath(),
      120_000,
    )
    if (result.success) {
      const report = join(latest, 'report.html')
      if (existsSync(report)) void shell.openPath(report)
      logger.info('Diagnostics analyzed', { run: latest })
      return { success: true, output: `${result.output ?? ''}\nOpened ${report}`.trim() }
    }
    return result
  })

  ipcMain.handle('dev:uploadDataset', async () => {
    if (app.isPackaged) return { success: false, error: 'dev-only' }

    const trainingDir = getTrainingDir()
    if (!existsSync(join(trainingDir, UPLOAD_SCRIPT))) {
      return { success: false, error: 'In-repository uploader not found at ' + trainingDir }
    }

    const dataDir = join(app.getPath('userData'), 'training-data', 'dataset')
    if (!existsSync(dataDir)) {
      return {
        success: false,
        error:
          'Prepared dataset not found at ' +
          dataDir +
          '. Run prepare_dataset.py first and review its manifest.',
      }
    }

    const archiveDir = join(app.getPath('userData'), 'training-data', 'archives')
    launchInConsole(
      getPython(trainingDir),
      [UPLOAD_SCRIPT, '--data-dir', dataDir, '--archive-dir', archiveDir],
      trainingDir,
    )
    logger.info('Validated dataset uploader launched', { dataDir })
    return {
      success: true,
      output:
        'Dataset uploader launched. Review the archive summary and destination, ' +
        'then type UPLOAD in the console to confirm the S3 transfer; AWS credentials ' +
        'are read from your local AWS CLI configuration.',
    }
  })

  ipcMain.handle(
    'dev:triggerRetrain',
    async (_event, data: { datasetVersion: string; fineTune: boolean }) => {
      if (app.isPackaged) return { success: false, error: 'dev-only' }

      const version = data.datasetVersion.trim()
      if (!/^\d+$/.test(version)) {
        return { success: false, error: 'Dataset version must be a number.' }
      }

      return new Promise((resolvePromise) => {
        execFile(
          'gh',
          [
            'workflow',
            'run',
            'train-model.yml',
            '-f',
            `dataset_version=${version}`,
            '-f',
            `fine_tune=${data.fineTune}`,
          ],
          { cwd: app.getAppPath(), timeout: 30_000 },
          (error, stdout, stderr) => {
            if (error) {
              logger.error('Workflow dispatch failed', { error: error.message, stderr })
              resolvePromise({
                success: false,
                error: stderr.trim() || error.message,
              })
            } else {
              logger.info('Retrain workflow dispatched', { version })
              resolvePromise({ success: true, output: stdout.trim() })
            }
          },
        )
      })
    },
  )
}

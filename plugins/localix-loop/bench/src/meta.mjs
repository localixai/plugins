// What a results file says about how it was measured.

import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { cpus, platform, release } from 'node:os'
import { join } from 'node:path'
import { RALPH_DIR, ROOT } from './approaches.mjs'

export function managedPlugins() {
  // managed-settings.json and its drop-in folder, where Claude Code reads them on macOS and Linux.
  const dir = platform() === 'darwin' ? '/Library/Application Support/ClaudeCode' : '/etc/claude-code'
  const files = [join(dir, 'managed-settings.json')]
  try {
    files.push(...readdirSync(join(dir, 'managed-settings.d')).filter((name) => name.endsWith('.json')).map((name) => join(dir, 'managed-settings.d', name)))
  } catch {
    // no drop-in folder
  }
  const enabled = new Set()
  for (const file of files) {
    try {
      const plugins = JSON.parse(readFileSync(file, 'utf8')).enabledPlugins ?? {}
      for (const [name, on] of Object.entries(plugins)) if (on) enabled.add(name)
    } catch {
      // missing or unreadable: nothing enabled from it
    }
  }
  return [...enabled]
}

const version = (command, args) => spawnSync(command, args, { encoding: 'utf8' }).stdout.trim()

export function benchMeta({ date, label, model }) {
  return {
    date,
    label,
    model,
    claudeCode: version('claude', ['--version']),
    node: process.version,
    machine: `${cpus()[0]?.model ?? 'unknown'} · ${platform()} ${release()}`,
    // Plugins a managed policy loads into every session, whatever the flags: the same for each approach.
    managedPlugins: managedPlugins(),
    // The plugin as measured: its commit, and whether the working tree differed from it.
    // The results the bench writes are left out: they change during every run.
    plugin: `${version('git', ['-C', ROOT, 'rev-parse', '--short', 'HEAD'])}${version('git', ['-C', ROOT, 'status', '--porcelain', '--', '.', ':!bench/results']) ? '+changes' : ''}`,
    ralphLoop: existsSync(join(RALPH_DIR, '..', '..', 'COMMIT')) ? readFileSync(join(RALPH_DIR, '..', '..', 'COMMIT'), 'utf8').trim() : undefined,
  }
}

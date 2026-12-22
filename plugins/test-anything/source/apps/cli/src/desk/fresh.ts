/**
 * A throwaway twin for one session: cloned from a stopped base twin (the clone copies only what
 * changes, about 20 seconds to a ready desktop), removed when the session ends. Apps keep state
 * between launches (history, open panels), so a replay that must see what the recording saw
 * starts from the same disk. macOS allows two running VMs, so sessions on clones run one or two
 * at a time.
 */
import { StepError } from '../driver.ts'
import { run } from '../sys.ts'

async function twin(args: readonly string[]): Promise<void> {
  const ran = await run(['twin', ...args])
  if (ran.code !== 0) throw new StepError(`twin ${args.join(' ')}: ${ran.stderr.trim()}`)
}

/** A running clone of `base`; its name. */
export async function cloneTwin(base: string): Promise<string> {
  const name = `${base}-run-${process.pid}-${Date.now() % 100_000}`
  await twin(['create', name, '--from', base])
  try {
    await twin(['up', name, '--wait', '--timeout', '180000'])
  } catch (error) {
    await removeTwin(name)
    throw error
  }
  return name
}

/** Stops and removes a clone, whatever state it is in. */
export async function removeTwin(name: string): Promise<void> {
  await run(['twin', 'down', name, '--force'])
  await run(['twin', 'rm', name])
}

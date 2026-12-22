/**
 * The Windows desk: an app on a Windows machine attached to twin by its screen (twin's docs,
 * "Windows, by its screen"). twin runs no agent there, so commands go through the shell the target
 * names (`ssh -p 2222 me@127.0.0.1`, PowerShell at the other end). The tester works by the screen:
 * `run` is PowerShell in SSH's own session, which has no desktop, so UI Automation finds no window
 * there; it reads files, logs and processes.
 * A program started over SSH would land in SSH's own session, out of sight, so the app is started
 * on the signed-in desktop through a one-off scheduled task.
 */
import type { Desk, Where } from '../desk/desk.ts'
import { StepError } from '../driver.ts'
import { run } from '../sys.ts'

/** Splits the shell command's words, keeping quoted ones whole. */
function words(command: string): string[] {
  return [...command.matchAll(/"([^"]*)"|'([^']*)'|(\S+)/g)].map(
    (match) => match[1] ?? match[2] ?? match[3] ?? '',
  )
}

/** A PowerShell string literal. */
const quoted = (text: string): string => `'${text.replaceAll("'", "''")}'`

/** PowerShell that starts a program on the signed-in desktop and returns at once. */
export function startOnDesktop(app: string): string {
  return [
    `$a = New-ScheduledTaskAction -Execute ${quoted(app)}`,
    '$p = New-ScheduledTaskPrincipal -UserId $env:USERNAME -LogonType Interactive -RunLevel Limited',
    'Register-ScheduledTask -TaskName test-anything-open -Action $a -Principal $p -Force | Out-Null',
    'Start-ScheduledTask -TaskName test-anything-open',
    'Start-Sleep -Milliseconds 800',
    'Unregister-ScheduledTask -TaskName test-anything-open -Confirm:$false',
  ].join('; ')
}

/** The desk for an app on a Windows machine; `app` is a program or an app id. */
export function windowsDesk(where: Where): Promise<Desk> {
  const shell = where.target.shell
  if (shell === undefined)
    return Promise.reject(new StepError('a Windows app needs shell: how to reach PowerShell there'))
  const powershell = async (script: string, timeoutMs = 120_000): Promise<string> => {
    const ran = await run([...words(shell), script], { timeoutMs })
    if (ran.code !== 0) throw new StepError(ran.stderr.trim() || ran.stdout.trim() || 'failed')
    return ran.stdout
  }
  return Promise.resolve({
    async launch(app, prepare) {
      await powershell(startOnDesktop(app), 30_000)
      if (prepare !== undefined) await powershell(prepare)
    },
    run: (command) => powershell(command),
  })
}

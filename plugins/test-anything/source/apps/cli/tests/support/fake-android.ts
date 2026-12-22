/**
 * A pretend `twin` and `adb` on a temporary PATH that log every call, so the Android lane's care of
 * the device (what it starts, sets, forwards and puts back) is tested without an emulator.
 */
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

export interface Fake {
  readonly dir: string
  /** Every call, one line each: `twin <args>` or `adb <args>`. */
  calls(): string[]
}

const TWIN = (dir: string, state: string): string => `#!/bin/sh
echo "twin $*" >> "${dir}/calls"
case "$1" in
  list) echo '[{"name":"droid","os":"android","state":"${state}"},{"name":"mac","os":"macos","state":"stopped"}]' ;;
  sh) echo "$*" | sed -n 's/.*ta_marker \\(ta-[0-9]*\\).*/\\1/p' > "${dir}/marker.new"; [ -s "${dir}/marker.new" ] && mv "${dir}/marker.new" "${dir}/marker" ;;
esac
exit 0
`

const ADB = (dir: string): string => `#!/bin/sh
echo "adb $*" >> "${dir}/calls"
case "$*" in
  devices) printf 'List of devices attached\\nemulator-5556\\tdevice\\nemulator-5554\\tdevice\\n' ;;
  "-s emulator-5554 shell settings get global ta_marker") cat "${dir}/marker" ;;
  "-s emulator-5556 shell settings get global ta_marker") echo null ;;
  *"wm size; wm density") printf 'Physical size: 1080x2400\\nPhysical density: 420\\n' ;;
  *"cat /proc/net/unix") echo '0000: 00000002 @chrome_devtools_remote' ;;
esac
exit 0
`

/** Puts fakes first on the PATH; the twin `droid` is in `state`. */
export function installFakes(state: 'running' | 'stopped'): Fake {
  const dir = mkdtempSync(join(tmpdir(), 'ta-fake-android-'))
  writeFileSync(join(dir, 'calls'), '')
  for (const [name, body] of [
    ['twin', TWIN(dir, state)],
    ['adb', ADB(dir)],
  ] as const) {
    writeFileSync(join(dir, name), body)
    chmodSync(join(dir, name), 0o755)
  }
  process.env['PATH'] = `${dir}:${process.env['PATH'] ?? ''}`
  return { dir, calls: () => readFileSync(join(dir, 'calls'), 'utf8').trim().split('\n') }
}

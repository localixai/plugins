/**
 * The parts of the twin desks that need no twin: which target an address names on each system,
 * the name AT-SPI knows a Linux app by, and how a Windows app is started on the signed-in desktop.
 */
import { describe, expect, test } from 'bun:test'

import { inputText } from '../src/android/desk.ts'
import { crashLine } from '../src/desk/crash.ts'
import { appName } from '../src/linux/desk.ts'
import { targetOf, twinOf } from '../src/target.ts'
import { startOnDesktop } from '../src/windows/desk.ts'

describe('targets on a twin', () => {
  test('twin:NAME:APP names the twin and the app; a URL names none', () => {
    expect(twinOf('twin:pixel:com.example.shop')).toEqual({
      twin: 'pixel',
      app: 'com.example.shop',
    })
    expect(twinOf('twin:box:gnome-calculator --mode basic')?.app).toBe(
      'gnome-calculator --mode basic',
    )
    expect(twinOf('https://example.com')).toBeUndefined()
  })
  test('the driver is the system twin reported, with a look sized for it', () => {
    const phone = targetOf({ address: 'twin:pixel:com.example.shop' }, 'android')
    expect(phone).toMatchObject({ driver: 'android', twin: 'pixel', address: 'com.example.shop' })
    expect(phone.viewport.height).toBeGreaterThan(phone.viewport.width)
    expect(targetOf({ address: 'twin:mac:Calculator' }, 'macos').driver).toBe('macos')
  })
  test('a Windows app needs the shell that reaches PowerShell', () => {
    expect(() => targetOf({ address: 'twin:win:notepad.exe' }, 'windows')).toThrow(/shell/)
    const win = targetOf(
      { address: 'twin:win:notepad.exe', shell: 'ssh -p 2222 me@127.0.0.1' },
      'windows',
    )
    expect(win).toMatchObject({ driver: 'windows', shell: 'ssh -p 2222 me@127.0.0.1' })
  })
})

describe('desks', () => {
  test('a Linux app is known by its program name', () => {
    expect(appName('mousepad')).toBe('mousepad')
    expect(appName('/usr/bin/gnome-calculator --mode basic')).toBe('gnome-calculator')
    expect(appName('org.xfce.mousepad.desktop')).toBe('org.xfce.mousepad')
  })
  test('a Windows app starts on the desktop through a task, its name quoted for PowerShell', () => {
    const script = startOnDesktop("C:\\Apps\\Bob's Notes.exe")
    expect(script).toContain("-Execute 'C:\\Apps\\Bob''s Notes.exe'")
    expect(script).toContain('-LogonType Interactive')
    expect(script).toContain('Unregister-ScheduledTask')
  })
})

describe('text on Android', () => {
  test('is one shell word with spaces as %s', () => {
    expect(inputText("it's a b")).toBe("input text 'it'\\''s%sa%sb'")
    expect(inputText('abc')).toBe("input text 'abc'")
  })
  test('that input cannot type is named, not lost', () => {
    expect(() => inputText('привет')).toThrow(/cannot type/)
    expect(() => inputText('50%s')).toThrow(/cannot type/)
  })
})

describe('a crash on an iPhone', () => {
  test('names the exception and the first frames of the report', () => {
    const report = `{"bundleID":"com.x"}\n${JSON.stringify({
      exception: { type: 'EXC_BREAKPOINT', signal: 'SIGTRAP' },
      faultingThread: 0,
      threads: [
        {
          frames: [
            { symbol: 'Shop.order()' },
            { symbol: '<deduplicated_symbol>' },
            { symbol: 'Button.tap()' },
          ],
        },
      ],
    })}`
    expect(crashLine('com.x', report, '/r.ips')).toBe(
      'crash: com.x: EXC_BREAKPOINT SIGTRAP at Shop.order() < Button.tap() (/r.ips)',
    )
    expect(crashLine('com.x', 'not a report', '/r.ips')).toBe('crash: com.x (/r.ips)')
  })
})

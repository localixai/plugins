/** What an agent is told of the tool: all of it reaches every client, and nothing in it is of what a system cannot do. */
import { expect, test } from 'bun:test'

import { appTool } from '@computer-use/tool'

import { MACOS } from '../src/index.ts'

test('no client cuts it off before its end, where what waits for the person stands', () => {
  const { description } = appTool(MACOS)
  // Some cut it at 4096, and put words of their own in place of what is gone.
  expect(new TextEncoder().encode(description).length).toBeLessThan(4050)
  expect(description).toEndWith('the shell for this.')
})

test('what a system cannot do is not in it', () => {
  const { description } = appTool({ ...MACOS, commands: null, over: null })
  expect(description).not.toMatch(/Application\(|system\.|null/)
  expect(appTool(MACOS).description).toMatch(/Application\('Mail'\)[^]*system\.click/)
})

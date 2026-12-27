import { expect, test } from 'claude-code/testing'
import type { SessionMessage } from 'claude-code'
import { slide } from '../../hooks/window'

// Turns of talk with little to elide, as in window.test.ts: a prompt, one small read, a long answer.
function talk(turns: number): SessionMessage[] {
  return [...Array(turns).keys()].flatMap((i): SessionMessage[] => [
    { role: 'user', text: `step ${i}: change the parser ${'p'.repeat(4_000)}`, toolUses: [] },
    { role: 'assistant', text: '', toolUses: [{ tool_use_id: `r${i}`, tool: 'Read', input: { file_path: `/src/m${i}.ts` } }] },
    { role: 'user', text: '', toolUses: [], toolResults: [{ tool_use_id: `r${i}`, text: 'short', isError: false }] },
    { role: 'assistant', text: `done ${i} ${'a'.repeat(30_000)}`, toolUses: [] },
  ])
}

const paired = (ms: readonly SessionMessage[]) => {
  const calls = new Set(ms.flatMap(m => m.toolUses.map(u => u.tool_use_id)))
  return ms.every(m => (m.toolResults ?? []).every(res => calls.has(res.tool_use_id)))
}
const has = (ms: readonly SessionMessage[], id: string) => ms.some(m => m.toolUses.some(u => u.tool_use_id === id))

// A call with no result anywhere, before prompts answered since, is lost, not running: it used to stop
// every turn from going for the rest of the session.
test('a call that never got a result does not stop the oldest turns from going', async () => {
  const messages = talk(13)
  messages.splice(1, 0, { role: 'assistant', text: '', toolUses: [{ tool_use_id: 'lost', tool: 'Bash', input: { command: 'make' } }] })
  const out = slide(messages, 50_000, 1 / 4)!
  expect(out.turns > 0).toBe(true)
  expect(has(out.messages, 'lost')).toBe(false)
  expect(paired(out.messages)).toBe(true)
})

// TD-014: a call may still run while the person types; until a prompt after it is answered, no cut passes it.
test('a call behind a prompt not answered yet stays, word for word', async () => {
  const messages = talk(13)
  messages.splice(-4, 4, { role: 'assistant', text: '', toolUses: [{ tool_use_id: 'fly', tool: 'Bash', input: { command: 'sleep 9' } }] }, { role: 'user', text: 'and the docs too', toolUses: [] })
  const out = slide(messages, 50_000, 1 / 4)!
  expect(out.messages.flatMap(m => m.toolUses).find(u => u.tool_use_id === 'fly')?.input.command).toBe('sleep 9')
  expect(paired(out.messages)).toBe(true)
})

// A prompt queued while a response runs is written among its rows: the response goes on with its
// calls, and one call's result may come after the prompt. Until a response ends after that prompt
// (an assistant row with no call), a call before it with no result may still be running.
function queued(): SessionMessage[] {
  const big = (c: string) => c.repeat(40_000)
  const read = (id: string, file: string): SessionMessage[] => [
    { role: 'assistant', text: '', toolUses: [{ tool_use_id: id, tool: 'Read', input: { file_path: file } }] },
    { role: 'user', text: '', toolUses: [], toolResults: [{ tool_use_id: id, text: big('r'), isError: false }] },
  ]
  return [
    { role: 'user', text: `build it ${big('b')}`, toolUses: [] },
    { role: 'assistant', text: '', toolUses: [{ tool_use_id: 't_long', tool: 'Agent', input: { prompt: 'write the parser' } }] },
    ...read('t_fast', '/src/a.ts'),
    { role: 'user', text: `also the docs ${big('d')}`, toolUses: [] },
    ...read('t3', '/docs/a.md'),
    ...read('t4', '/docs/b.md'),
    ...read('t5', '/docs/c.md'),
  ]
}

test('a call still running when a prompt is queued is not cut away from its result to come', async () => {
  const messages = queued()
  const out = slide(messages, 25_000, 1 / 4)
  const kept = out?.messages ?? messages
  expect(kept.flatMap(m => m.toolUses).find(u => u.tool_use_id === 't_long')?.input.prompt).toBe('write the parser')
  expect(paired(kept)).toBe(true)
})

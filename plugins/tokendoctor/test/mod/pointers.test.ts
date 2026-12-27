import { expect, test } from 'claude-code/testing'
import type { SessionMessage } from 'claude-code'
import { conversation, MARKER, NOTE, usage } from './conversation'

test('a pointer names what it was only where its call no longer does', { options: { slide: true } }, async ($, on) => {
  // A Bash call with a long command: the command goes with its output, so the pointer has to say it.
  const long: SessionMessage[] = [
    { role: 'assistant', text: '', toolUses: [{ tool_use_id: 'b1', tool: 'Bash', input: { command: `node -e "${'x'.repeat(900)}"` } }], handle: 'h-b1' },
    { role: 'user', text: '', toolUses: [], toolResults: [{ tool_use_id: 'b1', text: 'y'.repeat(20_000), isError: false }], handle: 'h-rb1' },
  ]
  const messages = [...conversation(1), ...long, ...conversation(75, 20_000, 'n').slice(1)]
  usage(on, messages, 390_000)
  const out = (await $.session.compact({ trigger: 'auto', messages })).messages!
  expect(out[4]!.toolResults![0]!.text).toBe(`[${MARKER}: 20000 characters of Bash output.]`)
})

test('the note stands on the first pointer left when the turn that had it goes; an older session keeps its own', { options: { slide: true } }, async ($, on) => {
  const old = `[${MARKER}: 9000 characters of Read of /src/a.b/c.py. You saw this output in full when the call ran; it was removed from the conversation afterwards.]`
  const read1 = (id: string, text: string): SessionMessage[] => [
    { role: 'assistant', text: '', toolUses: [{ tool_use_id: id, tool: 'Read', input: { file_path: `/src/${id}.py` } }], handle: `h-${id}` },
    { role: 'user', text: '', toolUses: [], toolResults: [{ tool_use_id: id, text, isError: false }], handle: `h-r-${id}` },
  ]
  const prompt: SessionMessage = { role: 'user', text: 'Go on', toolUses: [], handle: 'h-p' }
  const set = usage(on, [], 390_000)
  // An earlier slide's short pointer, its note gone with the turn removed since: the note comes back on it.
  const bare = [prompt, ...read1('a', `[${MARKER}: 9000 characters of Read of /src/a.b/c.py.]`), ...conversation(75, 20_000, 'n').slice(1)]
  set(bare, 390_000)
  const out = (await $.session.compact({ trigger: 'auto', messages: bare })).messages!
  expect(out[2]!.toolResults![0]!.text).toBe(`[${MARKER}: 9000 characters of Read of /src/a.b/c.py. ${NOTE}]`)
  // One from a session 0.8.0 slid carries its own words: nothing is added to it, and nothing after it needs a note.
  await $.session.start({ source: 'resume' } as never).catch(() => {})
  const resumed = [prompt, ...read1('a', old), ...conversation(75, 20_000, 'm').slice(1)]
  set(resumed, 390_000)
  const again = (await $.session.compact({ trigger: 'auto', messages: resumed })).messages!
  expect(again[2]!.toolResults![0]!.text).toBe(old)
  expect(again.some(m => m.toolResults?.some(x => x.text.includes(NOTE)))).toBe(false)
})

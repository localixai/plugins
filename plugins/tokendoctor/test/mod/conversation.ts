// A conversation for the slide's tests, and the engine's usage beneath it. Not a test file itself.
import type { ContextCategory, On, SessionCompacted, SessionContextBreakdown, SessionMessage } from 'claude-code'

export const MARKER = 'elided by tokendoctor to save context'
export const NOTE =
  'You saw every output marked like this in full when its call ran; it was removed from the conversation afterwards. ' +
  'What you wrote after it was written from the full text and stays true. Call the tool again only if you need its exact text now.'
export const THRESHOLD = 387_000

// A conversation of `reads` Read calls, each answered with `output` characters (20,000: 5,000 tokens at
// four characters a token), after one prompt; every message carries a handle as the engine's would.
export function conversation(reads: number, output = 20_000, prefix = ''): SessionMessage[] {
  const messages: SessionMessage[] = [{ role: 'user', text: 'Find why the median test fails', toolUses: [], handle: 'h-prompt' }]
  for (let i = 0; i < reads; i++) messages.push(...read(`${prefix}t${i}`, `/src/${prefix}f${i}.py`, output))
  return messages
}

export function read(id: string, file: string, output = 20_000): SessionMessage[] {
  return [
    { role: 'assistant', text: '', toolUses: [{ tool_use_id: id, tool: 'Read', input: { file_path: file } }], handle: `h-a-${id}` },
    { role: 'user', text: '', toolUses: [], toolResults: [{ tool_use_id: id, text: 'x'.repeat(output), isError: false }], handle: `h-r-${id}` },
  ]
}

// An Edit that writes 20,000 characters, and its short answer.
export function edit(id: string, file: string): SessionMessage[] {
  return [
    { role: 'assistant', text: '', toolUses: [{ tool_use_id: id, tool: 'Edit', input: { file_path: file, old_string: 'a', new_string: 'y'.repeat(20_000) } }], handle: `h-${id}` },
    { role: 'user', text: '', toolUses: [], toolResults: [{ tool_use_id: id, text: 'ok', isError: false }], handle: `h-r-${id}` },
  ]
}

export const SUMMARY: SessionCompacted = { messages: [{ role: 'user', text: 'summary', toolUses: [] }] }

export const size = (ms: readonly SessionMessage[]) =>
  ms.reduce((n, m) => n + m.text.length + m.toolUses.reduce((a, u) => a + u.tool.length + JSON.stringify(u.input).length, 0) + (m.toolResults ?? []).reduce((a, r) => a + r.text.length, 0), 0)

export const elidedIds = (ms: readonly SessionMessage[]) =>
  ms.flatMap(m => (m.toolResults ?? []).filter(r => r.text.includes(MARKER)).map(r => r.tool_use_id))

// The session at `tokens`, compacting at 387K, its messages counted at four characters a token.
// Registered once, before the test's first call on $; the returned setter moves it on.
export function usage(on: On, messages: readonly SessionMessage[], tokens: number, images = 0) {
  let now = { messages, tokens }
  on('ui.toast', () => ({ value: undefined }))
  on('session.usage', () => ({
    value: {
      startedAt: 0,
      context: {
        tokens: now.tokens,
        window: 1_000_000,
        breakdown: {
          rawMaxTokens: 400_000,
          autoCompactThreshold: THRESHOLD,
          isAutoCompactEnabled: true,
          categories: [{ name: 'Messages', tokens: size(now.messages) / 4 + images, kind: 'used' } as ContextCategory],
        } as SessionContextBreakdown,
      },
      rateLimits: [],
    },
  }))
  return (messages: readonly SessionMessage[], tokens: number) => (now = { messages, tokens })
}

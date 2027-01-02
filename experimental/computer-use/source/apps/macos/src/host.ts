/**
 * What the helper app gives the tool, as its Swift has it (`swift/helper/Engine.swift`): the desk, the person's small window, a clock
 * and the line to the MCP server. Everything is told in texts and numbers, so nothing of the one is held by the other.
 */

/** `answer` is JSON, or, where it `failed`, why. */
type Done = (failed: boolean, answer: string) => void

export interface Host {
  /** A question of the desk's: its name and its words in JSON. */
  readonly ask: (desk: number, what: string, args: string, done: Done) => void
  readonly release: (desk: number) => void
  /** Shows the page a leave is given on. */
  readonly allow: (what: string) => void
  /** The person is in an app that is neither the agent's own nor one it works in. */
  readonly isAway: () => boolean
  /** Puts that before the person, or takes back what stands; `id` comes back with their answer. */
  readonly show: (asked: string | null) => void
  /** What they know whoever asks by, whether they have let it before, and that they do now. */
  readonly client: () => string
  readonly isLet: () => boolean
  readonly lets: () => void
  readonly now: () => number
  readonly after: (ms: number, work: () => void) => number
  readonly clear: (timer: number) => void
  readonly reply: (line: string) => void
  readonly warn: (text: string) => void
}

/** What the helper calls here. */
export interface Served {
  /** A line of the server's. */
  readonly hears: (line: string) => void
  /** What the person has said to the question of that number. */
  readonly answers: (id: number, is: boolean) => void
  /** The server has gone. */
  readonly ends: () => void
}

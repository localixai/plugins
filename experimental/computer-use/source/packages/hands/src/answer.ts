/**
 * A call's `Done` as the tool answers it: its report and the window as one text, with the picture when there is one; one that
 * missed is the agent's to read as an error.
 */
import type { Done, Picture } from './page.ts'

/** What the tool answers with: its words, and a picture where there is one. */
export type ToolAnswer = string | { readonly text: string; readonly images: readonly Picture[] }

/** A call's report and page, as one text. */
const doneText = (done: Done): string =>
  [done.report, done.state ?? ''].filter((part) => part.trim() !== '').join('\n\n')

/** A call's `Done` as the tool answers it: its text, and a picture when there is one. */
const answerOf = (done: Done): ToolAnswer =>
  done.shot === undefined ? doneText(done) : { text: doneText(done), images: [done.shot] }

/** An action's answer: one that missed what it was to do is an `Error` with what it did. */
export function answered(done: Done): ToolAnswer {
  if (done.missed) throw new Error(doneText(done))
  return answerOf(done)
}

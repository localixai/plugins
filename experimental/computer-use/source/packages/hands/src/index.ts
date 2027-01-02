/**
 * The agent's hands, with no platform: how a thing is found by its name in a window, and what is done with it; an app's own
 * commands, in the words it has for them; and the programs an agent writes over both. A host gives the ports: what a window is
 * read and acted in through (`PagePort`), what gives commands (`Commands`), and who asks the person (`ProgramPorts`).
 */
export type { ActOp, Control } from './control.ts'
export { isPoint, named, pointOf, shortName } from './controls.ts'
export type { KeyedTab } from './tab.ts'
export type { Commands } from './commands/app.ts'
export { readWire } from './commands/wire.ts'
export { Reads } from './known.ts'
export { answered } from './answer.ts'
export type { ToolAnswer } from './answer.ts'
export type { Acted, PagePort, Picture, ProbeAct, Snapshot } from './page.ts'
export {
  readActed,
  readPressed,
  readSnapshot,
  readSought,
  readStand,
  readWaited,
} from './probe-replies.ts'
export { APP_FIELDS, appGuide } from './program/guide.ts'
export { Programs } from './program/programs.ts'
export type { ProgramPorts } from './program/programs.ts'
export { controlsOf, readTree } from './program/tree.ts'
export type { Tree } from './program/tree.ts'

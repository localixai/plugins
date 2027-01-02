/**
 * The tool `app` and the contract it works a computer through: the same for every system. A strategy gives a `Desk`, shows the person
 * what is asked of them, and has the tool.
 */
export type { Desk, Leave, MenuCommand, System } from './desk.ts'
export type { Client } from './app-leave.ts'
export { withLeave } from './app-leave.ts'
export type { AppTool, ToolInfo, ToolOutput } from './app-programs.ts'
export { appPrograms, appTool } from './app-programs.ts'
export type { HandsAsk } from './person.ts'
export { dropHandsAsk, followHandsAsks, handsAskNow } from './person.ts'
export { HELPER, placesOf } from './places.ts'
export type { Decoder } from './decode.ts'
export { array, boolean, fields, literal, number, object, string, tagged } from './decode.ts'

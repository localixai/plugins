/**
 * The one contract between the tool and a computer: what every system's strategy gives, and nothing here names a system. A
 * strategy answers the desk's questions (`ask`, whose answers have the hands' shapes), gives apps their commands (`tell`), and says
 * what it cannot do (`System`): that is absent from the tool and from what an agent is told of it.
 */

/** A command of an app's own menu, by its path. */
export interface MenuCommand {
  readonly path: readonly string[]
  readonly on: boolean
}

/** What a question is asked with. */
type Asked = Readonly<Record<string, unknown>>

/** A leave the system gives by the person alone: to read and work the windows of other apps, and to see a picture of them. */
export type Leave = 'reads' | 'sees'

/** What a system is called, and what of the tool it has. It is told before anything of it runs, so it is plain data. */
export interface System {
  /** Its own name, as a question to the person has it. */
  readonly name: string
  /** What its people call the computer: “The apps of the person's Mac”. */
  readonly computer: string
  /** The id of the app of its settings, where what is changed is asked about as of no other app; null, it has none. */
  readonly settings: string | null
  /** It draws the keys that are held, and writes none of them out. */
  readonly signs: boolean
  /** How an agent is told of the commands apps take in their own words; null, there are none here. */
  readonly commands: string | null
  /** How it is told of what the system shows over every app; null, nothing of that is reached. */
  readonly over: string | null
  /** What each leave is called there, and where the person gives it. */
  readonly leaves: Readonly<Record<Leave, string>>
}

/** A computer as the tool works it. `desk` numbers a hold on one app's window: who asks makes the number, and gives it back. */
export interface Desk {
  readonly system: System
  readonly ask: (desk: number, what: string, args?: Asked) => Promise<unknown>
  /** A command to an app in its own words (`tell`), those words (`terms`), or whether it runs (`runs`): of no window. */
  readonly tell: (what: 'terms' | 'tell' | 'runs', args: Asked) => Promise<unknown>
  /** The commands of the one menu `path` leads to, the closed others left unread. */
  readonly command: (desk: number, path: readonly string[]) => Promise<readonly MenuCommand[]>
  readonly commands: (desk: number) => Promise<readonly MenuCommand[]>
  /** Nobody needs that hold any more. */
  readonly release: (desk: number) => void
  /** Shows the person where they give that leave. It is theirs to give, and never given here. */
  readonly allow: (what: Leave) => void
  /** What went wrong and is nobody's to hear but whoever keeps the log. */
  readonly warn: (text: string) => void
}

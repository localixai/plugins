/**
 * How a control is named: by its ref (`e12`, `[e12]`), by its name in the outline, or, where the outline has no name to give (a map, a
 * canvas), by a point of the picture (`at 640,380`); the closest names are said when none has it.
 */
import type { ActOp, Control, Purpose } from './control.ts'
import { nearest } from './near.ts'

/** One act on a control: as the call named it, the value it takes, where a drag lets go. */
export interface ControlAct {
  readonly op: ActOp
  readonly at: string
  readonly value?: string
  readonly to?: string
}

const POINT = /^at\s*\(?\s*(\d+(?:\.\d+)?)\s*[,;\s]\s*(\d+(?:\.\d+)?)\s*\)?$/i

/** Whether `ref` is a point of the view, which no snapshot has to have named. */
export const isPoint = (ref: string): boolean => ref.startsWith('at ')

/** Where a point stands; null for a ref. */
export function pointOf(ref: string): { readonly x: number; readonly y: number } | null {
  const point = POINT.exec(ref)
  return point === null ? null : { x: Number(point[1]), y: Number(point[2]) }
}

/** A control's ref as a call gives it, or a point as the probe reads one; null when it is a name
 *  instead. A frame's control carries its frame (`f2e12`). */
export function controlRef(at: string): string | null {
  const point = POINT.exec(at.trim())
  if (point !== null) return `at ${point[1]},${point[2]}`
  const bare = at.trim().replace(/^@/, '').replace(/^\[/, '').replace(/\]$/, '')
  return /^(?:f\d+)?e\d+$/.test(bare) ? bare : null
}

/** A name as it is compared: its case and the signs around it (a required field's `*`, a colon, a
 *  menu's `…`) are how a page writes it, not what it is called. */
const plain = (name: string): string =>
  name
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')

/** The roles an act is meant for: of several controls of one name (a label's button beside its
 *  field) the one it fits is the one meant. */
const MEANT: Readonly<Partial<Record<ActOp, RegExp>>> = {
  type: /^(textbox|searchbox|combobox|spinbutton|slider|checkbox|switch|radio)$/,
  select: /^(combobox|listbox|button)$/,
}

const said1 = (element: Control): string =>
  element.of === undefined ? element.ref : `${element.ref} (${element.of})`

/** The ones `keep` keeps, or all when it keeps none. */
const narrowed = <T>(found: readonly T[], keep: (one: T) => boolean): readonly T[] => {
  const kept = found.filter(keep)
  return kept.length > 0 ? kept : found
}

/** Whether a control is one the act `op` is for, not words that only say a name. */
const fits = (one: Pick<Control, 'role' | 'holds'>, op: Purpose): boolean =>
  op === 'in' ? one.holds === true : one.role !== 'text' && (MEANT[op]?.test(one.role) ?? true)

/** Whether a control is one that is written in, picked from or set. */
export const isField = (one: Control): boolean => fits(one, 'type')

/** The frame of another site a control is in, as its ref carries it (`f2` of `f2e12`); none for the
 *  page's own. */
const frameOf = (one: Control): string | undefined => /^f\d+(?=e)/.exec(one.ref)?.[0]

/** The controls of each frame. `dialog` and `away` say something only beside the controls of the
 *  same document, so a choice by them is made within one. */
const eachFrame = (elements: readonly Control[]): (readonly Control[])[] =>
  [...new Set(elements.map(frameOf))].flatMap((frame) =>
    frame === undefined ? [] : [elements.filter((one) => frameOf(one) === frame)],
  )

/** Of one site's controls the ones in reach: while a dialog covers it, only the dialog's. */
const reachable = (site: readonly Control[]): readonly Control[] => {
  const dialog = site.filter((one) => one.dialog === true)
  return dialog.length > 0 ? dialog : site
}

/** What parts the cells of a row in its name. */
const CELLS = ' | '

/** What a person calls a control whose name does not tell: a row by its first cell (a file's name,
 *  not its date and size with it), and one with no name by what it holds. */
export function shortName({ role, name, says }: Pick<Control, 'role' | 'name' | 'says'>): string {
  if (name === '') return says ?? ''
  return role === 'row' ? (name.split(CELLS)[0] ?? name) : name
}

const alike = (one: string, other: string): boolean =>
  one === other || (plain(other) !== '' && plain(one) === plain(other))

/** Whether a control is called `name`, but for its case and the signs around it. */
const answers = (one: Control, name: string): boolean =>
  alike(one.name, name) || alike(shortName(one), name)

/** The ones called `name`: exactly, else loosely, else by their short names, of those the act is for where any is called so. A row
 *  and the field in it say the same: the row is meant, but where something is to be written. */
function called(all: readonly Control[], name: string, op: Purpose): readonly Control[] {
  const open = narrowed(all, (one) => answers(one, name) && fits(one, op))
  const exact = open.filter((one) => one.name === name)
  if (exact.length > 0) return exact
  const loose = open.filter((one) => alike(one.name, name))
  if (loose.length > 0) return loose
  const short = open.filter((one) => alike(shortName(one), name))
  return op === 'type' ? short : narrowed(short, (one) => one.role === 'row')
}

/** Whether a control has no name and is what the word says it is: a search box is called "search" by all, and by an
 *  app that never named it. */
const isBare = ({ name, role }: Control, sought: string): boolean => {
  const word = plain(sought).replace(/ ?(field|box|bar)$/, '')
  return name === '' && word !== '' && (role === word || role === `${word}box`)
}

/** What parts a menu command's path, whose last part is its own name. */
export const STEP = ' › '
const lastOf = (name: string): string => name.split(STEP).at(-1) ?? name

/** Whether a name has the other in it, or is the same command of another menu. */
const isNear = (name: string, sought: string): boolean =>
  name !== '' &&
  (name.toLowerCase().includes(sought) ||
    (sought.includes(STEP) && lastOf(name).toLowerCase() === lastOf(sought)))

/** What a name has come to: a control, `near` where only a part of what it is called is the name; or why
 *  there is none, `none` where one may still come. */
export type Named =
  | { readonly ref: string; readonly near?: string }
  | { readonly why: string; readonly none?: true }

/** The one control named `name` for an act `op`, chosen among one site's: while a dialog covers it,
 *  only among the dialog's; the near ones before those far down. A name is the page's own first; a
 *  frame of another site is meant only when the page has no such control and no dialog open, and no
 *  other frame has one. None or several: what there is instead. */
export function named(elements: readonly Control[], name: string, op: Purpose = 'click'): Named {
  const frames = eachFrame(elements)
  const offers = (site: readonly Control[]) =>
    site.some((one) => answers(one, name) && fits(one, op))
  const own = elements.filter((one) => frameOf(one) === undefined)
  const over = reachable(own)
  // The dialog's are meant first; one that leaves the rest in reach hides none of it.
  const open = !offers(over) && over.some((one) => one.loose === true) ? own : over
  if (!offers(open) && open.every((one) => one.dialog !== true)) {
    const theirs = frames.map(reachable).filter(offers)
    const [first] = theirs
    if (first !== undefined && theirs.length === 1) return chosen(called(first, name, op), name, op)
    if (first !== undefined) {
      return tooMany(
        theirs.flatMap((site) => called(site, name, op)),
        name,
      )
    }
  }
  const found = called(open, name, op)
  const bare = found.some((one) => fits(one, op))
    ? null
    : alone(open, op, (one) => isBare(one, name))
  if (bare !== null) return bare
  if (found.length > 0) return chosen(found, name, op)
  // A field by the outline's own word for it: "searchbox", "slider". What is pressed is not guessed at.
  const field = op === 'type' ? alone(open, op, (one) => one.role === plain(name)) : null
  if (field !== null) return field
  const near = nearest(open, name, op)
  if (near !== null) return { ref: near.ref, near: `${near.role} “${shortName(near)}”` }
  return missing([...open, ...frames.flat()], name)
}

/** The one control of them that is so and takes the act; null, none is or several are. */
function alone(
  all: readonly Control[],
  op: Purpose,
  isIt: (one: Control) => boolean,
): { readonly ref: string } | null {
  const [one, ...others] = all.filter((each) => isIt(each) && fits(each, op))
  return one === undefined || others.length > 0 ? null : { ref: one.ref }
}

/** No control has that name: the ones that come near. */
function missing(
  all: readonly Control[],
  name: string,
): { readonly why: string; readonly none: true } {
  const lower = name.toLowerCase()
  const near = all
    .filter((element) => isNear(element.name === '' ? shortName(element) : element.name, lower))
    .slice(0, 5)
    .map(
      (element) => `"${element.name === '' ? shortName(element) : element.name}" [${element.ref}]`,
    )
  const instead =
    near.length === 0
      ? 'read the page for its refs, or `find` it: a long list draws a row only near it'
      : `the closest: ${near.join(', ')}`
  return { why: `no control is named "${name}"; ${instead}`, none: true }
}

/** What is written in, and is meant by a press only where nothing else is called so. */
const WRITTEN = /^(textbox|searchbox)$/

/** Of those that are called the same the ones `op` is likelier for. */
export function likelier<T extends Pick<Control, 'role' | 'holds' | 'away'>>(
  all: readonly T[],
  op: Purpose,
): readonly T[] {
  let found = narrowed(all, (one) => fits(one, op))
  // What only says the name (a card, a row's words) is meant when no control has it.
  found = narrowed(found, (one) => one.role !== 'text')
  if (op !== 'type') found = narrowed(found, (one) => !WRITTEN.test(one.role))
  return narrowed(found, (one) => one.away !== true)
}

/** The one meant of one site's controls of a name, or that they are several. */
function chosen(all: readonly Control[], name: string, op: Purpose): Named {
  const found = likelier(all, op)
  const [one] = found
  // Links of one name that lead to one place (a picture and its title) are one link.
  const isOneLink = one?.to !== undefined && found.every((other) => other.to === one.to)
  return one !== undefined && (found.length === 1 || isOneLink)
    ? { ref: one.ref }
    : tooMany(found, name)
}

const tooMany = (found: readonly Control[], name: string): { readonly why: string } => ({
  why: `${found.length} controls are named "${name}": ${found.slice(0, 12).map(said1).join(', ')}: name one by its ref`,
})

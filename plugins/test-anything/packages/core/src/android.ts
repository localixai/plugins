/**
 * An Android screen as the snapshot text every driver writes: `uiautomator dump`'s XML read into
 * `- role "name" [ref=eN]: value` lines, a role from the widget's class, the name TalkBack would
 * say (the content description, else the text, else the hint), and for each ref a handle with
 * the element's bounds in screen pixels and its checked state, for the desk to tap.
 */

/** A dumped element's handle: where it is and whether it is checked. */
export interface AndroidHandle {
  readonly bounds: readonly [number, number, number, number]
  readonly checked?: boolean
}

interface Raw {
  readonly attrs: Readonly<Record<string, string>>
  readonly children: Raw[]
}

/** Class name endings and the role each one plays, checked in order. */
const ROLES: readonly (readonly [RegExp, string])[] = [
  [/(EditText|TextField|SearchView)$/, 'textbox'],
  [/(CheckBox|CheckedTextView)$/, 'checkbox'],
  [/(Switch|SwitchCompat|SwitchMaterial|ToggleButton)$/, 'switch'],
  [/RadioButton$/, 'radio'],
  [/(Button|ImageButton|FloatingActionButton|Chip)$/, 'button'],
  [/Spinner$/, 'combobox'],
  [/SeekBar$/, 'slider'],
  [/ProgressBar$/, 'progressbar'],
  [/(RecyclerView|ListView|GridView|ScrollView|HorizontalScrollView|ViewPager)$/, 'list'],
  [/TabWidget$/, 'tablist'],
  [/WebView$/, 'document'],
  [/ImageView$/, 'image'],
  [/TextView$/, 'text'],
]

const ENTITIES: Readonly<Record<string, string>> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
}

function unescape(text: string): string {
  return text.replace(/&(#x?[0-9a-fA-F]+|\w+);/g, (whole, entity: string) => {
    if (entity.startsWith('#x')) return String.fromCodePoint(Number.parseInt(entity.slice(2), 16))
    if (entity.startsWith('#')) return String.fromCodePoint(Number(entity.slice(1)))
    return ENTITIES[entity] ?? whole
  })
}

function attrsOf(tag: string): Record<string, string> {
  const attrs: Record<string, string> = {}
  for (const match of tag.matchAll(/([\w:-]+)="([^"]*)"/g))
    attrs[match[1] ?? ''] = unescape(match[2] ?? '')
  return attrs
}

/** The XML's nodes as a tree. */
function parse(xml: string): Raw[] {
  const roots: Raw[] = []
  const open: Raw[] = []
  for (const match of xml.matchAll(/<(\/?)node\b([^>]*?)(\/?)>/g)) {
    if (match[1] === '/') {
      open.pop()
      continue
    }
    const node: Raw = { attrs: attrsOf(match[2] ?? ''), children: [] }
    const parent = open.at(-1)
    if (parent === undefined) roots.push(node)
    else parent.children.push(node)
    if (match[3] !== '/') open.push(node)
  }
  return roots
}

const yes = (raw: Raw, key: string): boolean => raw.attrs[key] === 'true'

function roleOf(raw: Raw): string {
  const cls = raw.attrs['class'] ?? ''
  const found = ROLES.find(([pattern]) => pattern.test(cls))?.[1]
  if (found === 'image' || found === 'text' || found === undefined) {
    if (yes(raw, 'checkable')) return 'checkbox'
    if (yes(raw, 'clickable') || yes(raw, 'long-clickable')) return 'button'
    if (yes(raw, 'scrollable')) return 'list'
  }
  return found ?? 'group'
}

function boundsOf(raw: Raw): AndroidHandle['bounds'] | undefined {
  const match = /\[(\d+),(\d+)\]\[(\d+),(\d+)\]/.exec(raw.attrs['bounds'] ?? '')
  if (!match) return undefined
  return [Number(match[1]), Number(match[2]), Number(match[3]), Number(match[4])]
}

const actionable = (raw: Raw): boolean =>
  yes(raw, 'clickable') || yes(raw, 'long-clickable') || yes(raw, 'checkable')

/**
 * Whether a node says anything or can be used. Layout wrappers and pictures that say nothing and
 * do nothing are left out of the text; their children are kept.
 */
function shown(raw: Raw, role: string, name: string, value: string): boolean {
  if (name !== '' || value !== '' || actionable(raw)) return true
  return role !== 'group' && role !== 'image' && role !== 'text'
}

/** What a node says of itself: its description, else its text. */
const own = (raw: Raw): string =>
  (raw.attrs['content-desc'] ?? '').trim() || (raw.attrs['text'] ?? '').trim()

/** The texts of the descendants, as TalkBack reads a control that has none of its own. */
function spoken(raw: Raw): string[] {
  return raw.children.flatMap((child) => {
    if (actionable(child)) return []
    const said = own(child)
    return said === '' ? spoken(child) : [said]
  })
}

function nameAndValue(raw: Raw, role: string): { name: string; value: string } {
  const desc = (raw.attrs['content-desc'] ?? '').trim()
  const text = (raw.attrs['text'] ?? '').trim()
  const hint = (raw.attrs['hint'] ?? '').trim()
  if (role === 'textbox') return { name: desc || hint, value: text === hint ? '' : text }
  const name = desc || text || (actionable(raw) ? spoken(raw).join(', ') : '')
  return { name, value: desc !== '' && text !== '' && text !== desc ? text : '' }
}

/**
 * The screen as snapshot text and each ref's handle. With `app`, only that package's windows and
 * the system's own (a dialog such as "keeps stopping", a permission prompt) are read, so the home screen or another
 * app in front is never taken for the app under test; a line says what is in front instead.
 */
export function androidTree(
  xml: string,
  app?: string,
): { tree: string; handles: Map<string, AndroidHandle> } {
  const lines: string[] = []
  const handles = new Map<string, AndroidHandle>()
  const walk = (raw: Raw, depth: number): void => {
    const role = roleOf(raw)
    const { name, value } = nameAndValue(raw, role)
    const bounds = boundsOf(raw)
    const show = shown(raw, role, name, value) && bounds !== undefined
    if (show) {
      const ref = `e${handles.size + 1}`
      const states = [
        yes(raw, 'checked') ? ' [checked]' : '',
        yes(raw, 'enabled') ? '' : ' [disabled]',
      ]
      const label = name === '' ? '' : ` ${JSON.stringify(name)}`
      const shownValue = value === '' ? '' : `: ${value}`
      lines.push(
        `${'  '.repeat(depth)}- ${role}${label}${states.join('')} [ref=${ref}]${shownValue}`,
      )
      handles.set(ref, {
        bounds,
        ...(yes(raw, 'checkable') ? { checked: yes(raw, 'checked') } : {}),
      })
    }
    for (const child of raw.children) walk(child, show ? depth + 1 : depth)
  }
  const roots = parse(xml)
  const ours = (raw: Raw): boolean =>
    app === undefined ||
    [app, 'android'].includes(raw.attrs['package'] ?? '') ||
    (raw.attrs['package'] ?? '').endsWith('.permissioncontroller')
  for (const root of roots.filter(ours)) walk(root, 0)
  if (lines.length === 0 && app !== undefined) {
    const front = [...new Set(roots.map((raw) => raw.attrs['package'] ?? '?'))].join(', ')
    lines.push(
      `- text ${JSON.stringify(`${app} is not on screen; in front: ${front || 'nothing'}`)}`,
    )
  }
  return { tree: lines.join('\n'), handles }
}

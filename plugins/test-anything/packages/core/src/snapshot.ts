/**
 * Reading accessibility snapshots as text: one line is `- role "name" [attr] [ref=e7]: text`,
 * nested by indentation. The browser's and the desktop driver's trees are both written this way,
 * so one parser serves every target.
 */

export interface Node {
  readonly role: string
  readonly name?: string
  readonly ref?: string
  readonly depth: number
}

const LINE = /^(\s*)- ([a-zA-Z][\w-]*)(?: "((?:[^"\\]|\\.)*)")?(.*)$/
const REF = /\[ref=([\w-]+)\]/

/** One snapshot line as a node, or undefined for text, properties and blank lines. */
export function parseLine(line: string): Node | undefined {
  const match = LINE.exec(line)
  if (!match) return undefined
  const [, indent = '', role = '', quoted, rest = ''] = match
  const ref = REF.exec(rest)?.[1]
  const name = quoted === undefined ? undefined : (JSON.parse(`"${quoted}"`) as string)
  return {
    role,
    depth: indent.length,
    ...(name === undefined ? {} : { name }),
    ...(ref === undefined ? {} : { ref }),
  }
}

/** Every node of a snapshot, in document order. */
export function parseTree(snapshot: string): Node[] {
  return snapshot
    .split('\n')
    .map(parseLine)
    .filter((node): node is Node => node !== undefined)
}

/** The node with this ref and its ancestors, nearest first; undefined when the ref is not there. */
export function lineage(
  snapshot: string,
  ref: string,
): { node: Node; ancestors: Node[] } | undefined {
  const nodes = parseTree(snapshot)
  const at = nodes.findIndex((node) => node.ref === ref)
  const node = nodes[at]
  if (node === undefined) return undefined
  const ancestors: Node[] = []
  let depth = node.depth
  for (let i = at - 1; i >= 0; i--) {
    const candidate = nodes[i]
    if (candidate !== undefined && candidate.depth < depth) {
      ancestors.push(candidate)
      depth = candidate.depth
    }
  }
  return { node, ancestors }
}

/** Snapshot text with the volatile parts removed: refs, cursor hints and trailing spaces. */
export function normalizeSnapshot(snapshot: string): string {
  return snapshot
    .split('\n')
    .map((line) =>
      line
        .replace(/ \[ref=[\w-]+\]/g, '')
        .replace(/ \[cursor=\w+\]/g, '')
        .replace(/ \[active\]/g, '')
        .trimEnd(),
    )
    .filter((line) => line.length > 0)
    .join('\n')
}

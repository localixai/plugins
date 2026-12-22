/**
 * Finding the elements a locator names in a snapshot's text, for a system whose own tools cannot
 * search (Android, Linux, Windows, an iPhone through idb): the role and the exact name, inside the
 * one container named `within`, the `nth` of them when the locator says which.
 */
import type { Locator } from '@test-anything/contracts'

import { type Node, parseTree } from './snapshot.ts'

const same = (node: Node, role: string, name: string | undefined): boolean =>
  node.role === role && (name === undefined || node.name === name)

/** The nodes under `at` (deeper than it, until the next node at its depth or above). */
function under(nodes: readonly Node[], at: number): Node[] {
  const top = nodes[at]
  if (top === undefined) return []
  const inside: Node[] = []
  for (const node of nodes.slice(at + 1)) {
    if (node.depth <= top.depth) break
    inside.push(node)
  }
  return inside
}

/** The refs of every element the locator matches now, in document order. */
export function findRefs(snapshot: string, locator: Locator): string[] {
  let nodes = parseTree(snapshot)
  if (locator.within !== undefined) {
    const { role, name } = locator.within
    const containers = nodes.flatMap((node, at) => (same(node, role, name) ? [at] : []))
    const only = containers[0]
    if (containers.length !== 1 || only === undefined) return []
    nodes = under(nodes, only)
  }
  const refs = nodes.flatMap((node) =>
    same(node, locator.role, locator.name) && node.ref !== undefined ? [node.ref] : [],
  )
  if (locator.nth === undefined) return refs
  const picked = refs[locator.nth]
  return picked === undefined ? [] : [picked]
}

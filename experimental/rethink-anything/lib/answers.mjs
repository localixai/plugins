// Whether a run's answer is right. An answer is what the program printed, less the lines with its
// measures, and the files it left in $RETHINK_OUT. The original's answer to the same input is the
// right one; a definition may instead ask a check that knows what any right answer must satisfy.
//
// Answers are held in memory: the right one is not on the disk while a version works on the input. Only
// the answers to traps are kept, in the search's own folder.

import { createHash } from 'node:crypto'
import { lstatSync, mkdirSync, readdirSync, readFileSync, readlinkSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { printed } from './config.mjs'
import { fresh, run } from './run.mjs'

const NUMBER = /[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g
const OUTPUT = 'the output'

const lineOf = (name) => new RegExp(`^${name}:[ \\t]*([-+\\d.eE]+)[ \\t]*$`, 'gm')

/** The measures a program printed as `name: number`, the last line of each name. */
export function printedMeasures(texts, names) {
  const found = names.map((name) => [name, texts.flatMap((text) => [...text.matchAll(lineOf(name))]).at(-1)?.[1]])
  return Object.fromEntries(found.filter(([, value]) => value !== undefined).map(([name, value]) => [name, Number(value)]))
}

// latin1 keeps every byte in one letter.
const text = (path) => readFileSync(path, 'latin1')

/** Reads what a run answered: `{ stdout, files, parts, hash }`, `parts` being what is compared. */
export function readAnswer(stdout, out, config) {
  const files = {}
  for (const path of readdirSync(out, { recursive: true }).map(String).sort()) {
    const info = lstatSync(join(out, path))
    if (info.isSymbolicLink()) files[path] = `a link to ${readlinkSync(join(out, path))}`
    else if (info.isFile()) files[path] = text(join(out, path))
  }
  return answerOf({ stdout: text(stdout), files }, config)
}

/** An answer from what it was made of; also one that was kept in a file. */
export function answerOf({ stdout, files }, config) {
  const parts = { [OUTPUT]: printed(config).reduce((rest, name) => rest.replace(lineOf(name), ''), stdout), ...files }
  const hash = createHash('sha256')
  for (const [name, content] of Object.entries(parts)) hash.update(`${name}\0${content.length}\0`).update(content, 'latin1')
  return { stdout, files, parts, hash: hash.digest('hex') }
}

/** Judges an answer by the original's: undefined when it is right, else what is wrong, in words. */
export function difference(want, got, config, asking) {
  const rule = config.answer
  if (rule.kind === 'check') return ask(rule.run, want, got, config, asking)
  for (const name of new Set([...Object.keys(want.parts), ...Object.keys(got.parts)])) {
    const [left, right] = [want.parts[name], got.parts[name]]
    if (left === undefined) return `it wrote ${name}, the original did not`
    if (right === undefined) return `it did not write ${name}`
    const at = rule.kind === 'numbers' ? firstFar(left, right, rule.tolerance) : firstOther(left, right)
    if (at) return `${name} differs: ${at}`
  }
  return undefined
}

/** Puts both answers on the disk and asks the definition's check about them. */
function ask(command, want, got, config, { cwd, dir, input, pid }) {
  fresh(dir)
  const env = { RETHINK_INPUT: input }
  for (const [name, answer] of [['WANT', want], ['GOT', got]]) {
    const place = join(dir, name.toLowerCase())
    env[`RETHINK_${name}`] = join(place, 'stdout')
    env[`RETHINK_${name}_OUT`] = join(place, 'out')
    mkdirSync(env[`RETHINK_${name}_OUT`], { recursive: true })
    writeFileSync(env[`RETHINK_${name}`], answer.stdout, 'latin1')
    for (const [path, content] of Object.entries(answer.files)) {
      mkdirSync(dirname(join(place, 'out', path)), { recursive: true })
      writeFileSync(join(place, 'out', path), content, 'latin1')
    }
  }
  const check = run(command, { cwd, env, timeoutSec: config.timeoutSec, dir: join(dir, 'check'), pid })
  fresh(dir)
  return check.ok ? undefined : `the check \`${command}\` says no: ${check.tail || check.why}`
}

const show = (value) => JSON.stringify(value.length > 80 ? `${value.slice(0, 80)}…` : value)

function firstOther(want, got) {
  if (want === got) return undefined
  const a = want.split('\n')
  const b = got.split('\n')
  const line = a.findIndex((row, index) => row !== b[index])
  const at = line === -1 ? a.length : line
  return `line ${at + 1} is ${show(b[at] ?? '(nothing)')}, the original has ${show(a[at] ?? '(nothing)')}`
}

/** Text must match as it is; numbers may be apart by `tolerance` of the larger one (or of 1). */
function firstFar(want, got, tolerance) {
  const shape = firstOther(want.replace(NUMBER, '#'), got.replace(NUMBER, '#'))
  if (shape) return shape
  const a = want.match(NUMBER) ?? []
  const b = got.match(NUMBER) ?? []
  for (let i = 0; i < a.length; i++) {
    const [x, y] = [Number(a[i]), Number(b[i])]
    const near = Math.abs(x - y) <= tolerance * Math.max(1, Math.abs(x), Math.abs(y))
    // A number too large to hold is infinite, and infinitely far from any other.
    if (x !== y && !(near && Number.isFinite(x) && Number.isFinite(y))) return `number ${i + 1} is ${b[i]}, the original has ${a[i]} (allowed ${tolerance})`
  }
  return undefined
}

// What stays on this computer between sessions: answers for a day, the log of every search, and the
// library of findings.

import { createHash } from 'node:crypto'
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const DAY = 24 * 60 * 60_000

export function open(root = process.env.SCOUT_HOME || join(homedir(), '.cache', 'rethink-anything')) {
  const dir = (name) => {
    const path = join(root, name)
    mkdirSync(path, { recursive: true })
    return path
  }
  const put = (path, text) => {
    writeFileSync(`${path}.${process.pid}`, text)
    renameSync(`${path}.${process.pid}`, path)
  }
  const cached = (key) => join(dir('answers'), `${createHash('sha256').update(key).digest('hex').slice(0, 32)}.json`)
  return {
    root,
    queue: () => dir('queue'),
    /** The answer to `key` given in the last day, or a new one, which is kept. */
    async answer(key, ask) {
      const file = cached(key)
      if (existsSync(file) && Date.now() - statSync(file).mtimeMs < DAY) return JSON.parse(readFileSync(file, 'utf8'))
      const fresh = await ask()
      put(file, JSON.stringify(fresh))
      return fresh
    },
    log(entry) {
      appendFileSync(join(dir('.'), 'searches.jsonl'), `${JSON.stringify({ at: new Date().toISOString(), cwd: process.cwd(), ...entry })}\n`)
    },
    searches(cwd = process.cwd(), since = Date.now() - DAY) {
      try {
        return readFileSync(join(root, 'searches.jsonl'), 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line))
          .filter((entry) => entry.cwd === cwd && Date.parse(entry.at) >= since)
      } catch { return [] }
    },
    /** Keeps a finding under its title; the same title replaces the earlier one. */
    keep(text) {
      const title = /^#\s+(.+)$/m.exec(text)?.[1]?.trim()
      if (!title) throw new Error('a finding starts with a title: "# What was looked for"')
      const name = title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 80)
      const file = join(dir('library'), `${name}.md`)
      put(file, `<!-- ${new Date().toISOString().slice(0, 10)} ${process.cwd()} -->\n${text.trim()}\n`)
      return file
    },
    /** Findings that share words with `words`, the closest first; all of them, newest first, without words. */
    recall(words = []) {
      const folder = dir('library')
      return readdirSync(folder).filter((name) => name.endsWith('.md')).map((name) => {
        const file = join(folder, name)
        const text = readFileSync(file, 'utf8')
        const low = text.toLowerCase()
        return { file, date: /^<!-- (\S+)/.exec(text)?.[1], title: /^#\s+(.+)$/m.exec(text)?.[1] ?? name, hits: words.filter((word) => low.includes(word.toLowerCase())).length, at: statSync(file).mtimeMs }
      }).filter((one) => !words.length || one.hits >= Math.ceil(words.length / 3)).sort((a, b) => b.hits - a.hits || b.at - a.at)
    },
  }
}

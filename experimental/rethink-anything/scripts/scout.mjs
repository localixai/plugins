#!/usr/bin/env node
// scout: what exists, what was tried, and how it ended.
//
//   scout find [--in repos,code,issues,prs,papers,hn,npm] [--most 15] "words" ["other words"…]
//   scout life owner/name…                 what stars hide: archived, quiet, unlicensed, refused work
//   scout tried [--repo owner/name] "words" what was refused or given up, with the last words on it
//   scout read owner/name [path]           the README, a file, or a folder's listing
//   scout talk owner/name#123              the comments on an issue or a pull request; "HN 123" a thread there
//   scout recall [words]                   earlier findings on this computer
//   scout keep <file.md>                   keeps a finding for later sessions
//   scout log                              the searches made here in the last day
//
// GitHub qualifiers go inside the words: "vector database language:rust created:>2025-01-01".
import { readFileSync } from 'node:fs'
import { thread } from '../lib/known/elsewhere.mjs'
import { find, WHERE } from '../lib/known/find.mjs'
import { comments, facts, read } from '../lib/known/github.mjs'
import { open } from '../lib/known/store.mjs'
import { found, life, refused } from '../lib/known/text.mjs'
import { tried } from '../lib/known/tried.mjs'

const store = open()
const REPO = /^[\w.-]+\/[\w.-]+$/

/** Takes `--name value` out of the arguments. */
function option(args, name, usual) {
  const at = args.indexOf(`--${name}`)
  return at < 0 ? usual : args.splice(at, 2)[1]
}
function need(value, what) {
  if (!value?.length) throw new Error(`say ${what}; scout help lists the commands`)
  return value
}
const repo = (id) => {
  if (!REPO.test(id ?? '')) throw new Error(`${id ?? 'nothing'} is not owner/name`)
  return id
}

const COMMANDS = {
  async find(args) {
    const places = option(args, 'in', 'repos').split(',')
    const most = Number(option(args, 'most', 15))
    for (const place of places) if (!WHERE.includes(place)) throw new Error(`there is no place ${place}: ${WHERE.join(', ')}`)
    need(args, 'the words to look for, each wording in quotes')
    const answers = await Promise.all(places.map((place) => find(store, place, [...new Set(args)])))
    console.log(answers.map((answer, i) => found(answer, places[i], most)).join('\n\n'))
    const known = store.recall(args.join(' ').split(/\s+/)).slice(0, 3)
    if (known.length) console.log(`\nKept from before: ${known.map((one) => `${one.title} (${one.date}, ${one.file})`).join('; ')}`)
    if (answers.every(({ asked }) => asked.every((one) => one.failed))) process.exitCode = 1
  },
  async life(args) {
    const answers = await Promise.allSettled(need(args, 'which repositories, as owner/name').map((id) => facts(store, repo(id))))
    console.log(answers.map((one) => one.status === 'fulfilled' ? life(one.value) : one.reason.message).join('\n\n'))
  },
  async tried(args) {
    const scope = option(args, 'repo')
    console.log(refused(await tried(store, need(args, 'the words').join(' '), scope && repo(scope))))
  },
  async read([id, path]) { console.log(await read(store, repo(id), path)) },
  async talk(args) {
    const one = args.join(' ')
    const news = /^HN[ :]?(\d+)$/i.exec(one)?.[1]
    if (!news && !/^[\w.-]+\/[\w.-]+#\d+$/.test(one)) throw new Error('say which one, as owner/name#123 or "HN 123"')
    const said = news ? await store.answer(`thread ${news}`, () => thread(news)) : await comments(store, one)
    console.log(said.map((c) => `${c.by}, ${c.date}: ${c.text.slice(0, 1500)}`).join('\n\n'))
  },
  recall(args) {
    const all = store.recall(args.join(' ').split(/\s+/).filter(Boolean))
    console.log(all.length ? all.slice(0, 20).map((one) => `- ${one.title} (${one.date}): ${one.file}`).join('\n') : 'Nothing kept about this yet.')
  },
  keep([file]) { console.log(`Kept: ${store.keep(readFileSync(need(file, 'the file'), 'utf8'))}`) },
  log() { console.log(store.searches().map((one) => `${one.where}${one.readme ? ', READMEs too' : ''}: ${one.query} → ${one.failed ? 'failed' : one.total}`).join('\n') || 'No searches here in the last day.') },
  help() { console.log(readFileSync(new URL(import.meta.url), 'utf8').split('\n').slice(1).join('\n').split('\nimport ')[0].replace(/^\/\/ ?/gm, '')) },
}

const [name = 'help', ...args] = process.argv.slice(2).some((arg) => arg === '--help' || arg === '-h') ? ['help'] : process.argv.slice(2)
try {
  if (!Object.hasOwn(COMMANDS, name)) throw new Error(`no command ${name}; there are ${Object.keys(COMMANDS).join(', ')}`)
  await COMMANDS[name](args)
} catch (error) {
  console.error(`scout: ${error.message}`)
  process.exitCode = 2
}

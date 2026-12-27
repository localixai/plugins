#!/usr/bin/env node
// The skills' command. Every verdict is made in ../lib; this reads words and prints texts.

import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync } from 'node:fs'
import { dirname } from 'node:path'
import { ending } from '../lib/budget.mjs'
import { finish } from '../lib/finish.mjs'
import { toplevel } from '../lib/git.mjs'
import { attempt } from '../lib/judge.mjs'
import { back, switchLine } from '../lib/lines.mjs'
import { look, makePage, phoneOf, show } from '../lib/page.mjs'
import { handedText, report } from '../lib/report.mjs'
import { start } from '../lib/start.mjs'
import { lastFinished, mustBeOpen, note, openSearch, studyPath } from '../lib/store.mjs'
import { brief, broughtText, startText, verdictText } from '../lib/text.mjs'

const USAGE = `rethink.mjs study [file]                    the study of this system; with a file, keep that as the study
rethink.mjs start                           freeze the system, race it against itself, open the search
rethink.mjs try [--simpler] "<level>: <what>"  judge the working tree; --simpler: it only has to be shorter and no worse
rethink.mjs try --fix "<level>: <what>"    a repair: it has to be right, and falls only on a proven loss
rethink.mjs line <name> [original | <n>]    go to a line of design; a new one starts from the champion, the original or version n
rethink.mjs back [<n>]                      the working tree back to its line's best version, or to version n
rethink.mjs learned "<fact>"                keep a finding for the rest of the search and for the report
rethink.mjs status                          the standing
rethink.mjs finish ["<why>"]                the champion against the original and the rivals, then the report
rethink.mjs page <file> [--look [<moment>]]   the page of the last finished search from what you wrote; --look: a picture for you, not opened`

const [command, ...rest] = process.argv.slice(2)
const simpler = rest.includes('--simpler')
const fix = rest.includes('--fix')
const words = rest.filter((word) => !['--simpler', '--fix'].includes(word))
const cwd = process.cwd()
const version = (word) => word?.replace(/^#/, '')

function study(file) {
  const top = toplevel(cwd)
  if (!top) throw new Error('not inside a git repository (run `git init`; no commit is needed)')
  const path = studyPath(top)
  if (file) {
    mkdirSync(dirname(path), { recursive: true })
    copyFileSync(file, path)
    return 'The study is kept.'
  }
  if (!existsSync(path)) return 'There is no study of this system yet.'
  return `The study from ${statSync(path).mtime.toISOString().slice(0, 10)}:\n\n${readFileSync(path, 'utf8')}`
}

function page([file, flag, moment = '1']) {
  if (!file || (flag && flag !== '--look') || !(Number(moment) >= 0 && Number(moment) <= 1)) throw new Error('page <file> [--look [<moment from 0 to 1>]]')
  const search = lastFinished(cwd)
  const path = makePage(search, readFileSync(file, 'utf8'))
  if (!flag) return `${show(path) ? 'The page is open in the browser' : 'There is no browser to open here; the page'}: ${path}`
  const picture = moment === '1' ? search.paths.picture : search.paths.picture.replace(/\.png$/, `-${moment}.png`)
  const problems = look(path, picture, moment)
  if (!problems) return `There is no Chrome here to look with (CHROME names one). The page: ${path}`
  return [`Look at it: ${picture}, and as a phone shows it: ${phoneOf(picture)}`, `The figures are those of ${search.paths.report}`, ...problems.map((problem) => `Wrong on the page: ${problem}`)].join('\n')
}

const commands = {
  study: () => study(words[0]),
  // Both names, because an agent started by another one inherits the other's.
  start: () => startText(start({ cwd, sessionId: [process.env.CLAUDE_CODE_SESSION_ID, process.env.CODEX_THREAD_ID].filter(Boolean) })),
  try: () => {
    if (simpler && fix) throw new Error('--simpler or --fix, not both')
    const result = attempt({ cwd, idea: words.join(' '), simpler, fix })
    const over = ending(result.search)
    return verdictText(result) + (over ? `\n${over[0].toUpperCase()}${over.slice(1)}: run finish.` : '')
  },
  line: () => {
    const { created, ...brought } = switchLine({ cwd, name: words[0], from: version(words[1]) })
    return `${created ? `Line ${words[0]} is new: its first version only has to be right, the next ones better.` : `This working tree is on line ${words[0]}.`} ${broughtText(brought)}`
  },
  back: () => broughtText(back({ cwd, n: version(words[0]) })),
  learned: () => {
    if (words.length === 0) throw new Error('say what was learned')
    note(mustBeOpen(cwd), { kind: 'learned', fact: words.join(' '), at: new Date().toISOString() })
    return 'Kept.'
  },
  status: () => {
    const search = openSearch(cwd)
    return search ? brief(search) : 'No search is open in this repository.'
  },
  finish: () => {
    const search = finish({ cwd, reason: words.join(' ') || 'by hand' })
    return `${report(search)}\n${handedText(search)}\nReport: ${search.paths.report}\nNext, show the person the result as a page: the skill rethink-anything:show.`
  },
  page: () => page(rest),
}

if (!Object.hasOwn(commands, command ?? '')) {
  console.error(USAGE)
  process.exit(2)
}
try {
  console.log(commands[command]())
} catch (error) {
  console.error(`rethink-anything: ${error.message}`)
  process.exit(1)
}

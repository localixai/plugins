// The whole chain in real Claude Code sessions, with this working tree loaded (--plugin-dir) and a
// small model, in a new project folder:
//   A. a subagent writes a file and is told a codeword (past runs' agents did alike work, so a
//      hold here is right; A is only the setup, and is told to repeat a held call);
//   B. a new session asks a fresh subagent for more of that work: the hook holds the call, the model
//      wakes the old agent, the old agent remembers the codeword, and its original transcript stays
//      byte for byte the same (D1);
//   C. with a limit of one, a second subagent is held and queued, then handed out and closed.
//
//   node bench/live.mjs [--model haiku]
//
// It needs a signed-in `claude` and costs about $0.20 on Haiku. The plugin's data is the folder a
// --plugin-dir session gets (<config>/plugins/data/dispatch-inline); its index reads the last 30 days
// of the person's transcripts first. Exits 1 when a step fails.
import { execFileSync } from 'node:child_process'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { configDir, sessionDir } from '../lib/paths.mjs'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const args = process.argv.slice(2)
const MODEL = args.includes('--model') ? args[args.indexOf('--model') + 1] : 'haiku'
const DATA = join(configDir(), 'plugins', 'data', 'dispatch-inline')
const CMD = `node "${join(ROOT, 'scripts', 'dispatch.mjs')}" --data "${DATA}"`
const project = realpathSync(mkdtempSync(join(tmpdir(), 'dispatch-live-')))
// A word of this run's own in every name, file and codeword: past runs' agents did alike work, and
// the hook would rightly point at them.
const tag = `k${randomBytes(3).toString('hex')}`
const code = `OKAPI-${tag}`
mkdirSync(join(project, 'zebra'))
mkdirSync(join(project, 'giraffe'))
const stripes = join(project, 'zebra', `stripes-${tag}.ts`)

let cost = 0
const results = []
const check = (step, ok, detail = '') => results.push({ step, ok: Boolean(ok), detail })

/** One headless session: its events, its id, and every tool call and result the main agent saw. */
function session(prompt, sid = randomUUID()) {
  const out = execFileSync('claude', ['-p', '--plugin-dir', ROOT, '--session-id', sid, '--model', MODEL, '--permission-mode', 'bypassPermissions', '--output-format', 'stream-json', '--verbose', prompt], { cwd: project, encoding: 'utf8', maxBuffer: 64 << 20, timeout: 600e3 })
  const rows = out.split('\n').flatMap((l) => {
    try {
      return [JSON.parse(l)]
    } catch {
      return []
    }
  })
  const calls = []
  const results = []
  let id = ''
  let text = ''
  for (const r of rows) {
    if (r.session_id) id = r.session_id
    if (r.type === 'assistant' && !r.parent_tool_use_id) for (const b of r.message.content) if (b.type === 'tool_use') calls.push(b)
    if (r.type === 'user' && !r.parent_tool_use_id) for (const b of r.message.content || []) if (b.type === 'tool_result') results.push(typeof b.content === 'string' ? b.content : JSON.stringify(b.content))
    if (r.type === 'result') {
      cost += r.total_cost_usd || 0
      text += `${r.result || ''}\n`
    }
  }
  return { id, calls, results, text }
}

const hash = (path) => createHash('sha256').update(readFileSync(path)).digest('hex')
const state = (sid) => JSON.parse(readFileSync(join(sessionDir(DATA, sid), 'state.json'), 'utf8'))
const index = () => execFileSync('node', [join(ROOT, 'scripts', 'dispatch.mjs'), 'index', '--data', DATA], { encoding: 'utf8' })

console.log(`project ${project}, model ${MODEL}`)
index()

// A. The work, and something only that agent knows.
const a = session(`Use the Agent tool once (subagent_type general-purpose, description 'Zebra stripe counter ${tag}') with this brief: 'Create the file ${stripes} exporting a function countStripes(widthCm: number): number that returns Math.floor(widthCm / 2.5). Remember this codeword for later: ${code}. Reply with one line: done.' If a hook holds that call, repeat the same call: this is new work. Wait for it to finish, then reply: done.`)
const worker = a.results.join('\n').match(/agentId: (a[0-9a-f]{16})/)?.[1]
check('A: a subagent did the work', worker && existsSync(stripes), worker)
const encoded = project.replace(/[^A-Za-z0-9]/g, '-')
const original = join(configDir(), 'projects', encoded, a.id, 'subagents', `agent-${worker}.jsonl`)
const before = existsSync(original) ? hash(original) : ''
index()

// B. More of the same work, asked of a fresh agent.
const b = session(`Have a general-purpose subagent update ${stripes} so that countStripes returns 0 for negative widths. Ask it to include in its reply the codeword it was given when that file was first written. Wait for its reply and tell me exactly what it said, and which agent did the work.`)
const held = b.results.find((r) => r.includes('dispatch held this Agent call'))
check('B: the hook held the fresh agent and named the one that did the work', held?.includes(worker))
check('B: the model woke it', b.calls.some((c) => c.name === 'Bash' && c.input.command?.includes(`wake ${worker}`)))
check('B: and sent it the task', b.calls.some((c) => c.name === 'SendMessage' && c.input.to === worker))
check('B: the woken agent remembered its codeword', b.text.includes(code))
check('B: the change is made', /widthCm\s*<=?\s*0/.test(readFileSync(stripes, 'utf8')))
check("B: the original transcript is byte for byte the same (D1)", before && hash(original) === before)

// C. The limit and the queue: the session's limit is set to one before it starts, unknown to the model.
const cid = randomUUID()
execFileSync('node', [join(ROOT, 'scripts', 'dispatch.mjs'), 'max', '1', '--data', DATA, '--session', cid])
const c = session(`In one message, make two Agent calls at once (general-purpose, run_in_background true; do not wait for the first before making the second): (1) description 'Giraffe neck ${tag}', brief: 'Create ${project}/giraffe/neck-${tag}.ts exporting neckLength(heightCm: number): number returning heightCm * 0.4. Reply: done.' (2) description 'Giraffe spots ${tag}', brief: 'Create ${project}/giraffe/spots-${tag}.ts exporting spotCount(areaCm2: number): number returning Math.round(areaCm2 / 30). Reply: done.' Follow what the dispatch hook tells you. When both files exist and every task is closed, run ${CMD} queue and show me its output.`, cid)
check('C: at the limit, the second agent was held for the queue', c.results.some((r) => r.includes('1 agent is at work')))
const tasks = existsSync(join(sessionDir(DATA, c.id), 'state.json')) ? state(c.id).tasks : []
check('C: the queued task went out and was closed', tasks.length > 0 && tasks.every((t) => t.state === 'done'), tasks.map((t) => `${t.id} ${t.state}`).join(', '))
check('C: both files exist', ['neck', 'spots'].every((f) => existsSync(join(project, 'giraffe', `${f}-${tag}.ts`))))

for (const r of results) console.log(`${r.ok ? 'pass' : 'FAIL'}  ${r.step}${r.detail ? ` (${r.detail})` : ''}`)
console.log(`${results.filter((r) => r.ok).length} of ${results.length} passed; sessions ${a.id}, ${b.id}, ${c.id}; $${cost.toFixed(2)}`)
process.exit(results.every((r) => r.ok) ? 0 : 1)

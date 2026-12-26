// Starts the service, asks it what people typed, one request after another, prints the answers and
// how long they took together. The service is whatever `node server.mjs` is.
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { readFileSync } from 'node:fs'
import { Agent, get } from 'node:http'
import { join } from 'node:path'

const folder = process.argv[2]
const typed = readFileSync(join(folder, 'typed'), 'utf8').trimEnd().split('\n')
const server = spawn('node', ['server.mjs', join(folder, 'names')], { stdio: ['ignore', 'pipe', 'inherit'] })
const port = String((await once(server.stdout, 'data'))[0]).trim()
const agent = new Agent({ keepAlive: true, maxSockets: 1 })

const ask = (query) => new Promise((resolve, reject) => {
  get({ agent, port, path: `/find?q=${encodeURIComponent(query)}` }, (response) => {
    let body = ''
    response.setEncoding('utf8').on('data', (part) => (body += part)).on('end', () => resolve(body))
  }).on('error', reject)
})

await ask(typed[0]) // the first request opens the connection
const answers = []
const start = performance.now()
for (const query of typed) answers.push(await ask(query))
const ms = performance.now() - start
console.log(answers.join('\n'))
console.error(`ms: ${ms.toFixed(3)}`)
agent.destroy()
server.kill()
await once(server, 'exit') // its memory counts once it is over

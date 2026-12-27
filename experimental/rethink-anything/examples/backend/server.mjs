// A small service: GET /find?q=... answers with the ten names of the catalogue closest to what was
// typed, spelling mistakes and all.   node server.mjs <file with the names, one a line>
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { find } from './search.mjs'

const names = readFileSync(process.argv[2], 'utf8').trimEnd().split('\n')

const server = createServer((request, response) => {
  const query = new URL(request.url, 'http://localhost').searchParams.get('q')
  response.setHeader('content-type', 'application/json')
  response.end(JSON.stringify(find(names, query)))
})
server.listen(0, '127.0.0.1', () => console.log(server.address().port))

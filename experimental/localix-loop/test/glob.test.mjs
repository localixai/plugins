import { test } from 'node:test'
import assert from 'node:assert/strict'
import { isProtected, matches } from '../lib/glob.mjs'

test('** spans folders, * stays within one', () => {
  assert.equal(matches('tests/**', 'tests/a/b.test.js'), true)
  assert.equal(matches('**/*.test.js', 'src/deep/x.test.js'), true)
  assert.equal(matches('**/*.test.js', 'x.test.js'), true)
  assert.equal(matches('src/*.js', 'src/a/b.js'), false)
  assert.equal(matches('src/?.js', 'src/a.js'), true)
})

test('a plain path protects itself and everything under it', () => {
  assert.equal(matches('tests', 'tests/unit/a.js'), true)
  assert.equal(matches('score.mjs', 'score.mjs'), true)
  assert.equal(matches('score.mjs', 'score.mjs.bak'), false)
  assert.equal(matches('./scripts/score', 'scripts/score'), true)
})

test('dots and other regex characters are literal', () => {
  assert.equal(matches('a.b', 'axb'), false)
  assert.equal(isProtected(['x', 'y/**'], 'y/z'), true)
  assert.equal(isProtected([], 'anything'), false)
})

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { toCents } from '../src/round.mjs'

test('whole amounts', () => assert.equal(toCents(2), 2))
test('two decimals stay', () => assert.equal(toCents(1.25), 1.25))
test('three decimals round', () => assert.equal(toCents(1.234), 1.23))
test('half a cent rounds up', () => assert.equal(toCents(0.125), 0.13))
// Billing asked for banker's rounding here; it contradicts the test above.
test('half a cent rounds to even', () => assert.equal(toCents(0.125), 0.12))

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { slugify } from '../src/slugify.mjs'

test('lowercases', () => assert.equal(slugify('Hello'), 'hello'))
test('spaces become hyphens', () => assert.equal(slugify('hello big world'), 'hello-big-world'))
test('punctuation goes', () => assert.equal(slugify('Hello, World!'), 'hello-world'))
test('runs of separators collapse', () => assert.equal(slugify('a  --  b__c'), 'a-b-c'))
test('no hyphen at the ends', () => assert.equal(slugify('  -Trim me-  '), 'trim-me'))
test('accents are dropped', () => assert.equal(slugify('Café déjà vu'), 'cafe-deja-vu'))
test('digits stay', () => assert.equal(slugify('Top 10 of 2026'), 'top-10-of-2026'))
test('maxLength cuts at a hyphen', () => assert.equal(slugify('one two three four', { maxLength: 12 }), 'one-two'))

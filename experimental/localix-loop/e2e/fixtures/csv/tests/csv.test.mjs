import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parse } from '../src/csv.mjs'

test('one row', () => assert.deepEqual(parse('a,b,c'), [['a', 'b', 'c']]))
test('several rows', () => assert.deepEqual(parse('a,b\nc,d'), [['a', 'b'], ['c', 'd']]))
test('a final newline adds no row', () => assert.deepEqual(parse('a,b\n'), [['a', 'b']]))
test('CRLF line endings', () => assert.deepEqual(parse('a,b\r\nc,d\r\n'), [['a', 'b'], ['c', 'd']]))
test('empty fields', () => assert.deepEqual(parse(',a,,'), [['', 'a', '', '']]))
test('empty input', () => assert.deepEqual(parse(''), []))
test('quoted delimiter', () => assert.deepEqual(parse('"a,b",c'), [['a,b', 'c']]))
test('escaped quote', () => assert.deepEqual(parse('"say ""hi""",x'), [['say "hi"', 'x']]))
test('newline inside quotes', () => assert.deepEqual(parse('"line1\nline2",z\nnext,row'), [['line1\nline2', 'z'], ['next', 'row']]))
test('custom delimiter', () => assert.deepEqual(parse('a;b;"c;d"', { delimiter: ';' }), [['a', 'b', 'c;d']]))
test('header rows become objects', () =>
  assert.deepEqual(parse('name,age\nAda,36\nAlan,41', { header: true }), [
    { name: 'Ada', age: '36' },
    { name: 'Alan', age: '41' },
  ]))
test('trim unquoted fields only', () => assert.deepEqual(parse(' a , " b " ,c ', { trim: true }), [['a', ' b ', 'c']]))
test('unterminated quote names its line', () =>
  assert.throws(() => parse('a,b\nc,d\n"open,e\nf'), { message: 'unterminated quote on line 3' }))
test('quotes in the middle of an unquoted field are literal', () => assert.deepEqual(parse('a"b,c'), [['a"b', 'c']]))

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { shellWrites } from '../lib/shell.mjs'

const w = (command, cwd = '/w') => shellWrites(command, cwd)

test('a redirection writes its target; a heredoc body is text, not commands', () => {
  const heredoc = "mkdir -p /p/zebra && cat > /p/zebra/stripes.ts <<'EOF'\nexport const f = (a) => a > 1 ? 'x' : \"y\nEOF\necho done"
  assert.deepEqual(w(heredoc), ['/p/zebra/stripes.ts'])
  assert.deepEqual(w('echo hi >> notes/log.md; echo x >/dev/null 2>&1; echo y >&2'), ['/w/notes/log.md'])
  assert.deepEqual(w('node -e "fs.writeFileSync(1); a > b" > out.txt'), ['/w/out.txt'])
  assert.deepEqual(w('cat <<< "a > b" > here.txt'), ['/w/here.txt'])
  assert.deepEqual(w('if [ -f a ]; then echo 1 > flag.txt; fi'), ['/w/flag.txt'])
})

test('tee, cp and mv to a file, sed -i in both dialects', () => {
  assert.deepEqual(w('npm test 2>&1 | tee test-output.log'), ['/w/test-output.log'])
  assert.deepEqual(w('FOO=1 tee -a /abs/t.log < in.txt'), ['/abs/t.log'])
  assert.deepEqual(w("sed -i '' 's/a/b/' src/a.ts src/b.ts"), ['/w/src/a.ts', '/w/src/b.ts'])
  assert.deepEqual(w("sed -i 's/a/b/' -e x src/c.ts"), ['/w/src/c.ts'])
  assert.deepEqual(w("sed 's/a/b/' src/a.ts > src/a.out.ts"), ['/w/src/a.out.ts'])
  // A copy into a folder names no file, and `cd` moves where relative paths point.
  assert.deepEqual(w('cd sub && cp ../a.json b.json && mv x.txt dir/'), ['/w/sub/b.json'])
})

test('what cannot be known is left out', () => {
  assert.deepEqual(w('echo $X > "$OUT"; echo > ~/f.txt; echo > *.txt; echo > `pwd`/x.txt'), [])
  assert.deepEqual(w('git diff > patch.diff', ''), [])
  assert.deepEqual(w('echo "unclosed > a.txt'), [])
  assert.deepEqual(w(undefined), [])
})

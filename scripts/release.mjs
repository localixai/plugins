#!/usr/bin/env node
// One way to release any plugin of the hub. A release is a tag `<plugin>-v<version>` on main; the
// tag's workflow (release.yml) checks it again and publishes the GitHub release from the changelog.
//
//   scripts/release.mjs <plugin> <version>          bump, move Unreleased, check, commit and tag
//   scripts/release.mjs <plugin> <version> --push   the same, then push main and the tag
//   scripts/release.mjs <plugin> <version> --dry    say what it would do, change nothing
//   scripts/release.mjs verify <tag>                the tag names a plugin at that version (CI)
//   scripts/release.mjs notes <tag>                 the release's notes: the changelog's section, how to install (CI)
//   scripts/release.mjs pack <tag> <dir>            the plugin as <name>-<version>.zip and its .sha256 in <dir> (CI)
//
// Several plugins at once: release each, then push main with at most three tags at a time. GitHub starts
// nothing for more; `gh workflow run release.yml -f tag=<tag>` publishes a tag it passed over.
//
// The version lives in a plugin's .claude-plugin/plugin.json and, if it has them, its package.json and
// the Agent Plugins manifest (plugin.json at its top); they move together. The changelog's `## Unreleased` becomes `## <version>`: what is released is
// what was written down, and a release with nothing written down is refused.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SEMVER = /^\d+\.\d+\.\d+$/;

const fail = (message) => {
  console.error(`release: ${message}`);
  process.exit(1);
};
const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' }).trim();

function plugins() {
  const market = JSON.parse(readFileSync(join(ROOT, '.claude-plugin/marketplace.json'), 'utf8'));
  // Only the plugins of this repository: an external entry is released from its own.
  return market.plugins.filter((p) => typeof p.source === 'string').map((p) => p.name);
}

/** A plugin's folder: plugins/<name> or experimental/<name>, as the marketplace says. */
function folder(name) {
  const market = JSON.parse(readFileSync(join(ROOT, '.claude-plugin/marketplace.json'), 'utf8'));
  return market.plugins.find((p) => p.name === name).source.slice(2);
}

/** The files that carry a plugin's version, each with the version it says. */
function manifests(name) {
  const dir = join(ROOT, folder(name));
  return ['.claude-plugin/plugin.json', 'package.json', 'plugin.json']
    .map((file) => join(dir, file))
    .filter((file) => existsSync(file))
    .map((file) => ({ file, version: JSON.parse(readFileSync(file, 'utf8')).version }));
}

function parseTag(tag) {
  const match = /^(.+)-v(\d+\.\d+\.\d+)$/.exec(tag ?? '');
  if (!match) fail(`${tag}: a release tag is <plugin>-v<major.minor.patch>`);
  const [, name, version] = match;
  if (!plugins().includes(name)) fail(`${tag}: no plugin ${name} in the marketplace (${plugins().join(', ')})`);
  return { name, version };
}

/** The changelog's section under `## <heading>`, without the heading; '' when it is empty. */
function section(text, heading) {
  const lines = text.split('\n');
  const start = lines.findIndex((line) => line.trim() === `## ${heading}`);
  if (start < 0) return null;
  const end = lines.findIndex((line, at) => at > start && line.startsWith('## '));
  return lines
    .slice(start + 1, end < 0 ? undefined : end)
    .join('\n')
    .trim();
}

const changelog = (name) => join(ROOT, folder(name), 'CHANGELOG.md');

function verify(tag) {
  const { name, version } = parseTag(tag);
  for (const { file, version: has } of manifests(name)) {
    if (has !== version) fail(`${tag}: ${file.slice(ROOT.length + 1)} says ${has}`);
  }
  const notes = section(readFileSync(changelog(name), 'utf8'), version);
  if (!notes) fail(`${tag}: ${folder(name)}/CHANGELOG.md has no "## ${version}" with something under it`);
  return { name, version, notes };
}

// What a person runs the plugin with: its folder less its pictures (a font in assets/ stays: a plugin may
// read it) and what only working on it needs.
const DEV_ONLY = [
  'test', 'bench', 'e2e', 'source', 'results', 'fixtures', 'config', '.claude', 'AGENTS.md', '.gitignore', 'tsconfig.json',
  'assets/source', 'examples/*.gif', ...['svg', 'png', 'jpg', 'gif', 'webp'].map((type) => `assets/*.${type}`),
];

/** The tag's plugin folder as `<name>-<version>.zip` (one `<name>/` folder inside) and its SHA-256. */
function pack(tag, dir) {
  const { name, version } = verify(tag);
  const zip = join(dir, `${name}-${version}.zip`);
  const exclude = DEV_ONLY.map((path) => `:(exclude)${path}`);
  // In CI the checkout is the tag's commit, and the tag itself may not have been fetched.
  let ref = 'HEAD';
  try {
    ref = git('rev-parse', '--verify', '-q', `${tag}^{commit}`);
  } catch {
    // not here: HEAD is the tag's commit
  }
  git('archive', '--format=zip', `--prefix=${name}/`, '-o', zip, `${ref}:${folder(name)}`, '--', '.', ...exclude);
  const sum = createHash('sha256').update(readFileSync(zip)).digest('hex');
  writeFileSync(`${zip}.sha256`, `${sum}  ${name}-${version}.zip\n`);
  return zip;
}

/** The release's notes: what changed, then the two ways in (the first needs Claude Code 2.1.292). */
function notes(tag) {
  const { name, version, notes: changes } = verify(tag);
  return `${changes}

## Install

\`\`\`sh
claude plugin install ${name} --marketplace localixai/plugins
\`\`\`

Or try this release without installing it: download \`${name}-${version}.zip\` below and run
\`claude --plugin-dir ${name}-${version}.zip\`.
`;
}

function newer(a, b) {
  const [x, y] = [a, b].map((v) => v.split('.').map(Number));
  for (let i = 0; i < 3; i += 1) if (x[i] !== y[i]) return x[i] > y[i];
  return false;
}

function release(name, version, flags) {
  if (!plugins().includes(name)) fail(`no plugin ${name} in the marketplace (${plugins().join(', ')})`);
  if (!SEMVER.test(version ?? '')) fail(`${version}: a version is major.minor.patch`);
  const tag = `${name}-v${version}`;
  const current = manifests(name);
  const was = current[0].version;
  if (current.some((m) => m.version !== was)) fail(`${folder(name)}: its manifests disagree on the version now`);
  // A plugin's first release may carry the version its manifests started with (dispatch 0.1.0).
  const first = !git('tag', '-l', `${name}-v*`);
  if (!newer(version, was) && !(first && version === was)) fail(`${version} is not after ${name}'s ${was}`);
  if (git('tag', '-l', tag)) fail(`${tag} exists already`);
  if (git('rev-parse', '--abbrev-ref', 'HEAD') !== 'main' && !flags.dry) fail('release from main');
  if (git('status', '--porcelain') && !flags.dry) fail('the working tree has changes: commit or set them aside first');

  const log = readFileSync(changelog(name), 'utf8');
  const unreleased = section(log, 'Unreleased');
  if (!unreleased) fail(`${folder(name)}/CHANGELOG.md has nothing under "## Unreleased": write down what changes first`);

  console.log(`${name} ${was} → ${version}, tag ${tag}`);
  console.log(`  ${current.map((m) => m.file.slice(ROOT.length + 1)).join(', ')}, CHANGELOG.md`);
  if (flags.dry) return;

  for (const { file } of current) {
    const text = readFileSync(file, 'utf8');
    writeFileSync(file, text.replace(/("version"\s*:\s*")[^"]+(")/, `$1${version}$2`));
  }
  writeFileSync(changelog(name), log.replace(/^## Unreleased[ \t]*$/m, `## ${version}`));
  verify(tag);

  execFileSync(join(ROOT, 'scripts/check'), [name], { cwd: ROOT, stdio: 'inherit' });
  git('add', '--', folder(name));
  git('commit', '-q', '-m', `${name} ${version}`);
  git('tag', '-a', tag, '-m', `${name} ${version}`);
  console.log(`committed and tagged ${tag}`);
  if (flags.push) {
    execFileSync('git', ['push', '--atomic', 'origin', 'main', tag], { cwd: ROOT, stdio: 'inherit' });
    console.log('pushed: release.yml publishes the GitHub release');
  } else {
    console.log(`push with: git push --atomic origin main ${tag}`);
  }
}

const [first, second, ...rest] = process.argv.slice(2);
if (!first || first === '-h' || first === '--help') {
  console.log(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1, 17).join('\n').replace(/^\/\/ ?/gm, ''));
} else if (first === 'verify') {
  const { name, version } = verify(second);
  console.log(`${second}: ${name} ${version}, manifests and changelog agree`);
} else if (first === 'notes') {
  process.stdout.write(notes(second));
} else if (first === 'pack') {
  console.log(pack(second, rest[0] ?? '.'));
} else {
  release(first, second, { push: rest.includes('--push'), dry: rest.includes('--dry') });
}

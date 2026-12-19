import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
// Every run goes through a junction, the way the hosts link the skill.
const root = mkdtempSync(join(tmpdir(), 'clean-skill-axes-'));
symlinkSync(HERE, join(root, 'scripts'), process.platform === 'win32' ? 'junction' : 'dir');
process.on('exit', () => rmSync(root, { recursive: true, force: true }));
const run = (...args) => spawnSync(process.execPath, [join(root, 'scripts', 'axes.mjs'), ...args], {
  encoding: 'utf8',
});

let made = 0;
function tree(files) {
  const folder = join(root, 'tree-' + ++made, 'skills');
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(folder, name)), { recursive: true });
    writeFileSync(join(folder, name), text);
  }
  return folder;
}

const ROUTER = '---\nname: webkit\ndescription: "Web work."\n---\n\n# webkit\n\n| The request | Module |\n| --- | --- |\n| a public page | [fetch](references/fetch.md) |\n| his signed-in pages | [chrome](references/chrome.md) |\n';
const AXIS = { 'web/webkit/SKILL.md': ROUTER, 'web/webkit/references/fetch.md': '# fetch\n', 'web/webkit/references/chrome.md': '# chrome\n', 'web/webkit/scripts/tabs.mjs': 'export {};\n' };
const CALLER = (body) => ({ 'repo/caller/SKILL.md': '---\nname: caller\ndescription: "Calls the web kit."\n---\n\n# caller\n\n' + body + '\n' });
const names = JSON.stringify(['oldscrape']);

test('an axis under the cap whose callers go through its link passes', () => {
  const r = run(tree({ ...AXIS, ...CALLER('Count the tabs with \x60node ~/.agents/skills/webkit/scripts/tabs.mjs\x60.') }));
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /^axes: 1 axes, 0 red$/m);
});

test('an axis router at 10,000 bytes or more fails at its first line', () => {
  const r = run(tree({ ...AXIS, 'web/webkit/SKILL.md': ROUTER + '\n' + 'x'.repeat(10000) + '\n' }));
  assert.equal(r.status, 1);
  assert.match(r.stdout, /^.*web\/webkit\/SKILL\.md:1: the router of axis webkit is 10,\d{3} bytes; an axis's router stays under 10,000/m);
});

test('a router without a Module column is no axis, whatever its size', () => {
  const big = '---\nname: rules\ndescription: "Rules."\n---\n\n| You are about to | Read |\n| --- | --- |\n| cut | [cut](references/cut.md) |\n| name | [naming](references/naming.md) |\n' + 'x'.repeat(12000) + '\n';
  const r = run(tree({ 'repo/rules/SKILL.md': big, 'repo/rules/references/cut.md': '# cut\n', 'repo/rules/references/naming.md': '# naming\n' }));
  assert.equal(r.status, 0, r.stdout);
  assert.match(r.stdout, /^axes: 0 axes, 0 red$/m);
});

test('a module still named after a retired skill fails in the router row and in the path, given the contract', () => {
  const files = { ...AXIS, 'web/webkit/SKILL.md': ROUTER + '| a page that refuses | [oldscrape](references/oldscrape.md) |\n', 'web/webkit/references/oldscrape.md': '# oldscrape\n', 'web/webkit/scripts/oldscrape.mjs': 'export {};\n' };
  const folder = tree({ ...files, 'retired.json': names });
  const r = run(folder, '--retired', join(folder, 'retired.json'));
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stdout, /web\/webkit\/SKILL\.md:12: module oldscrape of axis webkit carries the retired name oldscrape/);
  assert.match(r.stdout, /web\/webkit\/references\/oldscrape\.md: module oldscrape of axis webkit carries the retired name oldscrape/);
  assert.match(r.stdout, /web\/webkit\/scripts\/oldscrape\.mjs: module oldscrape of axis webkit carries the retired name oldscrape/);
  const unread = run(folder);
  assert.equal(unread.status, 0, unread.stdout);
  assert.match(unread.stdout, /retired names not read: no --retired list/);
});

test('a module named by its role word passes the same contract', () => {
  const folder = tree({ ...AXIS, 'retired.json': names });
  const r = run(folder, '--retired', join(folder, 'retired.json'));
  assert.equal(r.status, 0, r.stdout + r.stderr);
});

test('a skill reaching an axis script through the repository or a module-named link fails, and its tests do not', () => {
  const folder = tree({ ...AXIS, ...CALLER('Count the tabs with \x60node skills/web/webkit/scripts/tabs.mjs\x60, or \x60~/.agents/skills/chrome/scripts/tabs.mjs\x60.'),
    'repo/caller/scripts/count.mjs': "import { tabs } from '../../../web/webkit/scripts/tabs.mjs';\nimport { near } from '../../webkit/scripts/tabs.mjs';\n",
    'repo/caller/scripts/count.test.mjs': "import { tabs } from '../../../web/webkit/scripts/tabs.mjs';\n" });
  const r = run(folder);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /repo\/caller\/SKILL\.md:8: reaches webkit's script through web\/webkit\/scripts\//);
  assert.match(r.stdout, /repo\/caller\/SKILL\.md:8: reaches module chrome of axis webkit through a link named for the module/);
  assert.match(r.stdout, /repo\/caller\/scripts\/count\.mjs:1: reaches webkit's script through web\/webkit\/scripts\//);
  assert.match(r.stdout, /repo\/caller\/scripts\/count\.mjs:2: reaches webkit's script through \.\.\/webkit\/scripts\//);
  assert.doesNotMatch(r.stdout, /count\.test\.mjs/);
  assert.match(r.stdout, /^axes: 1 axes, 4 red$/m);
});

test('a missing folder, argument or invalid list is a usage error', () => {
  assert.equal(run().status, 2);
  assert.equal(run(join(root, 'no-such-tree')).status, 2);
  assert.equal(run(tree(AXIS), '--retired', join(root, 'missing.json')).status, 2);
  const folder = tree({ ...AXIS, 'invalid.json': JSON.stringify(['../oldscrape']) });
  const invalid = run(folder, '--retired', join(folder, 'invalid.json'));
  assert.equal(invalid.status, 2);
  assert.match(invalid.stderr, /expected a JSON array of lowercase skill names/);
});

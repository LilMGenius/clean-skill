import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
// Every run goes through a junction to this folder, the way the skills directories link the skill.
const root = mkdtempSync(join(tmpdir(), 'clean-skill-names-'));
symlinkSync(HERE, join(root, 'scripts'), process.platform === 'win32' ? 'junction' : 'dir');
process.on('exit', () => rmSync(root, { recursive: true, force: true }));
const run = (...args) => spawnSync(process.execPath, [join(root, 'scripts', 'names.mjs'), ...args], { encoding: 'utf8' });

let made = 0;
function tree(files) {
  const folder = join(root, 'skills-' + ++made);
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(folder, name)), { recursive: true });
    writeFileSync(join(folder, name), text);
  }
  return folder;
}

const ROUTER = '# Kit\n\n| Asks | Module |\n| --- | --- |\n| fetch | [fetch](references/fetch.md) |\n\nSee [the products](references/PRODUCTS.md).\n';

test('modules SKILL.md reaches in lowercase and references in uppercase pass', () => {
  const r = run(tree({ 'web/kit/SKILL.md': ROUTER, 'web/kit/references/fetch.md': '# Fetch\n\n[retry](./net/retry.md#limits)\n', 'web/kit/references/net/retry.md': '# Retry\n', 'web/kit/references/PRODUCTS.md': '# Products\n' }));
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /^names: 1 skills, 3 files, 0 red$/m);
});

test('a lowercase file only a reference links fails, and so does one nothing links', () => {
  const r = run(tree({ 'kit/SKILL.md': ROUTER, 'kit/references/fetch.md': '# Fetch\n', 'kit/references/PRODUCTS.md': '[prices](prices.md)\n', 'kit/references/prices.md': '# Prices\n', 'kit/references/left.md': '# Left\n' }));
  assert.equal(r.status, 1);
  assert.match(r.stdout, /^kit\/references\/prices\.md: a reference takes an uppercase name, such as PRICES\.md/m);
  assert.match(r.stdout, /^kit\/references\/left\.md: a reference takes an uppercase name, such as LEFT\.md/m);
  assert.match(r.stdout, /, 2 red$/m);
});

test('with modules beside SKILL.md every reference is uppercase, linked or not', () => {
  const folder = tree({ 'kit/SKILL.md': '# Kit\n\n[layout](layout.md) and [products](references/products.md)\n', 'kit/layout.md': '# Layout\n', 'kit/references/products.md': '# Products\n' });
  assert.equal(run(folder).status, 0);
  const r = run(folder, '--flat');
  assert.equal(r.status, 1);
  assert.match(r.stdout, /^kit\/references\/products\.md: a reference takes an uppercase name, such as PRODUCTS\.md$/m);
  assert.match(r.stdout, /, 1 red$/m);
});

test('an uppercase module beside SKILL.md fails', () => {
  const r = run(tree({ 'kit/SKILL.md': '# Kit\n', 'kit/LAYOUT.md': '# Layout\n' }));
  assert.equal(r.status, 1);
  assert.match(r.stdout, /^kit\/LAYOUT\.md: a module beside SKILL\.md starts lowercase$/m);
});

test('a linked folder routes the files directly in it and nothing deeper', () => {
  const r = run(tree({ 'kit/SKILL.md': '# Kit\n\nThe [principles](references/principles/).\n', 'kit/references/principles/honestCode.md': '# honestCode\n', 'kit/references/principles/old/left.md': '# Left\n' }));
  assert.equal(r.status, 1);
  assert.match(r.stdout, /^kit\/references\/principles\/old\/left\.md: /m);
  assert.match(r.stdout, /, 1 red$/m);
});

test('the case file keeps the name cases.mjs reads, with modules beside SKILL.md too', () => {
  const r = run(tree({ 'kit/SKILL.md': '# Kit\n', 'kit/references/cases.md': '# Cases\n', 'kit/references/cases-old.md': '# Old\n' }), '--flat');
  assert.equal(r.status, 1);
  assert.match(r.stdout, /^kit\/references\/cases-old\.md: /m);
  assert.match(r.stdout, /, 1 red$/m);
});

test('a link inside code routes nothing', () => {
  const fence = '\x60\x60\x60';
  const r = run(tree({ 'kit/SKILL.md': '# Kit\n\n' + fence + '\n[draft](references/draft.md)\n' + fence + '\n', 'kit/references/draft.md': '# Draft\n' }));
  assert.equal(r.status, 1);
});

test('a missing folder, a folder with no skill and an unknown option exit 2', () => {
  assert.equal(run(join(root, 'nowhere')).status, 2);
  assert.equal(run(tree({ 'notes/README.md': '# Notes\n' })).status, 2);
  assert.equal(run('--deep').status, 2);
});

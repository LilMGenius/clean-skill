import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
// Every run goes through a junction to this folder, the way the skills directories link the skill.
const root = mkdtempSync(join(tmpdir(), 'clean-skill-cases-'));
symlinkSync(HERE, join(root, 'scripts'), process.platform === 'win32' ? 'junction' : 'dir');
process.on('exit', () => rmSync(root, { recursive: true, force: true }));
const run = (...args) => spawnSync(process.execPath, [join(root, 'scripts', 'cases.mjs'), ...args], { encoding: 'utf8' });

let made = 0;
function skill(files) {
  const folder = join(root, 'skill-' + ++made);
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(folder, name)), { recursive: true });
    writeFileSync(join(folder, name), text);
  }
  return folder;
}

const CASES = '# Cases\n\n## A flow cut in two\n\nOn 2026-12-11 a skill handed half of its decision to a sibling in another repository (PROMPT-20261211-213753).\n';
const RULE = '# Cut\n\nA skill carries one flow to the result its requester needs ([case](cases.md#a-flow-cut-in-two)).\n';

test('a rule that links its case, with the date and the capture id only in the case file, passes', () => {
  const r = run(skill({ 'SKILL.md': '# Skill\n\nRead [cut](references/cut.md).\n', 'references/cut.md': RULE, 'references/cases.md': CASES }));
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /^cases: 0 red$/m);
});

test('a dated case left in a rule file fails at its line', () => {
  const r = run(skill({ 'references/cut.md': RULE + '\nMeasured 2026-12-11: a sibling took half the decision.\n', 'references/cases.md': CASES }));
  assert.equal(r.status, 1);
  assert.match(r.stdout, /^references\/cut\.md:5: a dated case/m);
  assert.match(r.stdout, /^cases: 1 red$/m);
});

test('a capture id left in SKILL.md fails, and so does a dated case in a skill with no case file', () => {
  const r = run(skill({ 'SKILL.md': '# Skill\n\nOne job per skill (founder ruling, PROMPT-20261211-072126).\n', 'references/cut.md': '# Cut\n\nMeasured 2026-11-03: one cycle of three was skilled.\n' }));
  assert.equal(r.status, 1);
  assert.match(r.stdout, /^SKILL\.md:3: a dated case/m);
  assert.match(r.stdout, /^references\/cut\.md:3: a dated case/m);
});

test('a case that no rule links fails, as does a link to a case that is not there', () => {
  const r = run(skill({ 'references/cut.md': '# Cut\n\nA skill carries one flow ([case](cases.md#a-flow-cut-in-three)).\n', 'references/cases.md': CASES }));
  assert.equal(r.status, 1);
  assert.match(r.stdout, /^references\/cases\.md:3: case "A flow cut in two" is linked from no rule/m);
  assert.match(r.stdout, /^references\/cut\.md:3: links to cases\.md#a-flow-cut-in-three, which names no case/m);
});

test('a link to a case file the skill does not have fails', () => {
  const r = run(skill({ 'references/cut.md': RULE }));
  assert.equal(r.status, 1);
  assert.match(r.stdout, /links to references\/cases\.md, which does not exist/);
});

test('a date inside code or a link target is no case', () => {
  const text = RULE + '\nRun \x602026-12-11\x60 as the cutoff, or see [the log](https://example.com/2026-12-11).\n\n\x60\x60\x60\nPROMPT-20261211-072126\n\x60\x60\x60\n';
  const r = run(skill({ 'references/cut.md': text, 'references/cases.md': CASES }));
  assert.equal(r.status, 0, r.stdout);
});

test('a missing folder or argument is a usage error', () => {
  assert.equal(run().status, 2);
  assert.equal(run(join(root, 'no-such-skill')).status, 2);
});

test('clean-skill keeps its own cases apart from its rules', () => {
  const r = run(join(HERE, '..'));
  assert.equal(r.status, 0, r.stdout);
});

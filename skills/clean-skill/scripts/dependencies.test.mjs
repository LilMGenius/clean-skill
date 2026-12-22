import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const cli = fileURLToPath(new URL('./dependencies.mjs', import.meta.url));
const pin = 'github:example/skills#' + 'a'.repeat(40);

function repo(t, name, skills) {
  const root = mkdtempSync(join(tmpdir(), 'skill-deps-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const dirs = Object.keys(skills).map(id => './skills/domain/' + id);
  mkdirSync(join(root, '.claude-plugin'));
  writeFileSync(join(root, '.claude-plugin/plugin.json'), JSON.stringify({ name, skills: dirs }));
  for (const [id, manifest] of Object.entries(skills)) {
    const folder = join(root, 'skills/domain', id);
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, 'SKILL.md'), '');
    if (manifest) writeFileSync(join(folder, 'skill.json'), JSON.stringify({ schemaVersion: 1, ...manifest }));
  }
  return root;
}

const run = (...roots) => spawnSync(process.execPath, [cli, ...roots, '--json'], { encoding: 'utf8' });

test('reports local dependencies once and includes a skill without dependencies', t => {
  const root = repo(t, 'mw', { board: null, loop: { dependencies: { 'mw:board': 'workspace:*' } } });
  const result = run(root);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), {
    skills: [
      { id: 'mw:board', edges: [] },
      { id: 'mw:loop', edges: [{ target: 'mw:board', source: 'workspace:*', optional: false }] },
    ],
    findings: [],
  });
});

test('rejects both remnants of an absorption: a self edge and the old skill ID', t => {
  const root = repo(t, 'mw', {
    loop: { dependencies: { 'mw:loop': 'workspace:*', 'mw:board': 'workspace:*' } },
  });
  const result = run(root);
  assert.equal(result.status, 1);
  const { findings } = JSON.parse(result.stdout);
  assert.deepEqual(findings, ['mw:loop: self dependency; use an internal module', 'mw:loop: missing skill mw:board']);
});

test('rejects a cycle across namespaces, including an optional edge', t => {
  const first = repo(t, 'mw', { loop: { dependencies: { 'company:board': pin } } });
  const second = repo(t, 'company', { board: { optionalDependencies: { 'mw:loop': pin } } });
  const result = run(first, second);
  assert.equal(result.status, 1);
  assert.deepEqual(JSON.parse(result.stdout).findings, ['dependency cycle: company:board -> mw:loop -> company:board']);
});

test('rejects conflicting external revisions for the same target', t => {
  const root = repo(t, 'mw', {
    first: { dependencies: { 'other:board': pin } },
    second: { dependencies: { 'other:board': pin.replace(/a+$/, 'b'.repeat(40)) } },
  });
  const result = run(root);
  assert.equal(result.status, 1);
  assert.match(result.stdout, /conflicting pins for other:board/);
});

test('fails if an absorbed module still has an independent manifest', t => {
  const root = repo(t, 'mw', { loop: null });
  const module = join(root, 'skills/domain/loop/board');
  mkdirSync(module);
  writeFileSync(join(module, 'skill.json'), '{"schemaVersion":1}');
  const result = run(root);
  assert.equal(result.status, 1);
  assert.match(result.stdout, /skill.json belongs beside a registered SKILL.md/);
});

test('plans a diamond once in dependency order and skips an unavailable optional skill', t => {
  const root = repo(t, 'mw', {
    loop: { dependencies: { 'mw:board': 'workspace:*', 'mw:todo': 'workspace:*' }, optionalDependencies: { 'other:review': pin } },
    board: { dependencies: { 'mw:reader': 'workspace:*' } },
    todo: { dependencies: { 'mw:reader': 'workspace:*' } },
    reader: null,
  });
  const result = run(root, '--plan', 'mw:loop');
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout).plan.map(x => x.id), ['mw:reader', 'mw:board', 'mw:todo', 'mw:loop']);
});

test('reports peer integration without installing or recursively activating it', t => {
  const root = repo(t, 'mw', {
    loop: { dependencies: { 'mw:machine': 'workspace:*' } },
    machine: { peerDependencies: { 'mw:loop': 'workspace:*' } },
  });
  const result = run(root, '--plan', 'mw:machine');
  assert.equal(result.status, 0, result.stderr);
  const { plan, peers } = JSON.parse(result.stdout);
  assert.deepEqual(plan, [{ id: 'mw:machine', source: 'workspace:*' }]);
  assert.deepEqual(peers, ['mw:loop']);
});

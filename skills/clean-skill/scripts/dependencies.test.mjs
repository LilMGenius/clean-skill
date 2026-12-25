import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const cli = fileURLToPath(new URL('./dependencies.mjs', import.meta.url));
const source = 'github:example/skills';
// A hook that runs this file exports its own GIT_DIR, which would send a fixture's commit into the real repository.
for (const key of Object.keys(process.env)) if (key.startsWith('GIT_')) delete process.env[key];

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
const git = (root, ...args) => {
  const result = spawnSync('git', ['-c', 'user.name=test', '-c', 'user.email=test@example.com', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=none', ...args], { cwd: root, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.trim();
};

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
  const first = repo(t, 'mw', { loop: { dependencies: { 'company:board': source } } });
  const second = repo(t, 'company', { board: { optionalDependencies: { 'mw:loop': source } } });
  const result = run(first, second);
  assert.equal(result.status, 1);
  assert.deepEqual(JSON.parse(result.stdout).findings, ['dependency cycle: company:board -> mw:loop -> company:board']);
});

test('rejects two sources for the same external namespace', t => {
  const root = repo(t, 'mw', {
    first: { dependencies: { 'other:board': source } },
    second: { dependencies: { 'other:board': 'github:example/fork' } },
  });
  const result = run(root);
  assert.equal(result.status, 1);
  assert.match(result.stdout, /conflicting sources for other:board/);
});

test('rejects a revision written into a declaration', t => {
  const root = repo(t, 'mw', { loop: { dependencies: { 'other:board': source + '#' + 'a'.repeat(40) } } });
  const result = run(root);
  assert.equal(result.status, 1);
  assert.match(result.stdout, /invalid dependency other:board/);
});

test('a plan names the commit each checkout stands at', t => {
  const caller = repo(t, 'mw', { loop: { dependencies: { 'other:board': source } } });
  const callee = repo(t, 'other', { board: null });
  const heads = [callee, caller].map(root => {
    git(root, 'init', '-q');
    git(root, 'add', '.');
    git(root, 'commit', '-q', '-m', 'fixture');
    return git(root, 'rev-parse', 'HEAD');
  });
  const result = run(caller, callee, '--plan', 'mw:loop');
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout).plan, [
    { id: 'other:board', source, commit: heads[0] },
    { id: 'mw:loop', source: 'workspace:*', commit: heads[1] },
  ]);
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
    loop: { dependencies: { 'mw:board': 'workspace:*', 'mw:todo': 'workspace:*' }, optionalDependencies: { 'other:review': source } },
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
  assert.deepEqual(plan, [{ id: 'mw:machine', source: 'workspace:*', commit: null }]);
  assert.deepEqual(peers, ['mw:loop']);
});

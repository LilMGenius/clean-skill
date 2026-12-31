import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), 'together.mjs');
const root = mkdtempSync(join(tmpdir(), 'clean-skill-together-'));
process.on('exit', () => rmSync(root, { recursive: true, force: true }));
// A hook that runs this test exports GIT_DIR, which would send every commit below to the real repository.
const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_')));
const git = (...args) => execFileSync('git', ['-C', root, '-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=none', ...args], { env, encoding: 'utf8' });
const run = (...args) => spawnSync(process.execPath, [SCRIPT, ...args], { env, encoding: 'utf8' });

let turn = 0;
function commit(...skills) {
  for (const skill of skills) {
    mkdirSync(join(root, 'skills', skill), { recursive: true });
    writeFileSync(join(root, 'skills', skill, 'SKILL.md'), '# ' + skill + '\n\nturn ' + ++turn + (skill.endsWith('leaver') ? ', then `kit:people`' : '') + '\n');
  }
  git('add', '-A');
  git('commit', '-qm', 'turn ' + turn);
}

test('a skill lists what its commits changed with, across a move, without the sweeps', () => {
  git('init', '-q');
  commit('leaver', 'people');
  commit('leaver', 'people');
  commit('leaver', 'server');
  commit(...['leaver', 'people', 'server', ...'abcdef']);
  mkdirSync(join(root, 'skills', 'company'));
  renameSync(join(root, 'skills', 'leaver'), join(root, 'skills', 'company', 'leaver'));
  commit('company/leaver', 'people');
  const r = run(join(root, 'skills'), '--skill', 'leaver');
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, 'leaver: 4 commits, with people 3, server 1 | names people | named by none\n');
  assert.match(run(join(root, 'skills'), '--skill', 'people').stdout, /\| named by leaver$/m);
});

test('an unknown skill, a missing folder and no folder are usage errors', () => {
  assert.equal(run(join(root, 'skills'), '--skill', 'nobody').status, 2);
  assert.equal(run(join(root, 'nowhere')).status, 2);
  assert.equal(run().status, 2);
});

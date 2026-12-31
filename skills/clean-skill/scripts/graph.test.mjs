import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), 'graph.mjs');
const DATA = {
  skip: ['kit:copy'],
  skills: [
    { id: 'kit:root', does: 'holds the tree' },
    { id: 'kit:draw', parent: 'kit:root', next: 'sketch' },
    { id: 'kit:check', parent: 'kit:root' },
    { id: 'shop:sell' },
    { id: 'kit:planned', parent: 'kit:draw', held: false },
  ],
  ignore: [['kit:check', 'shop:sell']],
  feeds: [['kit:check', 'kit:draw', 'back']],
  edges: [{ from: 'shop:sell', to: 'kit:check', type: 'calls', find: 'ask the checker' }, { from: 'kit:planned', to: 'kit:root', type: 'feeds' }],
};

// Two repositories side by side; every call returns a fresh copy a case can break.
function workshop(t, change = () => {}) {
  const home = mkdtempSync(join(tmpdir(), 'clean-skill-graph-'));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const files = {
    'kit/skills/root/SKILL.md': '---\nname: root\ndescription: "Selling is shop:sell."\n---\n\nCall kit:draw, then [check](../check/SKILL.md).\n',
    'kit/skills/art/draw/SKILL.md': '---\nname: draw\n---\n\nReturn to kit:root.\n',
    'kit/skills/check/SKILL.md': '---\nname: check\n---\n\nTakes the picture of kit:draw. A price is shop:sell\'s.\n',
    'kit/skills/copy/SKILL.md': '---\nname: copy\n---\n\nCall kit:gone.\n',
    'shop/skills/sell/SKILL.md': '---\nname: sell\n---\n\nFirst ask the checker.\n\nSee kit:draw.\n\n| Skill | Gives |\n| --- | --- |\n| kit:draw | a picture |\n',
    'shop/skills/sell/skill.json': '{\n  "schemaVersion": 1,\n  "dependencies": {\n    "kit:root": "github:someone/kit"\n  }\n}\n',
  };
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(dirname(join(home, file)), { recursive: true });
    writeFileSync(join(home, file), text);
  }
  for (const repository of ['kit', 'shop']) mkdirSync(join(home, repository, '.git'));
  const data = structuredClone(DATA);
  change(home, data);
  const list = (entries) => '[\n' + entries.map((entry) => JSON.stringify(entry)).join(',\n') + '\n]';
  writeFileSync(join(home, 'tree.json'), '{\n' + Object.entries(data).map(([key, entries]) => JSON.stringify(key) + ': ' + list(entries)).join(',\n') + '\n}\n');
  const run = (...args) => spawnSync(process.execPath, [SCRIPT, 'kit=' + join(home, 'kit/skills'), 'shop=' + join(home, 'shop/skills'), ...args], { encoding: 'utf8' });
  return { run, read: () => { const result = run('--data', join(home, 'tree.json'), '--json'); return { status: result.status, stderr: result.stderr, ...JSON.parse(result.stdout) }; } };
}
const edge = (graph, from, to) => graph.edges.filter((one) => one.from === from && one.to === to).map((one) => one.type + ' ' + one.at);

test('calls, hand-offs and the tree each cite the line they were read from', (t) => {
  const graph = workshop(t).read();
  assert.equal(graph.stderr, '');
  assert.equal(graph.status, 0);
  assert.deepEqual(edge(graph, 'kit:root', 'kit:draw'), ['calls kit/skills/root/SKILL.md:6', 'contains tree.json:7']);
  assert.deepEqual(edge(graph, 'kit:root', 'kit:check'), ['calls kit/skills/root/SKILL.md:6', 'contains tree.json:8']);
  assert.deepEqual(edge(graph, 'kit:root', 'shop:sell'), [], 'a description is no call');
  assert.deepEqual(edge(graph, 'kit:check', 'shop:sell'), [], 'an ignored line is no call');
  assert.deepEqual(edge(graph, 'kit:draw', 'kit:check'), ['feeds kit/skills/check/SKILL.md:5']);
  assert.deepEqual(edge(graph, 'shop:sell', 'kit:draw'), ['calls shop/skills/sell/SKILL.md:11'], 'the dependency row is cited over the passing line');
  assert.deepEqual(edge(graph, 'shop:sell', 'kit:root'), ['calls shop/skills/sell/skill.json:4']);
  assert.deepEqual(edge(graph, 'shop:sell', 'kit:check'), ['calls shop/skills/sell/SKILL.md:5']);
  assert.deepEqual(edge(graph, 'kit:planned', 'kit:root'), ['feeds tree.json:20']);
  assert.deepEqual(graph.loops.map((loop) => loop.sort()), [['kit:draw', 'kit:root']]);
  assert.equal(graph.nodes.some((node) => node.id === 'kit:copy'), false);
  const planned = graph.nodes.find((node) => node.id === 'kit:planned');
  assert.deepEqual([planned.depth, planned.parent, planned.repo], [2, 'kit:draw', null]);
  assert.equal(graph.nodes.find((node) => node.id === 'kit:root').does, 'holds the tree');
});

test('a rename to the next name and a move to another namespace keep their rows', (t) => {
  const graph = workshop(t, (home) => {
    renameSync(join(home, 'kit/skills/art/draw'), join(home, 'kit/skills/art/sketch'));
    renameSync(join(home, 'kit/skills/check'), join(home, 'shop/skills/check'));
  }).read();
  assert.deepEqual(graph.renamed, [{ row: 'kit:draw', now: 'kit:sketch' }, { row: 'kit:check', now: 'shop:check' }]);
  const sketch = graph.nodes.find((node) => node.id === 'kit:sketch');
  assert.deepEqual([sketch.next, sketch.parent], [null, 'kit:root']);
  assert.deepEqual(edge(graph, 'kit:sketch', 'shop:check'), ['feeds shop/skills/check/SKILL.md:5']);
});

test('each way the data and the folders disagree is named and fails', (t) => {
  for (const [part, change] of [
    ['skill without a row: shop:sell', (home, data) => { data.skills = data.skills.filter((row) => row.id !== 'shop:sell'); data.ignore = []; data.edges = []; }],
    ['row without a folder: kit:lost', (home, data) => { data.skills.push({ id: 'kit:lost' }); }],
    ['row says no folder holds it, and one does: kit:check', (home, data) => { data.skills[2].held = false; }],
    ['no such parent: shop:sell under kit:none', (home, data) => { data.skills[3].parent = 'kit:none'; }],
    ['parents run in a loop', (home, data) => { data.skills[0].parent = 'kit:draw'; }],
    ['names no skill: kit:gone at kit/skills/copy/SKILL.md:5', (home, data) => { data.skip = []; data.skills.push({ id: 'kit:copy' }); }],
    ['no line names it any more: kit:root > shop:sell', (home, data) => { data.ignore.push(['kit:root', 'shop:sell']); }],
    ['the text left the file: shop:sell > kit:check', (home, data) => { data.edges[0].find = 'words nobody wrote'; }],
    ['edge to no node: kit:none > kit:root', (home, data) => { data.edges[1].from = 'kit:none'; }],
  ]) {
    const graph = workshop(t, change).read();
    assert.equal(graph.status, 1, part);
    assert.ok(graph.stderr.includes(part), part + '\n' + graph.stderr);
  }
});

test('without a data file it lists what the folders say, and a wrong call is a usage error', (t) => {
  const { run } = workshop(t, (home) => rmSync(join(home, 'kit/skills/copy'), { recursive: true }));
  const plain = run();
  assert.equal(plain.status, 0, plain.stderr);
  assert.match(plain.stdout, /^graph: 4 nodes, \d+ calls\n/);
  assert.equal(run('--data', 'nowhere.json').status, 2);
  assert.equal(spawnSync(process.execPath, [SCRIPT, 'no-namespace'], { encoding: 'utf8' }).status, 2);
  assert.equal(spawnSync(process.execPath, [SCRIPT], { encoding: 'utf8' }).status, 2);
});

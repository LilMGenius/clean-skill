import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
// Every run goes through a junction to this folder, the way the skills directories link the skill.
const root = mkdtempSync(join(tmpdir(), 'clean-skill-overlap-'));
symlinkSync(HERE, join(root, 'scripts'), process.platform === 'win32' ? 'junction' : 'dir');
process.on('exit', () => rmSync(root, { recursive: true, force: true }));
const run = (...args) => spawnSync(process.execPath, [join(root, 'scripts', 'overlap.mjs'), ...args], { encoding: 'utf8' });

let made = 0;
function tree(files) {
  const folder = join(root, 'tree-' + ++made);
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(folder, name)), { recursive: true });
    writeFileSync(join(folder, name), text);
  }
  return folder;
}

// A run with --json, read back as its exit code, the skills it compared and each pair's two places, sorted.
function pairs(...args) {
  const json = join(root, 'pairs-' + ++made + '.json');
  const r = run(...args, '--json', json);
  const written = r.status === 0 || r.status === 1 ? JSON.parse(readFileSync(json, 'utf8')) : { skills: 0, pairs: [] };
  return { status: r.status, out: r.stdout + r.stderr, skills: written.skills, places: written.pairs.map((p) => [p.a.place, p.b.place].sort()) };
}

const skill = (name, body) => '---\nname: ' + name + '\ndescription: "Owns ' + name + '."\n---\n\n# ' + name + '\n\n' + body + '\n';
// A rule a screen owner states: an instruction with its numbers, on one line as these repositories write it.
const RULE = 'Break body text only between words, keep every heading on one line at each width from 320 to 1440 pixels, and never let a button label wrap onto a second line.';
const REWORDED = 'Break body copy only between words, keep every title on one line at each width from 320 to 1440 pixels, and never let a button label run onto a second line.';
const OWNER = skill('ui-ux', 'Screens are checked at phone and desktop widths.\n\n' + RULE);
const lineOf = (text, needle) => text.split('\n').findIndex((l) => l.includes(needle)) + 1;

test('a rule two skills both state word for word is a pair at its two lines, and the run exits 1', () => {
  const module = '# Text\n\nRead when a frame holds words.\n\n- ' + RULE + '\n';
  const folder = tree({ 'daedal/ui-ux/SKILL.md': OWNER, 'gameui/SKILL.md': skill('gameui', 'In-game frames are checked on captured screens.'), 'gameui/references/text.md': module });
  const r = pairs(folder);
  assert.equal(r.status, 1, r.out);
  // A place names the folder as it was passed, with forward slashes on every platform.
  const at = (file, text) => folder.split('\\').join('/') + '/' + file + ':' + lineOf(text, RULE);
  assert.deepEqual(r.places, [[at('daedal/ui-ux/SKILL.md', OWNER), at('gameui/references/text.md', module)].sort()]);
});

test('the same rule with a few words changed is still a pair', () => {
  const folder = tree({ 'ui-ux/SKILL.md': OWNER, 'gameui/SKILL.md': skill('gameui', REWORDED) });
  const r = pairs(folder);
  assert.equal(r.status, 1, r.out);
  assert.equal(r.places.length, 1);
});

test('a skill that names the owner of the rule and does not restate it makes no pair', () => {
  const caller = skill('gameui', 'Line breaks follow daedal-games:ui-ux \x60wrap\x60.\n\nText wrapping on every product screen is the rule daedal-games:ui-ux owns; this skill checks the frames a player sees inside a running game.');
  const r = pairs(tree({ 'ui-ux/SKILL.md': OWNER, 'gameui/SKILL.md': caller }));
  assert.equal(r.status, 0, r.out);
  assert.equal(r.skills, 2);
  assert.deepEqual(r.places, []);
});

test('folders passed with a name carry it in every place, so two repositories read apart', () => {
  const company = tree({ 'daedal/ui-ux/SKILL.md': OWNER });
  const art = tree({ 'gameui/SKILL.md': skill('gameui', RULE) });
  const r = pairs('daedal-games=' + company, 'gfxgen=' + art);
  assert.equal(r.status, 1, r.out);
  const places = ['daedal-games:daedal/ui-ux/SKILL.md:' + lineOf(OWNER, RULE), 'gfxgen:gameui/SKILL.md:' + lineOf(skill('gameui', RULE), RULE)];
  assert.deepEqual(r.places, [places.sort()]);
  for (const place of places) assert.ok(r.out.includes(place), place);
});

test('frontmatter, fenced code, headings and a table head are not compared, while a table row is', () => {
  const shared = '---\nname: NAME\ndescription: "' + RULE + '"\n---\n\n# ' + RULE + '\n\n\x60\x60\x60text\n' + RULE + '\n\x60\x60\x60\n\n| ' + RULE + ' | Owner of the rule and its check |\n| --- | --- |\n';
  const a = shared.replace('NAME', 'ui-ux') + '| Width checks run at 320, 768 and 1440 | ui-ux |\n\nScreens are checked at phone and desktop widths by their owner.\n';
  const b = shared.replace('NAME', 'gameui') + '| Frames close at their own size on every captured screen | gameui |\n\nIn-game frames are checked on captured screens from the running build.\n';
  const r = pairs(tree({ 'ui-ux/SKILL.md': a, 'gameui/SKILL.md': b }));
  assert.equal(r.status, 0, r.out);
  assert.equal(r.skills, 2);
  const row = '| ' + RULE + ' | the owner |\n';
  const control = pairs(tree({ 'ui-ux/SKILL.md': a + '\n' + row, 'gameui/SKILL.md': b + '\n' + row }));
  assert.equal(control.status, 1, control.out);
  assert.equal(control.places.length, 1);
});

test('a phrase two skills share inside two different rules makes no pair', () => {
  const a = skill('pixelanim', 'Rows run in the order the steps are done, and every action keeps its foot dot on the same pixel from the first frame to the last.');
  const b = skill('pixelbake', 'Rows run in the order the steps are done, and a bake refuses a model whose palette holds more colours than the spec allows for its class.');
  const r = pairs(tree({ 'pixelanim/SKILL.md': a, 'pixelbake/SKILL.md': b }));
  assert.equal(r.status, 0, r.out);
  assert.equal(r.skills, 2);
});

test('a line left with a few words once its code and links are dropped is not compared', () => {
  const line = 'Run \x60node scripts/wrap.mjs --widths 320,390,768,1024,1440 --all --json out/wrap.json\x60 before the [first build](references/build.md).';
  const r = pairs(tree({ 'ui-ux/SKILL.md': skill('ui-ux', line), 'gameui/SKILL.md': skill('gameui', line) }));
  assert.equal(r.status, 0, r.out);
  assert.equal(r.skills, 2);
});

test('two lines of one skill are never a pair', () => {
  const r = pairs(tree({ 'ui-ux/SKILL.md': OWNER, 'ui-ux/references/wrap.md': '# Wrap\n\n' + RULE + '\n' }));
  assert.equal(r.status, 0, r.out);
  assert.equal(r.skills, 1);
});

// The --json file of a run over a tree before a change, as --base reads it.
function baseOf(files) {
  const json = join(root, 'base-' + ++made + '.json');
  run(tree(files), '--json', json);
  return json;
}
const CALLER = skill('gameui', 'In-game frames are checked on captured screens.');

test('with --base, a copy the change adds is new and fails the run, while the pair it found in place does not', () => {
  const base = baseOf({ 'ui-ux/SKILL.md': OWNER, 'gameui/SKILL.md': CALLER });
  const added = run(tree({ 'ui-ux/SKILL.md': OWNER, 'gameui/SKILL.md': CALLER, 'film-motion/SKILL.md': skill('film-motion', RULE) }), '--base', base);
  assert.equal(added.status, 1, added.stdout + added.stderr);
  assert.match(added.stdout, /1 pairs at 0\.2, 1 new against /);
  const kept = baseOf({ 'ui-ux/SKILL.md': OWNER, 'gameui/SKILL.md': skill('gameui', RULE) });
  const same = run(tree({ 'ui-ux/SKILL.md': OWNER, 'gameui/SKILL.md': skill('gameui', RULE) }), '--base', kept);
  assert.equal(same.status, 0, same.stdout + same.stderr);
  assert.match(same.stdout, /1 pairs at 0\.2, 0 new against /);
  // Editing a line that already sits in a pair, and leaving the copy, makes the pair the change's own.
  const edited = run(tree({ 'ui-ux/SKILL.md': OWNER, 'gameui/SKILL.md': skill('gameui', REWORDED) }), '--base', kept);
  assert.equal(edited.status, 1, edited.stdout + edited.stderr);
  assert.match(edited.stdout, /1 pairs at 0\.2, 1 new against /);
});

test('with --base, a known pair whose line moved to another skill stays known, and a second copy of it is new', () => {
  const base = baseOf({ 'ui-ux/SKILL.md': OWNER, 'gameui/SKILL.md': skill('gameui', RULE) });
  const moved = run(tree({ 'ui-ux/SKILL.md': OWNER, 'gameui/SKILL.md': CALLER, 'film-motion/references/text.md': '# Text\n\n' + RULE + '\n', 'film-motion/SKILL.md': skill('film-motion', 'Films are cut to their length.') }), '--base', base);
  assert.equal(moved.status, 0, moved.stdout + moved.stderr);
  const copied = run(tree({ 'ui-ux/SKILL.md': OWNER, 'gameui/SKILL.md': skill('gameui', RULE), 'film-motion/SKILL.md': skill('film-motion', RULE) }), '--base', base);
  assert.equal(copied.status, 1, copied.stdout + copied.stderr);
  // Three skills holding one line make three pairs, two more than the base held.
  assert.match(copied.stdout, /3 pairs at 0\.2, 2 new against /);
});

test('a base that is missing, not a run\'s --json file or run at another threshold is a usage error', () => {
  const folder = tree({ 'ui-ux/SKILL.md': OWNER });
  const notJson = join(root, 'not-a-run-' + ++made + '.json');
  writeFileSync(notJson, '{"pairs": "none"}');
  assert.equal(run(folder, '--base', join(root, 'no-such-base.json')).status, 2);
  assert.equal(run(folder, '--base', notJson).status, 2);
  assert.equal(run(folder, '--base', baseOf({ 'ui-ux/SKILL.md': OWNER }), '--threshold', '0.5').status, 2);
  assert.equal(run(folder, '--base').status, 2);
});

test('a missing folder, a folder with no skill, or a malformed option is a usage error', () => {
  const folder = tree({ 'ui-ux/SKILL.md': OWNER });
  assert.equal(run().status, 2);
  assert.equal(run(join(root, 'no-such-tree')).status, 2);
  assert.equal(run(tree({ 'notes/readme.md': RULE + '\n' })).status, 2);
  assert.equal(run(folder, '--json').status, 2);
  assert.equal(run(folder, '--threshold', '0').status, 2);
  assert.equal(run(folder, '--threshold', 'high').status, 2);
  assert.equal(run(folder, '--unknown').status, 2);
});


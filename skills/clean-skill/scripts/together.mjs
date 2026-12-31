#!/usr/bin/env node
// Show what a skill has changed with and which skills name each other, so a line of a verdict table that says "these change
// together" cites a count. Two skills changed together when one commit touched files of both; a commit that touched more than
// SWEEP skills is a rename or a reformat of the tree and is left out. A path belongs to the deepest folder in it that carries a
// present skill's name, so a skill keeps its history when it moved between areas. The idea is the coupling analysis of
// code-maat (Adam Tornhill), rebuilt on git log alone because this skill runs with nothing installed.
// The counts say where to look: the skill whose records most others touch leads many lists, and which axis a skill joins
// stays judgment.
// Usage: node together.mjs <skills folder>... [--skill <name>]...
// Output: one line per skill as "<name>: <n> commits, with <other> <count>, ... | names <skills> | named by <skills>".
// Exit codes: 0 printed; 2 a usage error, a folder outside git or without a skill, or a name no folder holds.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, realpathSync } from 'node:fs';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const USAGE = 'usage: node together.mjs <skills folder>... [--skill <name>]...';
// Read on daedal-games on 2026-12-31: commits over eight skills were renames and format passes, and those under it one change.
export const SWEEP = 8;
const SHOWN = 6;

// The folder of every skill under root; a skill's own subfolders hold no skill.
export function skillFolders(root) {
  if (existsSync(join(root, 'SKILL.md'))) return [root];
  return readdirSync(root, { withFileTypes: true }).filter((entry) => entry.isDirectory() && entry.name !== 'node_modules' && !entry.name.startsWith('.'))
    .flatMap((entry) => skillFolders(join(root, entry.name)));
}

function markdownText(folder) {
  return readdirSync(folder, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile() && entry.name.endsWith('.md'))
    .map((entry) => readFileSync(join(entry.parentPath, entry.name), 'utf8')).join('\n');
}

// The skills each commit under root touched, sweeps left out.
function commits(root, names) {
  const log = execFileSync('git', ['-C', root, 'log', '--relative', '--no-renames', '--format=%x00', '--name-only', '--', '.'], { encoding: 'utf8', maxBuffer: 1 << 29, stdio: ['ignore', 'pipe', 'pipe'] });
  const owner = (path) => path.split('/').slice(0, -1).findLast((part) => names.has(part));
  return log.split('\0').map((block) => new Set(block.split('\n').filter(Boolean).map(owner).filter(Boolean)))
    .filter((touched) => touched.size && touched.size <= SWEEP);
}

export function together(roots) {
  const skills = new Map();
  for (const root of roots) for (const folder of skillFolders(root)) skills.set(basename(folder), { root, text: markdownText(folder), count: 0, with: new Map(), names: [], namedBy: [] });
  for (const root of roots) {
    const names = new Set([...skills].filter(([, skill]) => skill.root === root).map(([name]) => name));
    for (const touched of commits(root, names)) for (const name of touched) {
      const skill = skills.get(name);
      skill.count += 1;
      for (const other of touched) if (other !== name) skill.with.set(other, (skill.with.get(other) ?? 0) + 1);
    }
  }
  for (const [name, skill] of skills) for (const [other, target] of skills) {
    if (other === name || !new RegExp('[:/$`]' + other + '(?![\\w-])').test(skill.text)) continue;
    skill.names.push(other);
    target.namedBy.push(name);
  }
  return skills;
}

export function main(argv) {
  let options;
  try { options = parseArgs({ args: argv, allowPositionals: true, options: { skill: { type: 'string', multiple: true } } }); } catch (error) { console.error(error.message + '\n' + USAGE); return 2; }
  const roots = options.positionals;
  const missing = roots.find((root) => !existsSync(root));
  if (!roots.length || missing) { console.error(missing ? 'together: no such folder: ' + missing : USAGE); return 2; }
  let skills;
  try { skills = together(roots); } catch (error) { console.error('together: git log failed: ' + (error.stderr || error.message)); return 2; }
  const wanted = options.values.skill ?? [...skills.keys()].sort();
  const unknown = wanted.find((name) => !skills.has(name));
  if (!skills.size || unknown) { console.error(unknown ? 'together: no skill named ' + unknown : 'together: no SKILL.md under ' + roots.join(', ')); return 2; }
  for (const name of wanted) {
    const skill = skills.get(name);
    const near = [...skill.with].sort((a, b) => b[1] - a[1]).slice(0, SHOWN).map(([other, count]) => other + ' ' + count).join(', ');
    console.log(name + ': ' + skill.count + ' commits, with ' + (near || 'none') + ' | names ' + (skill.names.join(', ') || 'none') + ' | named by ' + (skill.namedBy.join(', ') || 'none'));
  }
  return 0;
}

// Both sides are real paths, since an installed skill is a link to its source folder and argv keeps the link path.
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) process.exitCode = main(process.argv.slice(2));

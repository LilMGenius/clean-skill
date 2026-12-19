#!/usr/bin/env node
// Check the axis skills under a skills folder by what their files decide. An axis is a skill whose SKILL.md routes by a table
// with a Module column whose rows link to two or more files under its references/. Each axis's router stays under 10,000 bytes.
// With --retired, no module of an axis (a name in the Module column, a file or folder directly under its references/ or
// scripts/) carries a name from a JSON list supplied by its owner. No other skill reaches an axis's
// script by a path that skips the axis's own link, skills/<axis>/scripts/ under a host's skills folder: neither through the
// folders a repository files the axis under or a relative path out of the caller, nor through a link named for one of the
// axis's modules. A test (*.test.*, or a file under test/, tests/ or fixtures/) runs in its own checkout and is not read for calls.
// Which modules an axis needs and what they are called stays judgment; this reads tables, sizes, names and written paths only.
// Usage: node axes.mjs <skills folder> [--retired <names.json>]
// Output: one line per finding as path:line: message, then "axes: <n> axes, <k> red".
// Exit codes: 0 no finding; 1 a finding; 2 a usage error, no such folder, or an invalid name list.
import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const USAGE = 'usage: node axes.mjs <skills folder> [--retired <names.json>]';
export const ROUTER_CAP = 10000;
const TEST = /(?:^|\/)(?:tests?|fixtures)\/|\.(?:test|spec)\.[cm]?[jt]sx?$/;
const LINK = /\[([^\]]*)\]\(\s*<?(references\/[^)\s>#]+)/g;
const escape = (s) => s.replace(/[.*+?^$\{\}()|[\]\\]/g, '\\$&');
const SEP = '[/\\\\]';

// The skill folders under root, each as its path from root with forward slashes; a skill's own subfolders hold no skill.
function skillFolders(root, below = '') {
  const here = join(root, below);
  if (below && existsSync(join(here, 'SKILL.md'))) return [below];
  return readdirSync(here, { withFileTypes: true }).filter((e) => e.isDirectory() && !e.name.startsWith('.') && e.name !== 'node_modules')
    .flatMap((e) => skillFolders(root, below ? below + '/' + e.name : e.name));
}

// Every file under a skill folder, as its path from root.
function filesOf(root, below) {
  return readdirSync(join(root, below), { withFileTypes: true }).flatMap((e) => {
    const path = below + '/' + e.name;
    if (e.isDirectory()) return e.name === 'node_modules' || e.name.startsWith('.') ? [] : filesOf(root, path);
    return [path];
  });
}

// The text of a file, or null for a binary (a NUL in its first 8000 bytes).
function textOf(file) {
  const bytes = readFileSync(file);
  return bytes.subarray(0, 8000).includes(0) ? null : bytes.toString('utf8');
}

const cells = (line) => line.trim().replace(/^\|/, '').replace(/(?<!\\)\|$/, '').split(/(?<!\\)\|/).map((c) => c.trim());

// The router's module table: the first table whose header holds a Module cell, as [{ name, line }] for each module it names
// (the link text of each references/ link in the Module cell, or the cell's words), with the files its rows link counted.
export function moduleTable(text) {
  const lines = text.split(/\r?\n/);
  for (let i = 0; i + 1 < lines.length; i += 1) {
    if (!lines[i].trim().startsWith('|') || !/^\|?\s*:?-{3,}/.test(lines[i + 1].trim())) continue;
    const column = cells(lines[i]).findIndex((c) => c.toLowerCase() === 'module');
    if (column < 0) continue;
    const modules = [];
    const linked = new Set();
    for (let j = i + 2; j < lines.length && lines[j].trim().startsWith('|'); j += 1) {
      for (const m of lines[j].matchAll(LINK)) linked.add(m[2]);
      const cell = cells(lines[j])[column] ?? '';
      const named = [...cell.matchAll(LINK)].map((m) => m[1]);
      for (const name of named.length ? named : [cell.replace(/\x60/g, '')]) if (name.trim()) modules.push({ name: name.trim().replace(/\s+/g, '-'), line: j + 1 });
    }
    return { modules, linked: linked.size };
  }
  return null;
}

// Findings carry a path relative to root and a line when there is one.
export function check(root, retired = null) {
  const skills = skillFolders(root).sort();
  const findings = [];
  const axes = [];
  for (const skill of skills) {
    const text = readFileSync(join(root, skill, 'SKILL.md'), 'utf8');
    const table = moduleTable(text);
    if (!table || table.linked < 2) continue;
    const name = skill.split('/').at(-1);
    axes.push({ skill, name, modules: table.modules });
    const bytes = statSync(join(root, skill, 'SKILL.md')).size;
    if (bytes >= ROUTER_CAP) findings.push({ file: skill + '/SKILL.md', line: 1, message: 'the router of axis ' + name + ' is ' + bytes.toLocaleString('en-US') + " bytes; an axis's router stays under 10,000, its detail in the module that owns it" });
    if (!retired) continue;
    const carries = (module, at) => {
      const stem = module.split('.')[0];
      const old = retired.has(module) ? module : retired.has(stem) ? stem : null;
      if (old) findings.push({ ...at, message: 'module ' + module.replace(/\..*$/, '') + ' of axis ' + name + ' carries the retired name ' + old + '; name the module by its role word' });
    };
    for (const m of table.modules) carries(m.name, { file: skill + '/SKILL.md', line: m.line });
    for (const dir of ['references', 'scripts']) {
      if (!existsSync(join(root, skill, dir))) continue;
      for (const entry of readdirSync(join(root, skill, dir)).sort()) carries(entry, { file: skill + '/' + dir + '/' + entry, line: null });
    }
  }
  const skillNames = new Set(skills.map((s) => s.split('/').at(-1)));
  for (const caller of skills) {
    const others = axes.filter((a) => a.skill !== caller);
    if (!others.length) continue;
    const patterns = others.map((a) => ({
      axis: a,
      // The path segment before <axis>/scripts/: the host's skills folder when the call goes through the axis's link.
      folder: new RegExp('([^\\s"\'\x60(<>/\\\\]+)' + SEP + escape(a.name) + SEP + 'scripts' + SEP, 'g'),
      modules: [...new Set(a.modules.map((m) => m.name))].filter((m) => !skillNames.has(m)).map((m) => ({ m, re: new RegExp(SEP + 'skills' + SEP + escape(m) + SEP + 'scripts' + SEP) })),
    }));
    for (const file of filesOf(root, caller).filter((f) => !TEST.test(f.slice(caller.length)))) {
      const text = textOf(join(root, file));
      if (text === null) continue;
      text.split(/\r?\n/).forEach((line, index) => {
        for (const { axis, folder, modules } of patterns) {
          for (const hit of line.matchAll(folder)) {
            if (hit[1] === 'skills') continue;
            const through = hit[1] + '/' + axis.name + '/scripts/';
            findings.push({ file, line: index + 1, message: 'reaches ' + axis.name + "'s script through " + through + ", a path into the axis's folder; call it through the axis's link, skills/" + axis.name + '/scripts/ under the host skills folder, found at run time' });
          }
          for (const { m, re } of modules) if (re.test(line)) findings.push({ file, line: index + 1, message: 'reaches module ' + m + ' of axis ' + axis.name + ' through a link named for the module; call it through skills/' + axis.name + '/scripts/' });
        }
      });
    }
  }
  return { axes: axes.length, findings };
}

export function main(argv) {
  const at = argv.indexOf('--retired');
  const namesFile = at < 0 ? null : argv[at + 1];
  const rest = at < 0 ? argv : argv.filter((_, i) => i !== at && i !== at + 1);
  if (rest.length !== 1 || rest[0].startsWith('-') || (at >= 0 && (!namesFile || namesFile.startsWith('-')))) {
    console.error(USAGE);
    return 2;
  }
  const root = rest[0];
  if (!existsSync(root) || !statSync(root).isDirectory()) {
    console.error('axes: no such folder: ' + root + '\n' + USAGE);
    return 2;
  }
  let retired = null;
  if (namesFile) {
    try {
      const names = JSON.parse(readFileSync(namesFile, 'utf8'));
      if (!Array.isArray(names) || !names.every(name => typeof name === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name))) {
        throw new Error('expected a JSON array of lowercase skill names');
      }
      retired = new Set(names);
    } catch (error) {
      console.error('axes: ' + namesFile + ': ' + error.message);
      return 2;
    }
  }
  const { axes, findings } = check(root, retired);
  const shown = (file) => (root.replace(/[\\/]+$/, '') + '/' + file).split('\\').join('/');
  for (const f of findings) console.log(shown(f.file) + (f.line ? ':' + f.line : '') + ': ' + f.message);
  if (!retired) console.log('axes: retired names not read: no --retired list');
  console.log('axes: ' + axes + ' axes, ' + findings.length + ' red');
  return findings.length ? 1 : 0;
}

// An installed skill is a link to its source folder; Node resolves import.meta.url through the link while argv keeps the
// link path, so both are compared as real paths, or a call through the link would exit 0 having checked nothing.
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) process.exitCode = main(process.argv.slice(2));

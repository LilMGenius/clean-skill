#!/usr/bin/env node
// Check how the Markdown files of each skill are named: a module starts lowercase (layout.md, fetch.md) and every other file
// under references/ is uppercase (PRODUCTS.md). A module is a file beside SKILL.md, or one under references/ that SKILL.md or
// another module links, by its own path or by the folder that holds it; --flat is for a repository that keeps its modules beside
// SKILL.md, where no file under references/ is one. The case file keeps the one name cases.mjs reads. Whether a file should be
// routed to is judgment; this reads names and links only.
// Usage: node names.mjs <skills folder> [--flat]
// Output: one line per finding as file: message, then "names: <n> skills, <m> files, <k> red".
// Exit codes: 0 no finding; 1 a finding; 2 a usage error or a folder that holds no skill.
import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CASES, markdownFiles, proseLines, targets } from './cases.mjs';

const USAGE = 'usage: node names.mjs <skills folder> [--flat]';
const stem = (file) => posix.basename(file, '.md');
const isUppercase = (file) => !/\p{Ll}/u.test(stem(file));
const startsLowercase = (file) => /^[\p{Ll}\p{N}]/u.test(stem(file));

// Every folder under the given one that holds a SKILL.md, as a path relative to it with forward slashes.
function skillFolders(folder, below = '') {
  const entries = readdirSync(join(folder, below), { withFileTypes: true });
  if (entries.some((entry) => entry.isFile() && entry.name === 'SKILL.md')) return [below];
  return entries.filter((entry) => entry.isDirectory() && entry.name !== 'node_modules').flatMap((entry) => skillFolders(folder, below ? below + '/' + entry.name : entry.name));
}

// The Markdown files of one skill that a file of it links. A link to a folder reaches the files directly in it.
function linkedFiles(folder, file, files) {
  return proseLines(readFileSync(join(folder, file), 'utf8')).flatMap(targets)
    .filter((target) => !/^[a-z][a-z\d+.-]*:|^\/\//i.test(target))
    .map((target) => posix.join(posix.dirname(file), decodeURIComponent(target.split('#')[0])).replace(/\/$/, ''))
    .flatMap((path) => (files.has(path) ? [path] : [...files].filter((other) => posix.dirname(other) === path)));
}

// The files SKILL.md reaches through modules alone: an uppercase file is a reference, and what it links gains no module by it.
function routedModules(folder, files) {
  const routed = new Set(['SKILL.md']);
  for (const file of routed) for (const linked of linkedFiles(folder, file, files)) if (!isUppercase(linked)) routed.add(linked);
  return routed;
}

export function check(folder, { flat = false } = {}) {
  const skills = skillFolders(folder).sort();
  const findings = [];
  let count = 0;
  for (const skill of skills) {
    const files = new Set(markdownFiles(join(folder, skill)).sort());
    const routed = flat ? new Set() : routedModules(join(folder, skill), files);
    for (const file of files) {
      const at = (skill ? skill + '/' : '') + file + ': ';
      const isModule = !file.includes('/') && file !== 'SKILL.md';
      if (file === CASES || !isModule && !file.startsWith('references/')) continue;
      count += 1;
      if (isModule && !startsLowercase(file)) findings.push(at + 'a module beside SKILL.md starts lowercase');
      else if (!isModule && !isUppercase(file) && !(routed.has(file) && startsLowercase(file))) findings.push(at + 'a reference takes an uppercase name, such as ' + stem(file).toUpperCase() + '.md' + (flat ? '' : ', unless SKILL.md or a module links it as a module'));
    }
  }
  return { skills: skills.length, count, findings };
}

export function main(argv) {
  const flat = argv.includes('--flat');
  const folders = argv.filter((arg) => arg !== '--flat');
  if (folders.length !== 1 || folders[0].startsWith('-')) {
    console.error(USAGE);
    return 2;
  }
  const folder = folders[0];
  if (!existsSync(folder) || !statSync(folder).isDirectory()) {
    console.error('names: no such folder: ' + folder + '\n' + USAGE);
    return 2;
  }
  const { skills, count, findings } = check(folder, { flat });
  if (!skills) {
    console.error('names: no SKILL.md under ' + folder + '\n' + USAGE);
    return 2;
  }
  for (const finding of findings) console.log(finding);
  console.log('names: ' + skills + ' skills, ' + count + ' files, ' + findings.length + ' red');
  return findings.length ? 1 : 0;
}

// Both sides are real paths, since an installed skill is a link to its source folder and argv keeps the link path.
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) process.exitCode = main(process.argv.slice(2));

#!/usr/bin/env node
// Check that a philosophy skill keeps its cases apart from its rules: no Markdown file of the skill but references/cases.md
// holds a dated case or a capture id, every case in references/cases.md is linked from a rule, and every link into
// cases.md lands on a case. Which sentence is a rule and which words name a person stays judgment; this reads dates, ids
// and links only.
// Usage: node cases.mjs <skill folder>
// Output: one line per finding as file:line: message, then "cases: <n> red".
// Exit codes: 0 no finding; 1 a finding; 2 a usage error or no such folder.
import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { dirname, join, posix, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const CASES = 'references/cases.md';
const USAGE = 'usage: node cases.mjs <skill folder>';
// A calendar date, or a capture id such as PROMPT-20261211-072126: the marks a measured case leaves in a sentence.
const DATED = /\b(?:19|20)\d\d-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])\b|\b[A-Z][A-Z-]*-\d{8}-\d{6}\b/;
const LINK = /\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g;
const DEFINITION = /^\s{0,3}\[[^\]]+\]:\s*<?(\S+?)>?(?:\s|$)/;

// Every Markdown file under the skill folder, as a path relative to it with forward slashes.
export function markdownFiles(folder, below = '') {
  return readdirSync(join(folder, below), { withFileTypes: true }).flatMap((entry) => {
    const path = below ? below + '/' + entry.name : entry.name;
    if (entry.isDirectory()) return entry.name === 'node_modules' ? [] : markdownFiles(folder, path);
    return entry.name.endsWith('.md') ? [path] : [];
  });
}

// The file's lines with fenced code emptied and inline code blanked, so a date inside code is never read as a case.
export function proseLines(text) {
  let fence = null;
  return text.split(/\r?\n/).map((line) => {
    const marker = line.match(/^\s{0,3}(\x60{3,}|~{3,})/)?.[1];
    if (fence) {
      if (marker && marker[0] === fence[0] && marker.length >= fence.length) fence = null;
      return '';
    }
    if (marker) {
      fence = marker;
      return '';
    }
    return line.replace(/(\x60+)[^\x60]*?\1/g, ' ');
  });
}

// GitHub's heading anchor: lower case, punctuation dropped, spaces as hyphens, a repeat numbered from 1.
function anchors(lines) {
  const seen = new Map();
  const found = [];
  lines.forEach((line, index) => {
    const heading = line.match(/^##\s+(.+?)\s*#*\s*$/);
    if (!heading) return;
    const text = heading[1].replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[*\x60]/g, '');
    const base = text.toLowerCase().replace(/[^\p{L}\p{M}\p{N}\p{Pc} -]/gu, '').replace(/ /g, '-');
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    found.push({ anchor: count ? base + '-' + count : base, heading: text, line: index + 1 });
  });
  return found;
}

// Each link target a line holds, inline or as a reference definition.
export function targets(line) {
  const found = [...line.matchAll(LINK)].map((match) => match[1]);
  const definition = line.match(DEFINITION)?.[1];
  return definition ? [...found, definition] : found;
}

export function check(folder) {
  const files = markdownFiles(folder).sort();
  const findings = [];
  const caseText = files.includes(CASES) ? readFileSync(join(folder, CASES), 'utf8') : null;
  const cases = caseText === null ? [] : anchors(caseText.split(/\r?\n/));
  const linked = new Set();
  for (const file of files) {
    if (file === CASES) continue;
    proseLines(readFileSync(join(folder, file), 'utf8')).forEach((line, index) => {
      const at = file + ':' + (index + 1) + ': ';
      if (DATED.test(line.replace(LINK, '](link)'))) findings.push(at + 'a dated case or capture id sits outside ' + CASES + '; move the case there and link it from the rule it set');
      for (const target of targets(line)) {
        if (/^[a-z][a-z\d+.-]*:|^\/\//i.test(target)) continue;
        const [path, fragment] = target.split('#');
        if (posix.normalize(posix.join(posix.dirname(file), decodeURIComponent(path))) !== CASES) continue;
        if (caseText === null) findings.push(at + 'links to ' + CASES + ', which does not exist');
        else if (!fragment) continue;
        else if (cases.some((c) => c.anchor === decodeURIComponent(fragment))) linked.add(decodeURIComponent(fragment));
        else findings.push(at + 'links to cases.md#' + fragment + ', which names no case');
      }
    });
  }
  for (const c of cases) if (!linked.has(c.anchor)) findings.push(CASES + ':' + c.line + ': case "' + c.heading + '" is linked from no rule; link it from the rule it set, or remove it with that rule');
  return findings;
}

export function main(argv) {
  if (argv.length !== 1 || argv[0].startsWith('-')) {
    console.error(USAGE);
    return 2;
  }
  const folder = argv[0];
  if (!existsSync(folder) || !statSync(folder).isDirectory()) {
    console.error('cases: no such folder: ' + folder + '\n' + USAGE);
    return 2;
  }
  const findings = check(folder);
  for (const finding of findings) console.log(finding);
  console.log('cases: ' + findings.length + ' red');
  return findings.length ? 1 : 0;
}

// An installed skill is a link to its source folder; Node resolves import.meta.url through the link while argv keeps the
// link path, so both are compared as real paths, or a call through the link would exit 0 having checked nothing.
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) process.exitCode = main(process.argv.slice(2));

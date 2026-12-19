#!/usr/bin/env node
// Find a rule two skills both state. Each folder named holds skills: a folder with a SKILL.md is one skill, and every .md
// under it is that skill's text. A line is the unit compared, since these repositories write each paragraph and list item on
// one line. Frontmatter, fenced code, headings, reference definitions and a table's head and separator rows are left out;
// a link keeps its text, while inline code, HTML, URLs, paths and decoration are dropped. Each line left is normalized (NFKC,
// lower case, Unicode words) into its set of word 3-grams. Two lines of two different skills are a pair when they share at
// least MIN_SHARED 3-grams (a passage of about a dozen words) and those cover at least the threshold of the shorter line's
// 3-grams; a line of fewer than MIN_WORDS words cannot hold such a passage and is left out. An inverted index of the 3-grams
// two or more skills hold finds the lines that share any, so only those are counted. Which of the two owns the rule, and
// whether a pair is one rule or a family's shared frame, stays judgment; this reads words only.
// --base names the --json file of a run over the same folders before a change, so a change is judged by the pairs it adds
// while the pairs it found in place stay in the --json file for their own fold: as many pairs of two given lines' texts as
// the base run held are known, wherever either line now sits, and only the rest (a third copy of a line already in two
// skills among them) are printed and counted as new. A pair whose line the change edited is new too, so the change that
// touches a copy owns its fold.
// Usage: node overlap.mjs [<name>=]<skills folder>... [--json <file>] [--threshold <score>] [--base <json>]
// Output: one line per pair as "<score>  <place>  <place>  | <shared words>", a place written <name>:<file>:<line> for a
// folder passed with a name and <folder>/<file>:<line> otherwise, then "overlap: <s> skills, <l> lines, <p> pairs at <t>";
// with --base only the new pairs are printed, and the last line ends ", <n> new against <base>".
// --json writes every pair with both lines' text, its score and its shared 3-gram count, and with --base whether it is new.
// Exit codes: 0 no pair, or with --base no new pair; 1 a pair, or with --base a new pair; 2 a usage error, a folder that is
// missing or holds no skill, or a base that is not the --json file of a run at the same threshold.
import { existsSync, readdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const USAGE = 'usage: node overlap.mjs [<name>=]<skills folder>... [--json <file>] [--threshold <score>] [--base <json>]';
const N = 3;
// Measured on the daedal-games and gfxgen skills (the unit's PAIRS.md): pairs sharing fewer 3-grams were common phrases
// ("rows run in the order") far more often than one rule, and below a score of 0.2 a pair was as often not one rule as one.
export const MIN_SHARED = 10;
export const MIN_WORDS = MIN_SHARED + N - 1;
export const THRESHOLD = 0.2;

// The skill folders under root, each as its path from root with forward slashes; a skill's own subfolders hold no skill.
function skillFolders(root, below = '') {
  const here = join(root, below);
  if (existsSync(join(here, 'SKILL.md'))) return [below];
  return readdirSync(here, { withFileTypes: true }).filter((e) => e.isDirectory() && !e.name.startsWith('.') && e.name !== 'node_modules')
    .flatMap((e) => skillFolders(root, below ? below + '/' + e.name : e.name));
}

// Every Markdown file under a skill folder, as its path from root.
function markdownFiles(root, below) {
  return readdirSync(join(root, below), { withFileTypes: true }).flatMap((e) => {
    const path = below ? below + '/' + e.name : e.name;
    if (e.isDirectory()) return e.name === 'node_modules' || e.name.startsWith('.') ? [] : markdownFiles(root, path);
    return e.name.endsWith('.md') ? [path] : [];
  });
}

const SEPARATOR = /^\s*\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)*\|?\s*$/;

// The lines of a Markdown text that can state a rule, as [{ line, text }].
function proseLines(text) {
  const lines = text.split(/\r?\n/);
  let start = 0;
  if (lines[0]?.trim() === '---') {
    const end = lines.findIndex((l, i) => i > 0 && /^(?:---|\.\.\.)\s*$/.test(l));
    if (end > 0) start = end + 1;
  }
  const kept = [];
  let fence = null;
  for (let i = start; i < lines.length; i += 1) {
    const line = lines[i];
    const marker = line.match(/^\s{0,3}(\x60{3,}|~{3,})/)?.[1];
    if (fence) {
      if (marker && marker[0] === fence[0] && marker.length >= fence.length && !line.trim().slice(marker.length).trim()) fence = null;
      continue;
    }
    if (marker) {
      fence = marker;
      continue;
    }
    if (/^\s{0,3}#{1,6}(?:\s|$)/.test(line) || /^\s{0,3}\[[^\]]+\]:\s*\S/.test(line) || SEPARATOR.test(line)) continue;
    if (line.includes('|') && SEPARATOR.test(lines[i + 1] ?? '')) {
      i += 1;
      continue;
    }
    kept.push({ line: i + 1, text: line });
  }
  return kept;
}

// A line's words once links keep only their text and inline code, HTML, URLs, paths, decoration and the dates, times and
// capture ids a measured case leaves are gone, since two rulings of one day share those marks and no rule.
function words(line) {
  const stripped = line
    .replace(/(\x60+)[\s\S]*?\1/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]*)\]\((?:[^()]|\([^)]*\))*\)/g, '$1')
    .replace(/\[([^\]]+)\]\[[^\]]*\]/g, '$1')
    .replace(/<!--[\s\S]*?-->|<[^>\s][^>]*>/g, ' ')
    .replace(/\S*\/\S*/g, ' ')
    .replace(/\b[A-Z][A-Z-]*-\d{8}-\d{6}\b|\b(?:19|20)\d\d-\d\d(?:-\d\d)?\b|\b\d{1,2}:\d\d\b/g, ' ');
  return stripped.normalize('NFKC').toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
}

function grams(list) {
  const set = new Set();
  for (let i = 0; i + N <= list.length; i += 1) set.add(list.slice(i, i + N).join(' '));
  return [...set];
}

// The longest run of words two lines share, shown as the pair's excerpt.
function sharedRun(a, b) {
  let best = 0;
  let end = 0;
  let previous = new Array(b.length + 1).fill(0);
  for (let i = 1; i <= a.length; i += 1) {
    const current = new Array(b.length + 1).fill(0);
    for (let j = 1; j <= b.length; j += 1) {
      if (a[i - 1] !== b[j - 1]) continue;
      current[j] = previous[j - 1] + 1;
      if (current[j] > best) [best, end] = [current[j], i];
    }
    previous = current;
  }
  return a.slice(end - best, end).join(' ');
}

// Every comparable line of every skill under the roots.
function readLines(roots) {
  const lines = [];
  let skills = 0;
  for (const { name, folder } of roots) {
    const prefix = name === null ? folder.replace(/[\\/]+$/, '').split('\\').join('/') + '/' : name + ':';
    for (const skill of skillFolders(folder).sort()) {
      skills += 1;
      for (const file of markdownFiles(folder, skill).sort()) {
        for (const { line, text } of proseLines(readFileSync(join(folder, file), 'utf8'))) {
          const list = words(text);
          if (list.length < MIN_WORDS) continue;
          lines.push({ repo: name ?? folder, skill, owner: prefix + skill, file, line, place: prefix + file + ':' + line, text: text.trim(), words: list, grams: grams(list) });
        }
      }
    }
  }
  return { skills, lines };
}

// The pairs, highest score first: two lines of two different skills that share at least MIN_SHARED 3-grams covering at
// least threshold of the shorter line's 3-grams.
export function check(roots, threshold = THRESHOLD) {
  const { skills, lines } = readLines(roots);
  // A 3-gram only one skill holds can make no pair, so only 3-grams two or more skills hold are indexed.
  const holders = new Map();
  lines.forEach((l, id) => {
    for (const g of l.grams) {
      const seen = holders.get(g);
      if (!seen) holders.set(g, { owner: l.owner, ids: [id], shared: false });
      else {
        if (seen.owner !== l.owner) seen.shared = true;
        seen.ids.push(id);
      }
    }
  });
  const index = new Map();
  for (const [g, h] of holders) if (h.shared) index.set(g, h.ids);
  const count = new Uint32Array(lines.length);
  const pairs = [];
  lines.forEach((a, id) => {
    const touched = [];
    for (const g of a.grams) {
      for (const other of index.get(g) ?? []) {
        if (other <= id || lines[other].owner === a.owner) continue;
        if (count[other] === 0) touched.push(other);
        count[other] += 1;
      }
    }
    for (const other of touched) {
      const shared = count[other];
      count[other] = 0;
      const b = lines[other];
      const score = shared / Math.min(a.grams.length, b.grams.length);
      if (shared < MIN_SHARED || score < threshold) continue;
      const side = (l) => ({ repo: l.repo, skill: l.skill, file: l.file, line: l.line, place: l.place, text: l.text });
      pairs.push({ score: Math.round(score * 1000) / 1000, shared, excerpt: sharedRun(a.words, b.words), a: side(a), b: side(b) });
    }
  });
  pairs.sort((x, y) => y.score - x.score || x.a.place.localeCompare(y.a.place) || x.b.place.localeCompare(y.b.place));
  return { skills, lines: lines.length, pairs };
}

// A pair's identity across two runs: its two lines' texts, unordered, since a change moves lines between files and skills.
const pairKey = (p) => [p.a.text, p.b.text].sort().join('\u0000');

// How many pairs of each key an earlier --json run held, or null when the file is not one at this threshold.
function readBase(file, threshold) {
  let base;
  try {
    base = JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
  if (!Array.isArray(base?.pairs) || base.threshold !== threshold || !base.pairs.every((p) => typeof p?.a?.text === 'string' && typeof p?.b?.text === 'string')) return null;
  const counts = new Map();
  for (const p of base.pairs) counts.set(pairKey(p), (counts.get(pairKey(p)) ?? 0) + 1);
  return counts;
}

function usage(reason) {
  console.error((reason ? 'overlap: ' + reason + '\n' : '') + USAGE);
  return 2;
}

export function main(argv) {
  const roots = [];
  let json = null;
  let base = null;
  let threshold = THRESHOLD;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--json' || arg === '--threshold' || arg === '--base') {
      const value = argv[i + 1];
      if (!value || value.startsWith('--')) return usage();
      i += 1;
      if (arg === '--json') json = value;
      else if (arg === '--base') base = value;
      else threshold = Number(value);
      continue;
    }
    if (arg.startsWith('-')) return usage();
    const named = arg.match(/^([\w.-]+)=(.+)$/);
    roots.push(named ? { name: named[1], folder: named[2] } : { name: null, folder: arg });
  }
  if (!roots.length) return usage();
  if (!(threshold > 0 && threshold <= 1)) return usage('the threshold is a number above 0 and at most 1');
  for (const { folder } of roots) {
    if (!existsSync(folder) || !statSync(folder).isDirectory()) return usage('no such folder: ' + folder);
    if (!skillFolders(folder).length) return usage('no folder under ' + folder + ' holds a SKILL.md');
  }
  const known = base === null ? null : readBase(base, threshold);
  if (base !== null && known === null) return usage('the base is not the --json file of a run at threshold ' + threshold + ': ' + base);
  const result = check(roots, threshold);
  if (known) {
    for (const p of result.pairs) {
      const left = known.get(pairKey(p)) ?? 0;
      p.new = left === 0;
      if (left) known.set(pairKey(p), left - 1);
    }
  }
  const shown = known ? result.pairs.filter((p) => p.new) : result.pairs;
  for (const p of shown) {
    const excerpt = p.excerpt.length > 90 ? p.excerpt.slice(0, 89) + '…' : p.excerpt;
    console.log(p.score.toFixed(2) + '  ' + p.a.place + '  ' + p.b.place + '  | ' + excerpt);
  }
  console.log('overlap: ' + result.skills + ' skills, ' + result.lines + ' lines, ' + result.pairs.length + ' pairs at ' + threshold + (known ? ', ' + shown.length + ' new against ' + base : ''));
  if (json) writeFileSync(json, JSON.stringify({ threshold, minShared: MIN_SHARED, minWords: MIN_WORDS, roots, ...(known ? { base } : {}), ...result }, null, 1) + '\n');
  return shown.length ? 1 : 0;
}

// An installed skill is a link to its source folder; Node resolves import.meta.url through the link while argv keeps the
// link path, so both are compared as real paths, or a call through the link would exit 0 having checked nothing.
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) process.exitCode = main(process.argv.slice(2));


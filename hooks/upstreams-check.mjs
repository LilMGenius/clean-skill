#!/usr/bin/env node
// Outside sources: every file a commit range adds or changes that came from outside this repository is listed in the
// repository's own ledger, upstreams.json at its root, so each upstream can be followed to its next release from one list
// (founder ruling 2026-12-04, after a scan found 898 outside sources across nine repositories, 496 with no licence written).
// Adapted from the company's central upstream ledger check, keeping its source markers; this copy reads only its own
// repository, so a repository that may open calls nothing outside itself. repokit installs it beside commit-range.mjs, which
// runs it over a range given by hand, and commits.yml runs it over every push and pull request.
//
// A file is an outside source when it sits in a vendor or third_party folder, when it is a licence file (LICENSE, LICENCE,
// COPYING or NOTICE with any suffix but a code or stylesheet extension) anywhere below the repository root, or when one of its first 20
// lines opens, after any comment mark, with a licence header: an SPDX identifier line, a copyright line, the words of a
// licence grant or an @license tag. A file names its source with a marker: "@upstream <id>", or one of Upstream:,
// Adapted from, Copied from, Derived from, Distilled from, Inspired by, Ported from and Vendored from followed by a GitHub
// repository URL. Every marker in a file the range adds or changes names a ledger row, by its id or by the GitHub owner/name
// of its url, and every outside-source file sits under a row's where or carries a marker that names a row. A range that
// changes the ledger also reads the files under the where of each row it changed, so dropping a row fails for what it held.
//
// upstreams.json is {"sources": [row, ...]}, one row per upstream, holding what vendor-pick records for it:
//   id        the lowercase name a marker cites, unique in the ledger
//   url       the upstream's https URL; a GitHub repository URL also lets a marker cite it by owner/name
//   license   the licence of what was taken, as an SPDX identifier where one exists
//   kind      how it was taken: vendor, fork, distill, dependency, query or reference (vendor-pick's ways, with fork and dependency)
//   where     the repository paths that hold it, a folder ending in /; [] when only markers cite it
//   version   the version, commit or read date taken
//   follow    how a new release or source change is checked before it is taken
//   decision  where the decision that took it is recorded
// A repository with no upstreams.json has a ledger with no rows.
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { alreadyOnOrigin, pushRange } from './commit-range.mjs';

const LEDGER = 'upstreams.json';
const KINDS = ['vendor', 'fork', 'distill', 'dependency', 'query', 'reference'];
const TEXT_FIELDS = ['url', 'license', 'kind', 'version', 'follow', 'decision'];
const VENDOR_FOLDER = /(?:^|\/)(?:vendor|third[_-]party)\//i;
const LICENSE_NAME = /^(?:licen[cs]e|copying|notice)(?:[.-][^/]*)?$/i;
// A stylesheet is code too: coggs' own apps/src/ui/notice.css read as a licence file until css joined the list (2026-12-13).
const CODE_FILE = /\.(?:[cm]?js|jsx|tsx?|py|sh|ps1|json|ya?ml|css)$/i;
const HEADER_LINES = 20;
const LICENSE_HEADER = /^[ \t]*(?:\/\/+|#+|\/\*+!?|\*+|<!--|--|;+)?[ \t]*(?:SPDX-License-Identifier:|Copyright[ \t]+(?:\(c\)|©|\d{4})|Licensed under\b|Permission is hereby granted|@license\b)/im;
const MARKER = /@upstream[ \t]+([a-z0-9][a-z0-9._-]*)|\b(Upstream:|Adapted from|Copied from|Derived from|Distilled from|Inspired by|Ported from|Vendored from)[ \t]+<?https?:\/\/github\.com\/([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+)/gi;

// Output stays bytes, since a blob is cut from the stream by its byte size.
const git = (args, input = '') => spawnSync('git', ['-c', 'core.quotePath=false', ...args], { input: Buffer.from(input), maxBuffer: 1 << 30, windowsHide: true });
function gitText(args) {
  const r = git(args);
  if (r.status !== 0) throw new Error('git ' + args.join(' ') + ' failed: ' + r.stderr.toString().trim());
  return r.stdout.toString('utf8');
}
const nul = (text) => text.split('\0').filter(Boolean);
// owner/name of a GitHub repository URL, lowercased, with a trailing .git or full stop cut.
const repoOf = (slug) => slug.toLowerCase().replace(/\.git$/, '').replace(/\.+$/, '');

// The blobs of paths at rev, read in one git process; a path rev lacks is left out.
function blobs(rev, paths) {
  const found = new Map();
  if (!paths.length) return found;
  const r = git(['cat-file', '--batch'], paths.map((file) => rev + ':' + file).join('\n') + '\n');
  if (r.status !== 0) throw new Error('git cat-file failed: ' + r.stderr.toString().trim());
  let at = 0;
  for (const file of paths) {
    const end = r.stdout.indexOf(10, at);
    // "<sha> <type> <size>" and the content follow a found object; "<name> missing" stands alone.
    const header = /^[0-9a-f]+ (\S+) (\d+)$/.exec(r.stdout.toString('utf8', at, end));
    at = end + 1;
    if (!header) continue;
    if (header[1] === 'blob') found.set(file, r.stdout.subarray(at, at + Number(header[2])));
    at += Number(header[2]) + 1;
  }
  return found;
}

// The ledger at rev: its rows and what is wrong with it. tracked is the set of paths the tree at rev holds.
export function readLedger(rev, tracked) {
  const bytes = blobs(rev, [LEDGER]).get(LEDGER);
  if (!bytes) return { rows: [], problems: [] };
  let ledger;
  try { ledger = JSON.parse(bytes.toString('utf8')); } catch (error) { return { rows: [], problems: ['is not JSON: ' + error.message] }; }
  if (!Array.isArray(ledger?.sources)) return { rows: [], problems: ['holds no "sources" array'] };
  const problems = [];
  const seen = new Set();
  const rows = [];
  ledger.sources.forEach((row, index) => {
    const name = typeof row?.id === 'string' && row.id ? row.id : 'number ' + (index + 1);
    if (typeof row?.id !== 'string' || !/^[a-z0-9][a-z0-9._-]*$/.test(row.id)) problems.push('row ' + name + ' needs an id of lowercase letters, digits, dots, dashes and underscores');
    else if (seen.has(row.id)) problems.push('the id ' + row.id + ' appears twice');
    else seen.add(row.id);
    const missing = TEXT_FIELDS.filter((field) => typeof row?.[field] !== 'string' || !row[field].trim());
    if (missing.length) problems.push('row ' + name + ' has no ' + missing.join(', ') + ', which vendor-pick records for every upstream');
    if (typeof row?.url === 'string' && row.url && !/^https:\/\/\S+$/.test(row.url)) problems.push('row ' + name + ' has a url that is not an https URL: ' + row.url);
    if (typeof row?.kind === 'string' && row.kind && !KINDS.includes(row.kind)) problems.push('row ' + name + ' has kind ' + row.kind + '; use one of ' + KINDS.join(', '));
    const where = Array.isArray(row?.where) && row.where.every((entry) => typeof entry === 'string' && entry) ? row.where : null;
    if (!where) problems.push('row ' + name + ' needs where, a list of repository paths ([] when only markers cite it)');
    for (const entry of where ?? []) {
      if (!tracked.has(entry) && ![...tracked].some((file) => file.startsWith(folder(entry)))) problems.push('row ' + name + ' lists ' + entry + ' under where, which the tree at ' + rev + ' does not hold');
    }
    const github = /^https:\/\/github\.com\/([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+)/.exec(row?.url ?? '')?.[1];
    rows.push({ id: row?.id, repo: github ? repoOf(github) : null, where: where ?? [] });
  });
  return { rows, problems };
}
const folder = (entry) => entry.endsWith('/') ? entry : entry + '/';
const covers = (row, file) => row.where.some((entry) => file === entry || file.startsWith(folder(entry)));

// Why a file is an outside source, from its path and its first lines; an empty list when it is not one. A licence file at the
// repository root is the repository's own.
export function outsideSigns(file, bytes) {
  const name = file.slice(file.lastIndexOf('/') + 1);
  const licenceFile = LICENSE_NAME.test(name) && !CODE_FILE.test(name);
  if (licenceFile && !file.includes('/')) return [];
  const signs = [];
  if (VENDOR_FOLDER.test(file)) signs.push('sits in a vendor folder');
  if (licenceFile) signs.push('is a licence file');
  if (bytes && !isBinary(bytes) && LICENSE_HEADER.test(bytes.toString('utf8').split('\n', HEADER_LINES).join('\n'))) signs.push('opens with a licence header');
  return signs;
}
const isBinary = (bytes) => bytes.subarray(0, 8000).includes(0);

// The sources a file's markers name: [{ said, id } | { said, repo }], said being the marker's own word.
export function markersOf(bytes) {
  if (!bytes || isBinary(bytes)) return [];
  return [...bytes.toString('utf8').matchAll(MARKER)].map((m) => m[1] ? { said: '@upstream', id: m[1].toLowerCase() } : { said: m[2], repo: repoOf(m[3]) });
}

// The findings for files at head against the ledger at head: [{ file, why }].
export function checkFiles(head, files) {
  const tracked = new Set(nul(gitText(['ls-tree', '-r', '-z', '--name-only', head])));
  const { rows, problems } = readLedger(head, tracked);
  const read = files.filter((file) => file !== LEDGER && tracked.has(file));
  const contents = blobs(head, read);
  const findings = problems.map((why) => ({ file: LEDGER, why }));
  let unregistered = 0;
  for (const file of read) {
    const bytes = contents.get(file);
    const markers = markersOf(bytes);
    const named = markers.map((marker) => ({ marker, row: rows.find((row) => marker.id ? row.id === marker.id : row.repo === marker.repo) }));
    const unknown = named.filter(({ row }) => !row);
    const whys = unknown.map(({ marker }) => 'names ' + (marker.id ?? marker.repo) + ' (' + marker.said + '), which no ' + LEDGER + ' row holds; add its row');
    const signs = outsideSigns(file, bytes);
    if (signs.length && !rows.some((row) => covers(row, file)) && !named.some(({ row }) => row)) {
      whys.push(signs.join(' and ') + ', and no ' + LEDGER + ' row lists it under where nor does a marker in it name one; add the upstream\'s row with this path under where, or mark the file with @upstream <id> of its row');
    }
    if (whys.length) unregistered += 1;
    for (const why of whys) findings.push({ file, why });
  }
  return { read: read.length, unregistered, ledgerProblems: problems.length, findings };
}

// The files the commits of a rev-list range add or change, with the files under the where of every row a commit in the
// range changed or dropped, read from the ledger before that commit.
export function rangeFiles(revArgs, head) {
  const files = new Set(nul(gitText(['log', '--format=', '--name-only', '-z', '--no-renames', '--diff-filter=AMT', ...revArgs])));
  const ledgerCommits = gitText(['log', '--format=%H', '--no-renames', ...revArgs, '--', LEDGER]).split('\n').filter(Boolean);
  if (!ledgerCommits.length) return [...files];
  const tracked = nul(gitText(['ls-tree', '-r', '-z', '--name-only', head]));
  for (const sha of ledgerCommits) {
    const parent = git(['rev-parse', '-q', '--verify', sha + '^']).stdout.toString().trim();
    if (!parent) continue;
    const before = new Set(nul(gitText(['ls-tree', '-r', '-z', '--name-only', parent])));
    for (const row of readLedger(parent, before).rows) for (const file of tracked) if (covers(row, file)) files.add(file);
  }
  return [...files];
}

function main(argv) {
  const [mode, a, b] = argv;
  let head;
  let files;
  if (mode === '--tree') {
    head = a || 'HEAD';
    files = nul(gitText(['ls-tree', '-r', '-z', '--name-only', head]));
  } else {
    const revArgs = mode === '--pr' && a && b ? [a + '..' + b] : mode === '--push' && a && b ? [...pushRange(a, b), ...alreadyOnOrigin(process.env.GITHUB_REF)] : mode && !mode.startsWith('--') ? [mode] : null;
    if (!revArgs) { console.error('usage: upstreams-check.mjs <range> | --pr <base> <head> | --push <before> <sha> | --tree [<rev>]'); return 2; }
    head = mode === '--pr' || mode === '--push' ? b : (mode.split('..')[1] || 'HEAD');
    files = rangeFiles(revArgs, head);
  }
  const { read, unregistered, ledgerProblems, findings } = checkFiles(head, files);
  for (const { file, why } of findings) console.log('FAIL ' + file + ': ' + why);
  console.log('upstreams: ' + read + ' file' + (read === 1 ? '' : 's') + ' read, ' + unregistered + ' unregistered' + (ledgerProblems ? ', ' + ledgerProblems + ' ledger problem' + (ledgerProblems === 1 ? '' : 's') : ''));
  return findings.length ? 1 : 0;
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === import.meta.filename) process.exitCode = main(process.argv.slice(2));

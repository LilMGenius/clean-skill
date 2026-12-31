#!/usr/bin/env node
// Read how skills hold, call and feed one another from their own files, so a drawing or a review of a skill tree starts from
// lines that exist. A call is a line of a SKILL.md body that names another skill as <namespace>:<skill> or links its SKILL.md,
// or an entry of its skill.json. The frontmatter is left out, since a description names neighbours to send a request away.
// A line that names a skill without handing it work, a hand-off that runs the other way and the tree itself are judgment:
// they are written in the data file, and this script fails when that file and the folders disagree.
//
// Usage: node graph.mjs <namespace>=<skills folder>... [--data <file>] [--json]
// The data file is JSON with one compact entry per line, id first, since an edge it decides cites its line. Every key is optional:
//   skills  {id, parent, next, held, ...}  one per skill. parent is the id that holds it, next the name it will take, and held
//           is false on a row no folder holds (a planned module, an outside skill). Any other field passes to the node unread.
//   ignore  [from, to]          a body names the skill and hands it nothing
//   feeds   [from, to, way]     the line passes a result on: forward to the named skill, back from it
//   edges   {from, to, type, find}  an edge no pattern finds. find is the text of its line in from's SKILL.md; without find the
//           edge is a decision and cites its own line here
//   skip    [id]                a folder left out, such as a vendored copy
// A skill renamed to its next, or moved to another namespace under its name, keeps its row, and "renamed" lists it.
// Output: one line of counts, one per loop of calls, one per renamed row; with --json the whole graph. Findings go to stderr.
// Exit codes: 0 agreed; 1 a finding; 2 a usage error or a folder without a skill.
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { skillFolders } from './together.mjs';

const USAGE = 'usage: node graph.mjs <namespace>=<skills folder>... [--data <file>] [--json]';
const SECTIONS = ['dependencies', 'optionalDependencies', 'peerDependencies'];
const LINK = /\]\((\.{1,2}\/[^)\s#]*SKILL\.md)/g;
const nameOf = (id) => id.slice(id.indexOf(':') + 1);
const slashes = (path) => path.replaceAll('\\', '/');
const linesOf = (file) => readFileSync(file, 'utf8').split(/\r?\n/);
const lineWith = (lines, text) => lines.findIndex((line) => line.includes(text)) + 1;

// The folder that holds the repository a path sits in; a tree outside git answers the folder above it.
function repositoryOf(folder) {
  for (let at = folder; dirname(at) !== at; at = dirname(at)) if (existsSync(join(at, '.git'))) return at;
  return dirname(folder);
}

function readSkills(spaces, skip) {
  return Object.entries(spaces).flatMap(([space, root]) => {
    const repository = repositoryOf(resolve(root));
    return skillFolders(resolve(root)).map((folder) => {
      const from = slashes(relative(dirname(repository), folder));
      return { id: space + ':' + basename(folder), name: basename(folder), repo: basename(repository), folder, at: (file, line) => from + '/' + file + ':' + line };
    });
  }).filter((skill) => !skip.includes(skill.id));
}

// The row of each skill: its own id, then the row whose next name it took, then the row of its name in another namespace.
function matchRows(skills, rows) {
  const ids = new Set(skills.map((skill) => skill.id));
  const free = rows.filter((row) => !ids.has(row.id) && row.held !== false);
  const known = new Map(rows.map((row) => [row.id, row]));
  return new Map(skills.map((skill) => [skill.id, known.get(skill.id) ?? free.find((row) => row.next === skill.name) ?? free.find((row) => nameOf(row.id) === skill.name)]));
}

// Every skill a body names, with the lines that name it.
function namedSkills(skill, lines, pattern, byFile) {
  const end = lines[0] === '---' ? lines.indexOf('---', 1) : -1;
  const named = new Map();
  lines.forEach((line, index) => {
    if (index <= end) return;
    const linked = [...line.matchAll(LINK)].map((match) => byFile.get(join(skill.folder, match[1]))).filter(Boolean);
    for (const id of new Set([...[...line.matchAll(pattern)].map((match) => match[0]), ...linked])) {
      if (id !== skill.id) named.set(id, [...(named.get(id) ?? []), index + 1]);
    }
  });
  return named;
}

// The parts of the call graph whose members all reach one another (Tarjan's strongly connected components).
function loopsOf(ids, edges) {
  const calls = Map.groupBy(edges.filter((edge) => edge.type === 'calls'), (edge) => edge.from);
  const index = new Map();
  const low = new Map();
  const stack = [];
  const loops = [];
  function visit(id) {
    index.set(id, index.size);
    low.set(id, index.get(id));
    stack.push(id);
    for (const { to } of calls.get(id) ?? []) {
      if (!index.has(to)) {
        visit(to);
        low.set(id, Math.min(low.get(id), low.get(to)));
      } else if (stack.includes(to)) low.set(id, Math.min(low.get(id), index.get(to)));
    }
    if (low.get(id) !== index.get(id)) return;
    const part = stack.splice(stack.indexOf(id));
    if (part.length > 1) loops.push(part);
  }
  for (const id of ids) if (!index.has(id)) visit(id);
  return loops;
}

export function graph(spaces, dataFile) {
  const data = dataFile ? JSON.parse(readFileSync(dataFile, 'utf8')) : {};
  const dataLines = dataFile ? linesOf(dataFile) : [];
  const { skills: rows = [], ignore = [], feeds = [], edges: written = [], skip = [] } = data;
  const findings = [];
  const skills = readSkills(spaces, skip);
  const rowOf = matchRows(skills, rows);
  const idOf = new Map([...rows.filter((row) => row.held === false).map((row) => [row.id, row.id]), ...[...rowOf].filter(([, row]) => row).map(([id, row]) => [row.id, id])]);
  const nodes = new Map();
  const decidedAt = (text) => {
    const line = lineWith(dataLines, text);
    if (!line) findings.push('entry not on a line of its own in compact JSON: ' + text);
    return basename(dataFile) + ':' + line;
  };

  for (const row of rows) {
    if (row.held === false && skills.some((skill) => skill.id === row.id)) findings.push('row says no folder holds it, and one does: ' + row.id);
    else if (!idOf.has(row.id)) findings.push('row without a folder: ' + row.id);
    if (row.parent && !rows.some((other) => other.id === row.parent)) findings.push('no such parent: ' + row.id + ' under ' + row.parent);
  }
  const node = (id, repo, row = {}) => {
    const { id: rowId, held, next, parent, ...rest } = row;
    const name = rest.name ?? nameOf(id);
    nodes.set(id, { id, repo, ...rest, name, next: next && next !== name ? next : null, parent: parent ? idOf.get(parent) ?? null : null });
  };
  for (const skill of skills) {
    if (rows.length && !rowOf.get(skill.id)) findings.push('skill without a row: ' + skill.id);
    node(skill.id, skill.repo, rowOf.get(skill.id));
  }
  for (const row of rows) if (row.held === false && !nodes.has(row.id)) node(row.id, null, row);

  const edges = new Map();
  const add = (from, to, type, at) => { const key = [from, to, type].join(' '); if (!edges.has(key)) edges.set(key, { from, to, type, at }); };
  const spaceNames = new Set([...Object.keys(spaces), ...rows.filter((row) => row.id.includes(':')).map((row) => row.id.split(':')[0])]);
  const pattern = new RegExp('(?<![\\w-])(?:' + [...spaceNames].join('|') + '):[a-z0-9]+(?:-[a-z0-9]+)*', 'g');
  const byFile = new Map(skills.map((skill) => [join(skill.folder, 'SKILL.md'), skill.id]));
  const rowId = (id) => rowOf.get(id)?.id ?? id;
  const pair = (from, to) => from + ' > ' + to;
  const ignored = new Set(ignore.map(([from, to]) => pair(from, to)));
  const ways = new Map(feeds.map(([from, to, way]) => [pair(from, to), way]));
  const used = new Set();
  // A name a renamed skill left behind in someone's text still reaches it.
  const target = (id) => (nodes.has(id) ? id : idOf.get(id));

  for (const skill of skills) {
    const lines = linesOf(join(skill.folder, 'SKILL.md'));
    for (const [named, places] of namedSkills(skill, lines, pattern, byFile)) {
      const to = target(named);
      if (!to) {
        if (!skip.includes(named)) findings.push('names no skill: ' + named + ' at ' + skill.at('SKILL.md', places[0]));
        continue;
      }
      const key = pair(rowId(skill.id), rowId(to));
      const way = ways.get(key);
      if (way || ignored.has(key)) used.add(key);
      if (ignored.has(key)) continue;
      // The row of a table of dependencies says more than a passing line, so it is the one cited.
      const row = places.find((line) => lines[line - 1].split('|')[1]?.includes(nameOf(named))) ?? places[0];
      const at = skill.at('SKILL.md', row);
      if (way === 'back') add(to, skill.id, 'feeds', at);
      else add(skill.id, to, way ? 'feeds' : 'calls', at);
    }
    const manifest = join(skill.folder, 'skill.json');
    if (!existsSync(manifest)) continue;
    const declared = JSON.parse(readFileSync(manifest, 'utf8'));
    for (const named of SECTIONS.flatMap((section) => Object.keys(declared[section] ?? {}))) {
      const at = skill.at('skill.json', lineWith(linesOf(manifest), '"' + named + '"'));
      const to = target(named);
      if (to) add(skill.id, to, 'calls', at);
      else if (spaceNames.has(named.split(':')[0])) findings.push('names no skill: ' + named + ' at ' + at);
    }
  }
  for (const key of [...ignored, ...ways.keys()]) if (!used.has(key)) findings.push('no line names it any more: ' + key);
  for (const edge of written) {
    const [from, to] = [idOf.get(edge.from), idOf.get(edge.to)];
    if (!from || !to) {
      findings.push('edge to no node: ' + pair(edge.from, edge.to));
      continue;
    }
    const skill = edge.find && skills.find((one) => one.id === from);
    const line = skill ? lineWith(linesOf(join(skill.folder, 'SKILL.md')), edge.find) : 0;
    if (edge.find && !line) findings.push('the text left the file: ' + pair(edge.from, edge.to));
    else add(from, to, edge.type, edge.find ? skill.at('SKILL.md', line) : decidedAt(JSON.stringify(edge)));
  }
  for (const row of rows) if (row.parent && idOf.has(row.id) && idOf.has(row.parent)) add(idOf.get(row.parent), idOf.get(row.id), 'contains', decidedAt('{"id":"' + row.id + '"'));

  for (const one of nodes.values()) {
    const above = [];
    for (let at = one.parent; at && !above.includes(at) && at !== one.id; at = nodes.get(at).parent) above.push(at);
    one.depth = above.length;
    if (above.length && nodes.get(above.at(-1)).parent) findings.push('parents run in a loop: ' + one.id);
  }
  const renamed = [...rowOf].filter(([id, row]) => row && row.id !== id).map(([id, row]) => ({ row: row.id, now: id }));
  return { nodes: [...nodes.values()], edges: [...edges.values()], loops: loopsOf(nodes.keys(), [...edges.values()]), renamed, findings };
}

export function main(argv) {
  let options;
  try {
    options = parseArgs({ args: argv, allowPositionals: true, options: { data: { type: 'string' }, json: { type: 'boolean' } } });
  } catch (error) {
    console.error(error.message + '\n' + USAGE);
    return 2;
  }
  const spaces = Object.fromEntries(options.positionals.map((entry) => { const cut = entry.indexOf('='); return [entry.slice(0, Math.max(cut, 0)), entry.slice(cut + 1)]; }));
  const missing = [...Object.values(spaces), options.values.data].find((path) => path !== undefined && !existsSync(path));
  if (!options.positionals.length || '' in spaces || missing) {
    console.error(missing && !('' in spaces) ? 'graph: no such file or folder: ' + missing : USAGE);
    return 2;
  }
  const result = graph(spaces, options.values.data);
  if (!result.nodes.length) {
    console.error('graph: no SKILL.md under ' + Object.values(spaces).join(', '));
    return 2;
  }
  if (options.values.json) console.log(JSON.stringify(result, null, 1));
  else {
    const types = [...Map.groupBy(result.edges, (edge) => edge.type)].map(([type, list]) => list.length + ' ' + type);
    console.log('graph: ' + [result.nodes.length + ' nodes', ...types].join(', '));
    for (const loop of result.loops) console.log('loop: ' + loop.join(', '));
    for (const { row, now } of result.renamed) console.log('renamed: ' + row + ' is ' + now);
  }
  for (const finding of result.findings) console.error('graph: ' + finding);
  return result.findings.length ? 1 : 0;
}

// Both sides are real paths, since an installed skill is a link to its source folder and argv keeps the link path.
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) process.exitCode = main(process.argv.slice(2));

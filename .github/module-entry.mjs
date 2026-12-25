#!/usr/bin/env node
// Canonical copy: mw:repokit assets/module-entry.mjs. repokit --apply vendors it into a module repository as
// .github/module-entry.mjs, which .github/workflows/module-entry.yml runs on every push; fix it here, never in a vendored copy.
// Whether a module needs an entry skill, and how one is written, is clean-skill:clean-skill's judgment (references/cut.md, Entry
// skill; references/naming.md, The entry skill); this decides only what a script can of the outcome and never reads its sentences.
// A repository with an entry skill opens its namespace at the skill named after the plugin, and this fails a plugin whose entry is
// missing, unlisted, titled as a slug, without gates that resolve, or not installed by the README line. A repository that needs
// none says so in .github/module-entry.json, with the reason and the sections that hold its official gates, and this fails a
// declaration with no reason, a gate section that is missing or does not resolve, or an entry skill shipped beside it. It reads
// every plugin the repository ships, its root manifests and each local plugin its marketplace files name; with --links it also
// reads the agent skill roots of the machine it runs on.
// Usage: node module-entry.mjs [<repo-root>] [--links] [--json]
// Exit: 0 every plugin passes or the declaration holds, 1 a finding or neither a plugin manifest nor a declaration, 2 usage or an
// unreadable input.
import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const MANIFESTS = ['.claude-plugin/plugin.json', '.codex-plugin/plugin.json'];
const MARKETPLACES = ['.agents/plugins/marketplace.json', '.claude-plugin/marketplace.json'];
const DECLARATION = '.github/module-entry.json';
const COMMAND = /^(?:node|npm|pnpm|npx|bun|uv|python3?|bash|sh)\s/;
const TICKED = /\x60([^\x60]+)\x60/g;

export class InputError extends Error {}

const isFile = (p) => { try { return statSync(p).isFile(); } catch { return false; } };
const readText = (file) => { try { return readFileSync(file, 'utf8').replace(/\r\n/g, '\n'); } catch (error) { throw new InputError(file + ' is unreadable: ' + error.message); } };
const readJson = (file, shown) => { try { return JSON.parse(readText(file)); } catch (error) { throw new InputError(shown + ' is not JSON: ' + error.message); } };
const join = (...parts) => path.posix.normalize(parts.filter((p) => p !== '').join('/') || '.').replace(/^\.(?:\/|$)/, '').replace(/\/+$/, '');
const relPath = (p) => String(p).replace(/\\/g, '/').replace(/^\.\//, '');
const nameIn = (text) => text.match(/^name:\s*(.*)$/m)?.[1].trim().replace(/^(["'])(.*)\1$/, '$2');

// Each plugin the repository ships, by folder ('' for the root): its name and the manifests in that folder.
export function plugins(root) {
  const found = new Map();
  const add = (dir) => {
    if (found.has(dir)) return;
    const manifests = MANIFESTS.filter((m) => isFile(path.join(root, dir, m))).map((m) => ({ file: join(dir, m), data: readJson(path.join(root, dir, m), join(dir, m)) }));
    if (manifests.length) found.set(dir, manifests);
  };
  add('');
  for (const market of MARKETPLACES) {
    if (!isFile(path.join(root, market))) continue;
    const data = readJson(path.join(root, market), market);
    for (const entry of Array.isArray(data?.plugins) ? data.plugins : []) {
      const source = typeof entry?.source === 'string' ? entry.source : entry?.source?.path;
      if (typeof source === 'string' && source.startsWith('./')) add(join(relPath(source)));
    }
  }
  return [...found].map(([dir, manifests]) => ({ dir, manifests, name: manifests.map((m) => m.data?.name).find((n) => typeof n === 'string') ?? null }));
}

function listedSkillFolders(plugin, name) {
  const seen = [];
  for (const { data } of plugin.manifests) {
    const skills = data?.skills;
    if (Array.isArray(skills)) for (const s of skills) if (typeof s === 'string' && path.posix.basename(relPath(s).replace(/\/+$/, '')) === name) seen.push(join(plugin.dir, relPath(s)));
    if (typeof skills === 'string') seen.push(join(plugin.dir, relPath(skills), name));
  }
  return [...new Set(seen)];
}

// The entry skill's folder: the listed skill named after the plugin, else skills/<name> under the plugin's folder.
function entryOf(root, plugin) {
  const seen = [...listedSkillFolders(plugin, plugin.name), join(plugin.dir, 'skills', plugin.name)];
  return seen.find((dir) => isFile(path.join(root, dir, 'SKILL.md'))) ?? null;
}

// A title reads the name aloud: no hyphen, a capital, and the name's letters in order, a spoken "to" standing for a 2.
export function titleProblem(title, name) {
  const letters = (s) => s.toLowerCase().replace(/ to /g, '2').replace(/[^a-z0-9]/g, '');
  if (/[-_]/.test(title) || !/[A-Z]/.test(title)) return 'display_name "' + title + '" repeats the slug; spell ' + name + ' the way a person reads it aloud, abbreviations in capitals (api-kit is "API Kit")';
  if (letters(title) !== letters(name)) return 'display_name "' + title + '" does not spell the name ' + name + '; the entry skill\'s title is the module\'s name read aloud';
  return null;
}

const field = (yaml, key) => {
  const quoted = yaml.match(new RegExp('^\\s+' + key + ':\\s*"([^"]*)"\\s*$', 'm'));
  if (quoted) return { value: quoted[1] };
  return yaml.match(new RegExp('^\\s+' + key + ':', 'm')) ? { unquoted: true } : null;
};

// The lines of the "## " section whose heading has this anchor, as GitHub writes one: lower case, punctuation dropped, spaces
// as hyphens.
const anchorOf = (heading) => heading.trim().toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s/g, '-');
export function section(text, anchor) {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const start = lines.findIndex((line) => /^##\s/.test(line) && anchorOf(line.replace(/^##\s+/, '')) === anchor);
  if (start < 0) return null;
  const end = lines.findIndex((line, i) => i > start && /^##\s/.test(line));
  return lines.slice(start + 1, end < 0 ? undefined : end);
}

// Each backticked command of a gates section resolves: a script path under the root or one of the folders given, or a package
// script the package.json of the root or of one of those folders declares. A section with no command passes only with "None".
function commandProblems(root, dirs, lines, plugin = null) {
  const scripts = (dir) => { const file = path.join(root, dir, 'package.json'); return isFile(file) ? Object.keys(readJson(file, join(dir, 'package.json'))?.scripts ?? {}) : []; };
  const declared = new Set([...scripts(''), ...dirs.flatMap(scripts)]);
  const exists = (target) => {
    const installed = /^~\/\.(?:agents|claude)\/skills\/([\w-]+)\/(scripts\/[\w./-]+)$/.exec(target);
    if (!installed) return ['', ...dirs].some((dir) => existsSync(path.join(root, dir, target)));
    if (!plugin || installed[2].split('/').some((part) => !part || part === '.' || part === '..')) return false;
    return listedSkillFolders(plugin, installed[1]).some((dir) => isFile(path.join(root, dir, 'SKILL.md'))
      && isFile(path.join(root, dir, installed[2])));
  };
  const commands = lines.flatMap((line) => [...line.matchAll(TICKED)].map((m) => m[1].trim())).filter((c) => COMMAND.test(c) || /^(?:npm|pnpm|bun) test$/.test(c));
  const problems = [];
  let resolved = 0;
  for (const command of commands) {
    const words = command.split(/\s+/);
    const tool = words[0];
    const rest = words.slice(1).filter((w) => !w.startsWith('-'));
    if (tool === 'npm' || tool === 'pnpm' || tool === 'bun') {
      const script = rest[0] === 'run' ? rest[1] : rest[0];
      if (['ci', 'install', 'i', 'exec', 'dlx', 'x'].includes(script)) continue;
      if (declared.has(script)) resolved++; else problems.push('gate ' + command + ' names the package script ' + script + ', which no package.json declares');
      continue;
    }
    if (tool === 'npx' || tool === 'uv') { resolved++; continue; }
    const target = rest[0];
    if (!target || /[<*{]/.test(target) || !/[/\\]|\.(?:m?js|cjs|ts|mts|py|sh|ps1)$/.test(target)) { resolved++; continue; }
    if (exists(target)) resolved++; else problems.push('gate ' + command + ' runs ' + target + ', which is not in the repository');
  }
  if (!resolved && !lines.some((line) => /^\s*(?:[-*]\s*)?None\b/.test(line))) problems.push('names no command that resolves; list each official gate as a backticked command, or write "None" with the reason');
  return problems;
}

function gateProblems(root, plugin, entry, body) {
  const lines = section(body, 'gates');
  if (!lines) return ['has no "## Gates" section naming the official gate commands a consumer runs (or "None" with the reason)'];
  return commandProblems(root, [plugin.dir, entry], lines, plugin).map((problem) => (problem.startsWith('names no command') ? '"## Gates" ' + problem : problem));
}

// A module that needs no entry skill declares so: "entry": false, the "reason", and "gates", each section holding its official
// gates as "<file>#<heading anchor>", the anchor gates when left out. Returns the declaration as read, or null without one.
export function declaration(root) {
  return isFile(path.join(root, DECLARATION)) ? readJson(path.join(root, DECLARATION), DECLARATION) : null;
}

function declared(root, data, found, fail) {
  if (data?.entry !== false) fail(DECLARATION, 'declaration', 'must hold "entry": false, the one thing it declares: that the module needs no entry skill');
  const reason = typeof data?.reason === 'string' && data.reason.trim() ? data.reason.trim() : null;
  if (!reason) fail(DECLARATION, 'declaration', 'gives no "reason" the module needs no entry skill, as clean-skill:clean-skill judges it (references/cut.md, Entry skill)');
  const refs = Array.isArray(data?.gates) ? data.gates.filter((ref) => typeof ref === 'string' && ref.trim()) : [];
  if (!refs.length) fail(DECLARATION, 'gates', 'names no "gates": list each section that holds the module\'s official gates as "<file>#<heading anchor>"');
  const gates = [];
  for (const ref of refs) {
    const [file, anchor = 'gates'] = relPath(ref.trim()).split('#');
    if (!isFile(path.join(root, file))) { fail(DECLARATION, 'gates', 'names ' + ref + ', which is not a file in the repository'); continue; }
    const lines = section(readText(path.join(root, file)), anchor);
    if (!lines) { fail(file, 'gates', 'has no "## " section whose anchor is #' + anchor + ', which ' + DECLARATION + ' names'); continue; }
    for (const problem of commandProblems(root, [path.posix.dirname(file)], lines)) fail(file, 'gates', '#' + anchor + ' ' + problem);
    gates.push({ ref, lines: lines.filter((line) => line.trim()) });
  }
  for (const plugin of found) {
    const entry = plugin.name ? entryOf(root, plugin) : null;
    if (entry) fail(entry + '/SKILL.md', 'entry', 'is the ' + plugin.name + ' entry skill, while ' + DECLARATION + ' declares the module needs none; keep one of them, as clean-skill:clean-skill judges (references/cut.md, Entry skill)');
  }
  return { reason, gates };
}

export function check(root, { links = false, home = homedir() } = {}) {
  const findings = [];
  const fail = (file, rule, message) => findings.push({ file, rule, message });
  const found = plugins(root);
  const shown = found.map((p) => ({ dir: p.dir, name: p.name }));
  const data = declaration(root);
  if (data) return { plugins: shown, declared: declared(root, data, found, fail), findings };
  for (const plugin of found) {
    const where = plugin.manifests[0].file;
    if (!plugin.name) { fail(where, 'name', 'names no plugin, so no namespace or entry skill can follow from it'); continue; }
    const entry = entryOf(root, plugin);
    if (!entry) { fail(where, 'entry', 'plugin ' + plugin.name + ' has no entry skill ' + join(plugin.dir, 'skills', plugin.name) + '/SKILL.md and ' + DECLARATION + ' declares none needed; write the entry or the declaration, as clean-skill:clean-skill judges (references/cut.md, Entry skill)'); continue; }
    for (const { file, data: manifest } of plugin.manifests) {
      const skills = manifest?.skills;
      const listed = Array.isArray(skills) ? skills.some((s) => typeof s === 'string' && join(plugin.dir, relPath(s)) === entry)
        : typeof skills === 'string' ? (entry + '/').startsWith(join(plugin.dir, relPath(skills)) + '/') : false;
      if (!listed) fail(file, 'listed', 'does not list the entry skill ' + entry);
    }
    const text = readText(path.join(root, entry, 'SKILL.md'));
    const front = text.match(/^---\n([\s\S]*?)\n---\n?/);
    const name = front ? nameIn(front[1]) : undefined;
    if (name !== plugin.name) fail(entry + '/SKILL.md', 'name', 'frontmatter name ' + JSON.stringify(name ?? null) + ' is not the plugin name ' + plugin.name);
    for (const problem of gateProblems(root, plugin, entry, front ? text.slice(front[0].length) : text)) fail(entry + '/SKILL.md', 'gates', problem);
    const yamlFile = entry + '/agents/openai.yaml';
    if (!isFile(path.join(root, yamlFile))) fail(yamlFile, 'title', 'is missing, so hosts show the entry skill with no title; write display_name, short_description and default_prompt');
    else {
      const yaml = readText(path.join(root, yamlFile));
      const title = field(yaml, 'display_name');
      const blurb = field(yaml, 'short_description');
      const prompt = field(yaml, 'default_prompt');
      for (const [key, f] of [['display_name', title], ['short_description', blurb], ['default_prompt', prompt]]) {
        if (!f) fail(yamlFile, 'title', 'needs interface.' + key);
        else if (f.unquoted) fail(yamlFile, 'title', key + ' must be a quoted string, so every YAML parser reads it whole');
      }
      const problem = title?.value !== undefined ? titleProblem(title.value, plugin.name) : null;
      if (problem) fail(yamlFile, 'title', problem);
      if (blurb?.value !== undefined && (blurb.value.length < 25 || blurb.value.length > 64)) fail(yamlFile, 'title', 'short_description must be 25-64 characters');
      if (prompt?.value !== undefined && !prompt.value.includes('$' + plugin.name)) fail(yamlFile, 'title', 'default_prompt must name $' + plugin.name);
      for (const { file, data: manifest } of plugin.manifests) {
        const shownTitle = manifest?.interface?.displayName;
        if (typeof shownTitle === 'string' && title?.value !== undefined && shownTitle !== title.value) fail(file, 'title', 'interface.displayName "' + shownTitle + '" differs from the entry skill\'s display_name "' + title.value + '"');
      }
    }
    const readme = isFile(path.join(root, 'README.md')) ? readText(path.join(root, 'README.md')) : '';
    const own = isFile(path.join(root, 'package.json')) ? new Set(Object.keys(readJson(path.join(root, 'package.json'), 'package.json')?.scripts ?? {})) : new Set();
    if (!installs(readme, plugin.name, own)) fail('README.md', 'install', 'no install line installs the ' + plugin.name + ' entry skill: give a plugin install of ' + plugin.name + '@<marketplace>, a skills add line whose --skill list keeps ' + plugin.name + ', or the repository\'s own npm run install script');
    if (links) {
      const want = realpathSync(path.join(root, entry));
      for (const base of [path.join(home, '.agents', 'skills'), path.join(home, '.claude', 'skills')]) {
        const link = path.join(base, plugin.name);
        let got = null;
        try { got = realpathSync(link); } catch { /* missing or dangling */ }
        if (got === null) fail(link, 'links', 'is missing, so sessions on this machine never list ' + plugin.name + ':' + plugin.name + '; add the checkout to the profile\'s skill link sources so the link task makes it');
        else if (got !== want && !(isFile(path.join(got, 'SKILL.md')) && nameIn(readText(path.join(got, 'SKILL.md'))) === plugin.name)) fail(link, 'links', 'points at ' + got + ', not the entry skill ' + want);
      }
    }
  }
  return { plugins: shown, declared: null, findings };
}

// The README installs the entry skill: a plugin install of the plugin, a skills add line whose --skill filter keeps it, or
// the repository's own install script (npm run install..., declared in its package.json), which links what it ships.
export function installs(readme, name, scripts = new Set()) {
  const esc = name.replace(/[.*+?^$\{}()|[\]\\]/g, '\\$&');
  return readme.split('\n').some((line) => {
    if (new RegExp('plugin (?:install|add) ' + esc + '@').test(line)) return true;
    const own = line.match(/npm run (install[\w:.-]*)/)?.[1];
    if (own && scripts.has(own)) return true;
    if (!/skills(?:@[\w.-]+)? add\b/.test(line)) return false;
    if (!/--skill\b/.test(line)) return true;
    const kept = line.split(/--skill\b/).slice(1).join(' ');
    return /^\s*['"]?\*['"]?/.test(kept) || new RegExp('(?:^|[\\s\'"])' + esc + '(?=$|[\\s\'"\x60])').test(kept);
  });
}

function main(argv) {
  const args = argv.filter((a) => !a.startsWith('--'));
  const flags = new Set(argv.filter((a) => a.startsWith('--')));
  if ([...flags].some((f) => !['--links', '--json'].includes(f)) || args.length > 1) { console.error('usage: node module-entry.mjs [<repo-root>] [--links] [--json]'); return 2; }
  let result;
  try { result = check(path.resolve(args[0] ?? '.'), { links: flags.has('--links') }); } catch (error) {
    if (error instanceof InputError) { console.error('module-entry: ' + error.message); return 2; }
    throw error;
  }
  if (flags.has('--json')) console.log(JSON.stringify(result, null, 2));
  else {
    for (const f of result.findings) console.log('FAIL ' + f.file + ': ' + f.message);
    const count = result.findings.length + ' finding' + (result.findings.length === 1 ? '' : 's');
    const names = result.plugins.map((p) => p.name ?? '(unnamed)').join(', ');
    console.log(result.declared ? 'module-entry: ' + (names || 'no plugin') + ': no entry skill, as ' + DECLARATION + ' declares (gates in ' + (result.declared.gates.map((g) => g.ref).join(', ') || 'none') + '): ' + count
      : result.plugins.length ? 'module-entry: ' + names + ': ' + count
      : 'module-entry: no plugin manifest at the root or in a marketplace file and no ' + DECLARATION + ', so the module has neither an entry skill nor a declaration that it needs none');
  }
  return (result.plugins.length || result.declared) && !result.findings.length ? 0 : 1;
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2));

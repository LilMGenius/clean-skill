#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const idPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*:[a-z0-9]+(?:-[a-z0-9]+)*$/;
const externalSource = /^github:[\w.-]+\/[\w.-]+$/;
const sections = ['dependencies', 'optionalDependencies', 'peerDependencies'];
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const json = file => JSON.parse(readFileSync(file, 'utf8'));

function registeredSkills(repo) {
  const plugin = json(join(repo, '.claude-plugin/plugin.json'));
  if (!Array.isArray(plugin.skills)) throw Error(repo + ': the plugin skills must list explicit folders');
  const namespace = plugin.name;
  return plugin.skills.map(entry => {
    if (typeof entry !== 'string' || !entry.startsWith('./skills/') || entry.includes('\\') || entry.split('/').includes('..')) {
      throw Error(repo + ': invalid registered skill directory ' + JSON.stringify(entry));
    }
    const folder = realpathSync(join(repo, entry));
    const fromRepo = relative(realpathSync(repo), folder);
    if (isAbsolute(fromRepo) || fromRepo.split(sep)[0] === '..') throw Error(repo + ': skill leaves the repository: ' + entry);
    const id = namespace + ':' + entry.split('/').at(-1);
    if (!idPattern.test(id) || !statSync(join(folder, 'SKILL.md')).isFile()) throw Error(repo + ': invalid skill ' + id);
    return { id, namespace, repo, folder, manifest: join(folder, 'skill.json') };
  });
}

// The commit a checkout stands at, or null outside Git, so a plan names what it read and no manifest carries a revision.
function commitOf(repo) {
  const head = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: repo, encoding: 'utf8', windowsHide: true });
  return head.status === 0 ? head.stdout.trim() : null;
}

function readEdges(skill, findings) {
  if (!existsSync(skill.manifest)) return [];
  let data;
  try {
    data = json(skill.manifest);
  } catch (error) {
    findings.push(skill.id + ': unreadable skill.json: ' + error.message);
    return [];
  }
  if (!object(data) || data.schemaVersion !== 1 ||
      Object.keys(data).some(key => key !== 'schemaVersion' && !sections.includes(key))) {
    findings.push(skill.id + ': invalid skill.json schema');
    return [];
  }
  const edges = new Map();
  for (const section of sections) {
    if (!(section in data)) continue;
    if (!object(data[section])) {
      findings.push(skill.id + ': ' + section + ' must be an object keyed by namespace:skill');
      continue;
    }
    for (const [target, source] of Object.entries(data[section])) {
      if (target === skill.id) {
        findings.push(skill.id + ': self dependency; use an internal module');
      } else if (edges.has(target)) {
        findings.push(skill.id + ': ' + target + ' is declared in more than one dependency section');
      } else if (!idPattern.test(target) || typeof source !== 'string' ||
                 (target.split(':')[0] === skill.namespace ? source !== 'workspace:*' : !externalSource.test(source))) {
        findings.push(skill.id + ': invalid dependency ' + target + '; use workspace:* for a sibling and github:owner/repository, without a revision, for an external source');
      } else {
        const edge = { target, source, optional: section === 'optionalDependencies' };
        if (section === 'peerDependencies') edge.peer = true;
        edges.set(target, edge);
      }
    }
  }
  return [...edges.values()].sort((a, b) => a.target.localeCompare(b.target, 'en'));
}

function checkManifestLocations(root, valid, findings) {
  for (const child of readdirSync(root, { withFileTypes: true })) {
    if (child.name.startsWith('.') || ['snapshots', 'fixtures', 'node_modules', 'outputs'].includes(child.name)) continue;
    const file = join(root, child.name);
    if (child.isDirectory()) checkManifestLocations(file, valid, findings);
    else if (child.name === 'skill.json' && !valid.has(file)) findings.push(file + ': skill.json belongs beside a registered SKILL.md');
  }
}

export function checkSkillDependencies(repositories, entry) {
  const findings = [];
  const skills = new Map();
  const namespaces = new Set();
  for (const repo of repositories) {
    const registered = registeredSkills(repo);
    checkManifestLocations(join(realpathSync(repo), 'skills'), new Set(registered.map(skill => skill.manifest)), findings);
    for (const skill of registered) {
      namespaces.add(skill.namespace);
      if (skills.has(skill.id)) findings.push('duplicate skill ' + skill.id);
      else skills.set(skill.id, { ...skill, edges: readEdges(skill, findings) });
    }
  }
  const visiting = new Set();
  const visited = new Set();
  const external = new Map();
  function visit(id) {
    if (visiting.has(id)) {
      const path = [...visiting];
      findings.push('dependency cycle: ' + [...path.slice(path.indexOf(id)), id].join(' -> '));
      return;
    }
    if (visited.has(id)) return;
    visiting.add(id);
    for (const edge of skills.get(id).edges) {
      const { target, source } = edge;
      if (source !== 'workspace:*') {
        const namespace = target.split(':')[0];
        if (external.has(namespace) && external.get(namespace) !== source) {
          findings.push(id + ': conflicting sources for ' + target + ' (' + external.get(namespace) + ' and ' + source + ')');
        } else external.set(namespace, source);
      }
      if (skills.has(target)) {
        if (!edge.peer) visit(target);
      } else if (namespaces.has(target.split(':')[0])) findings.push(id + ': missing skill ' + target);
    }
    visiting.delete(id);
    visited.add(id);
  }
  for (const id of [...skills.keys()].sort()) visit(id);
  const result = {
    skills: [...skills.values()].map(({ id, edges }) => ({ id, edges })).sort((a, b) => a.id.localeCompare(b.id, 'en')),
    findings,
  };
  if (entry !== undefined) {
    if (!skills.has(entry)) findings.push('unknown plan entry ' + entry);
    if (!findings.length) {
      const plan = new Map();
      const peers = new Set();
      const missing = new Set();
      function collect(id, source, parent) {
        if (plan.has(id)) return;
        const skill = skills.get(id);
        if (!skill) {
          missing.add(parent + ': provide the checkout for ' + id + ' (' + source + ')');
          return;
        }
        for (const edge of skill.edges) {
          if (edge.peer) peers.add(edge.target);
          else if (!edge.optional || skills.has(edge.target)) collect(edge.target, edge.source, id);
        }
        plan.set(id, { id, source: external.get(skill.namespace) ?? source, commit: commitOf(skill.repo) });
      }
      collect(entry, 'workspace:*');
      findings.push(...missing);
      if (!findings.length) {
        result.plan = [...plan.values()];
        result.peers = [...peers].filter(id => !plan.has(id)).sort();
      }
    }
  }
  return result;
}

// A record of the skills people use together, each pair with the answer somebody read both skills to give: `calls`, "<caller> ->
// <callee>", with the `step` that takes the result, or `apart`, why neither takes the other's. The counts are the recorder's; here
// a pair with no answer fails, and so does an answer the declarations contradict. A caller outside the checkouts is left to its own.
export function checkSkillPairs(record, skills) {
  if (!object(record) || record.schemaVersion !== 1 || !Array.isArray(record.pairs)) throw Error('the pair record needs schemaVersion 1 and a pairs list');
  const said = value => typeof value === 'string' && value.trim() !== '';
  const declared = new Map(skills.map(({ id, edges }) => [id, new Set(edges.map(edge => edge.target))]));
  const findings = [];
  const seen = new Set();
  for (const pair of record.pairs) {
    const names = pair?.skills;
    if (!Array.isArray(names) || names.length !== 2 || !names.every(said) || names[0] === names[1]) {
      findings.push('a pair needs the names of two skills: ' + JSON.stringify(names));
      continue;
    }
    const label = names.join(' + ');
    const key = [...names].sort().join(' + ');
    if (seen.has(key)) findings.push(label + ': listed twice');
    seen.add(key);
    if (!said(pair.calls) && !said(pair.apart)) {
      findings.push(label + ': undecided; read both and record the call with the step that takes its result, or why they stay apart');
    } else if (said(pair.calls) && said(pair.apart)) {
      findings.push(label + ': recorded both as a call and as apart');
    } else if (said(pair.apart)) {
      for (const [caller, callee] of [names, [...names].reverse()]) {
        if (declared.get(caller)?.has(callee)) findings.push(label + ': kept apart, and ' + caller + ' declares ' + callee);
      }
    } else {
      const [caller, callee, ...rest] = pair.calls.split(' -> ');
      if (rest.length || !names.includes(caller) || !names.includes(callee) || caller === callee) {
        findings.push(label + ': the call "' + pair.calls + '" names another skill than the pair');
        continue;
      }
      if (!said(pair.step)) findings.push(label + ': the call names no step that takes the result');
      if (declared.has(caller) && !declared.get(caller).has(callee)) {
        findings.push(label + ': ' + caller + ' calls ' + callee + ' and its skill.json does not declare it');
      }
    }
  }
  return findings;
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const jsonOutput = args.includes('--json');
  try {
    const repositories = args.filter(arg => arg !== '--json');
    const pairsIndex = repositories.indexOf('--pairs');
    const pairs = pairsIndex !== -1 ? repositories.splice(pairsIndex, 2)[1] : undefined;
    const planIndex = repositories.indexOf('--plan');
    const entry = planIndex !== -1 ? repositories.splice(planIndex, 2)[1] : undefined;
    if ((planIndex !== -1 && !idPattern.test(entry ?? '')) || (pairsIndex !== -1 && !pairs) || repositories.some(arg => arg.startsWith('-'))) {
      throw Error('usage: node dependencies.mjs [repo ...] [--json] [--plan namespace:skill] [--pairs <file>]');
    }
    const result = checkSkillDependencies((repositories.length ? repositories : ['.']).map(repo => resolve(repo)), entry);
    if (pairs) result.findings.push(...checkSkillPairs(json(resolve(pairs)), result.skills));
    if (jsonOutput || entry !== undefined) console.log(JSON.stringify(result, null, 2));
    else if (result.findings.length) console.error(result.findings.join('\n'));
    else console.log('Skill dependencies: ' + result.skills.length + ' skills, ' +
      result.skills.reduce((sum, skill) => sum + skill.edges.length, 0) + ' declared edges');
    process.exitCode = result.findings.length ? 1 : 0;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
  }
}

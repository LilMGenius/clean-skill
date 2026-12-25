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

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const jsonOutput = args.includes('--json');
  try {
    const repositories = args.filter(arg => arg !== '--json');
    const planIndex = repositories.indexOf('--plan');
    const entry = planIndex !== -1 ? repositories.splice(planIndex, 2)[1] : undefined;
    if ((planIndex !== -1 && !idPattern.test(entry ?? '')) || repositories.some(arg => arg.startsWith('-'))) {
      throw Error('usage: node dependencies.mjs [repo ...] [--json] [--plan namespace:skill]');
    }
    const result = checkSkillDependencies((repositories.length ? repositories : ['.']).map(repo => resolve(repo)), entry);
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

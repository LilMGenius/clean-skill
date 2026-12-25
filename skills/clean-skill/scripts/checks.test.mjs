// A checker nobody is told to run judges nothing, so every checker in this folder needs a row in the Checks table of SKILL.md
// that says where it runs.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

test('every checker has a row in the Checks table with where it runs', () => {
  const table = readFileSync(join(import.meta.dirname, '../SKILL.md'), 'utf8').split('## Checks')[1].split('\n## ')[0];
  const rows = table.split('\n').filter(line => line.startsWith('| ')).map(line => line.split(' | '));
  const checkers = readdirSync(import.meta.dirname).filter(name => name.endsWith('.mjs') && !name.endsWith('.test.mjs'));
  const unlisted = checkers.filter(name => !rows.some(cells => cells[1]?.includes('scripts/' + name) && cells[2]?.replace(/\W/g, '')));
  assert.deepEqual(unlisted, []);
});

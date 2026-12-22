import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { versioned } from '../tools/version.js';

test('index.html punta alla versione attuale dei file (altrimenti: npm run version)', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.equal(html, versioned(html));
});

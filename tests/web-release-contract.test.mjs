import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {config} from '../web/config.js';
import {validateConfig} from '../web/api.js';
const read = p => readFile(p, 'utf8');

test('web portal, PWA and package version are V033', async () => {
  const html = await read('web/index.html');
  const manifest = JSON.parse(await read('web/manifest.webmanifest'));
  const pkg = JSON.parse(await read('web/package.json'));
  assert.match(html, /SW FAMILY V033/);
  assert.match(html, /SW FAMILY · V033/);
  assert.equal(JSON.parse(await read('package.json')).version, pkg.version);
  assert.match(html, /id="database-check"/);
  assert.match(manifest.description, /V033/);
  assert.equal(pkg.version, '0.33.0');
});

test('web portal uses only the configured public Supabase key', () => {
  assert.deepEqual(validateConfig(config), config);
  assert.match(config.key, /^sb_publishable_[A-Za-z0-9_-]+$/);
  assert.doesNotMatch(config.key, /sb_secret_|service_role/i);
});

test('Pages workflow deploys the web folder only', async () => {
  const y = await read('.github/workflows/deploy-pages.yml');
  assert.match(y, /pages:\s*write/);
  assert.match(y, /id-token:\s*write/);
  assert.match(y, /actions\/upload-pages-artifact/);
  assert.match(y, /path:\s*\.?\/?web\b/);
  assert.match(y, /actions\/deploy-pages/);
});

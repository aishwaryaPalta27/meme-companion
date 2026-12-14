'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const data = fs.mkdtempSync(path.join(os.tmpdir(), 'meme-companion-test-'));
process.env.MEME_COMPANION_HOME = data;
const store = require('../src/storage');
const { imageEscape } = require('../src/terminal');
const cli = path.resolve(__dirname, '../bin/meme-companion.js');
test.after(() => fs.rmSync(data, { recursive: true, force: true }));
test('imports a GIF locally and rejects an HTML masquerading as a GIF', () => {
  const gif = Buffer.from('R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==', 'base64');
  const source = path.join(data, 'source.gif'); fs.writeFileSync(source, gif);
  store.importGif('idle', source); assert.equal(store.assetFor('idle').width, 1);
  assert.match(imageEscape(source), /^\x1b\]1337;File=inline=1;/);
  fs.writeFileSync(path.join(data, 'bad.gif'), '<html>not a gif</html>');
  assert.throws(() => store.importGif('idle', path.join(data, 'bad.gif')));
});
test('hook command safely consumes JSON and returns valid nonblocking output', () => {
  const input = { hook_event_name: 'UserPromptSubmit', cwd: '/test', session_id: 'sensitive', prompt: 'never persist this prompt' };
  const run = spawnSync(process.execPath, [cli, 'hook', 'codex'], { input: JSON.stringify(input), encoding: 'utf8', env: process.env });
  assert.equal(run.status, 0); assert.deepEqual(JSON.parse(run.stdout), {});
  const events = store.readEvents(); assert.equal(events.at(-1).scenario, 'working');
  assert.equal(JSON.stringify(events).includes('never persist'), false);
});
test('malformed hook input is harmless to the coding agent', () => {
  const run = spawnSync(process.execPath, [cli, 'hook', 'codex'], { input: 'broken', encoding: 'utf8', env: process.env });
  assert.equal(run.status, 0); assert.equal(run.stdout.trim(), '{}'); assert.equal(run.stderr, '');
});
test('a truncated event file does not break the event reader', () => {
  fs.writeFileSync(path.join(data, 'events', '123-abcd.json'), '{'); assert.doesNotThrow(() => store.readEvents());
});
test('redirected terminal output never includes image escape sequences', () => {
  const run = spawnSync(process.execPath, [cli, 'show', 'idle', '--protocol', 'iterm2'], { encoding: 'utf8', env: process.env });
  assert.equal(run.status, 0); assert.equal(run.stdout.includes('\x1b'), false);
});

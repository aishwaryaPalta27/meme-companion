'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { ReactionEngine, normalizeHook, checkResult, classifyResponse } = require('../src/core');
const { mergeHooks, commandQuote } = require('../src/setup');
const { inside, supportsImages } = require('../src/terminal');
const NOW = 100000;
let counter = 0;
const event = (scenario, session = 'a', time = NOW) => ({ schema: 1, id: 'e' + counter++, scenario, session, provider: 'codex', time, cwd: '/project' });
test('finishing one session preserves the other working session', () => {
  const engine = new ReactionEngine({ reactionMs: 100 });
  engine.ingest(event('working', 'a'), NOW); engine.ingest(event('working', 'b'), NOW);
  engine.ingest(event('finished', 'a', NOW + 10), NOW + 10);
  assert.equal(engine.state(NOW + 20).scenario, 'finished');
  assert.equal(engine.state(NOW + 200).scenario, 'working');
  assert.equal(engine.state(NOW + 200).activeCount, 1);
});
test('activity does not reset the long wait timer', () => {
  const e = new ReactionEngine({ longWaitMs: 1000 }); e.ingest(event('working'), NOW);
  e.ingest(event('activity', 'a', NOW + 900), NOW + 900);
  assert.equal(e.state(NOW + 1100).scenario, 'waiting');
});
test('a crashed session expires rather than waiting forever', () => {
  const e = new ReactionEngine({ staleMs: 1000 }); e.ingest(event('working'), NOW);
  assert.equal(e.state(NOW + 1001).scenario, 'idle');
});
test('failed test remains visible when a response immediately finishes', () => {
  const e = new ReactionEngine(); e.ingest(event('failed'), NOW);
  e.ingest(event('finished', 'a', NOW + 10), NOW + 10);
  assert.equal(e.state(NOW + 20).scenario, 'failed');
  assert.equal(e.state(NOW + 8000).scenario, 'idle');
});
test('interrupt ends only its session and briefly shows the interrupt meme', () => {
  const e = new ReactionEngine(); e.ingest(event('working'), NOW); e.ingest(event('interrupted', 'a', NOW + 1), NOW + 1);
  assert.equal(e.state(NOW + 2).scenario, 'interrupted'); assert.equal(e.state(NOW + 8000).scenario, 'idle');
});
test('duplicate, stale, future, and out-of-order events cannot regress state', () => {
  const e = new ReactionEngine(); const finish = event('finished', 'a', NOW + 20);
  assert.equal(e.ingest(finish, NOW + 20), true); assert.equal(e.ingest(finish, NOW + 20), false);
  assert.equal(e.ingest(event('working'), NOW + 20), false);
  assert.equal(e.ingest(event('working', 'b', NOW + 10000), NOW), false);
  assert.equal(e.ingest(event('working', 'c', 0), 86400001), false);
});
test('terminal tool results require a known test command and explicit exit code', () => {
  assert.equal(checkResult({ cmd: 'go test ./...' }, { exit_code: 0 }), 'passed');
  assert.equal(checkResult({ command: 'npm test' }, '{"exit_code":1}'), 'failed');
  assert.equal(checkResult({ command: 'go build ./...' }, { exit_code: 0 }), null);
  for (const cmd of ['echo go test', 'go test ./...; true', 'go test ./... || true', 'git status', 'go test $(evil)'])
    assert.equal(checkResult({ cmd }, { exit_code: 0 }), null);
  assert.equal(checkResult({ cmd: 'go test ./...' }, { session_id: 123, exit_code: 0 }), null);
  assert.equal(checkResult({ cmd: 'go test ./...' }, 'all tests pass'), null);
});
test('response classification is optional and cannot invent test success', () => {
  assert.equal(classifyResponse('All tests pass!'), 'finished');
  assert.equal(classifyResponse('Which option would you prefer?'), 'question');
  assert.equal(classifyResponse('Here is code:\n```js\nquestion?\n```'), 'finished');
  const input = { hook_event_name: 'Stop', session_id: 'private-id', cwd: '/project', last_assistant_message: 'Would you like that?' };
  assert.equal(normalizeHook('codex', input, {}, NOW).scenario, 'question');
  assert.equal(normalizeHook('codex', input, { responseReactions: false }, NOW).scenario, 'finished');
});
test('persisted events exclude source text, tool output, and raw session IDs', () => {
  const e = normalizeHook('codex', { hook_event_name: 'PostToolUse', session_id: 'secret-session', cwd: '/project', tool_input: { cmd: 'go test ./...' }, tool_response: { exit_code: 0, output: 'PRIVATE OUTPUT' }, last_assistant_message: 'PRIVATE TEXT' }, {}, NOW);
  assert.equal(e.scenario, 'passed');
  const json = JSON.stringify(e); for (const secret of ['secret-session', 'PRIVATE', 'go test']) assert.equal(json.includes(secret), false);
});
test('permission review alone is not mislabelled as a user question', () => {
  assert.equal(normalizeHook('codex', { hook_event_name: 'PermissionRequest' }), null);
  assert.equal(normalizeHook('claude', { hook_event_name: 'Notification', notification_type: 'permission_prompt' }).scenario, 'question');
});
test('hook installation preserves unrelated settings and hooks and is reversible', () => {
  const original = { theme: 'pink', hooks: { Stop: [{ matcher: 'x', hooks: [{ type: 'command', command: 'existing' }] }], Custom: [{ hooks: [] }] } };
  const command = "node '/tmp/meme-companion.js' hook codex";
  const installed = mergeHooks(original, 'codex', command);
  assert.equal(installed.theme, 'pink'); assert.deepEqual(installed.hooks.Stop[0], original.hooks.Stop[0]);
  assert.deepEqual(mergeHooks(installed, 'codex', command), installed);
  assert.deepEqual(mergeHooks(installed, 'codex', command, true), original);
  assert.throws(() => mergeHooks({ hooks: { Stop: {} } }, 'codex', command));
});
test('workspace matching respects directory boundaries', () => {
  assert.equal(inside('/repo', '/repo/a'), true); assert.equal(inside('/repo', '/repo2/a'), false); assert.equal(inside('/repo', '/repo/../other'), false);
});
test('iTerm2 is the only automatically enabled animated terminal protocol', () => {
  assert.equal(supportsImages({ TERM_PROGRAM: 'iTerm.app' }), true);
  assert.equal(supportsImages({ TERM_PROGRAM: 'vscode' }), false);
});
test('hook command quoting handles spaces and quotes without shell expansion', () => {
  if (process.platform !== 'win32') assert.equal(commandQuote("/a b/it's $fine"), "'/a b/it'\\''s $fine'");
});

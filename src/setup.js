'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { atomicJson, home } = require('./storage');
const MARKER = 'meme-companion.js';
function commandQuote(value) {
  if (process.platform === 'win32') return '"' + value.replace(/"/g, '') + '"';
  return "'" + value.replace(/'/g, "'\\''") + "'";
}
function hookFile(provider) {
  if (provider === 'codex') return path.join(process.env.CODEX_HOME || path.join(os.homedir(), '.codex'), 'hooks.json');
  if (provider === 'claude') return path.join(process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude'), 'settings.json');
  throw new Error('Provider must be codex or claude. OpenCode uses the documented event bridge.');
}
function readDocument(file) {
  if (!fs.existsSync(file)) return {};
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Settings must be a JSON object.');
  if (data.hooks !== undefined && (!data.hooks || typeof data.hooks !== 'object' || Array.isArray(data.hooks))) throw new Error('hooks must be an object.');
  return data;
}
function ownHook(hook) { return hook?.type === 'command' && typeof hook.command === 'string' && hook.command.includes(MARKER) && / hook (codex|claude)(?: |$)/.test(hook.command); }
function mergeHooks(data, provider, command, remove = false) {
  data = structuredClone(data); data.hooks ||= {};
  for (const [name, groups] of Object.entries(data.hooks)) {
    if (!Array.isArray(groups)) throw new Error('Invalid hook event: ' + name);
    data.hooks[name] = groups.flatMap(group => {
      if (!Array.isArray(group.hooks) || !group.hooks.some(ownHook)) return [group];
      const handlers = group.hooks.filter(h => !ownHook(h));
      return handlers.length ? [{ ...group, hooks: handlers }] : [];
    });
    if (!data.hooks[name].length) delete data.hooks[name];
  }
  if (!remove) {
    const events = ['SessionStart', 'UserPromptSubmit', 'PreToolUse', 'PostToolUse', 'Stop', 'SessionEnd'];
    if (provider === 'codex') events.push('Interrupt');
    else events.push('Notification', 'StopFailure');
    for (const event of events) {
      const group = { hooks: [{ type: 'command', command, timeout: 3 }] };
      if (event === 'Notification') group.matcher = 'permission_prompt|elicitation_dialog';
      (data.hooks[event] ||= []).push(group);
    }
  }
  if (!Object.keys(data.hooks).length) delete data.hooks;
  return data;
}
function configure(provider, remove = false) {
  const file = hookFile(provider);
  const cli = path.resolve(__dirname, '..', 'bin', 'meme-companion.js');
  const command = `${commandQuote(process.execPath)} ${commandQuote(cli)} hook ${provider} --home ${commandQuote(home())}`;
  const before = readDocument(file), after = mergeHooks(before, provider, command, remove);
  if (JSON.stringify(before) === JSON.stringify(after)) return { file, changed: false };
  let backup;
  if (fs.existsSync(file)) {
    backup = file + '.meme-companion-' + Date.now() + '.bak';
    fs.copyFileSync(file, backup); fs.chmodSync(backup, 0o600);
  }
  atomicJson(file, after);
  return { file, backup, changed: true };
}
module.exports = { configure, mergeHooks, ownHook, commandQuote };

#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const args = process.argv.slice(2);
function option(name) { const i = args.indexOf('--' + name); return i === -1 ? undefined : args[i + 1]; }
if (option('home')) process.env.MEME_COMPANION_HOME = option('home');
const store = require('../src/storage');
const core = require('../src/core');
const terminal = require('../src/terminal');
const { configure } = require('../src/setup');

async function main() {
  const [command, first, second] = args;
  switch (command) {
    case 'hook': {
      // Never interrupt the coding agent if the visual companion is unavailable.
      try {
        let body = '';
        for await (const chunk of process.stdin) {
          body += chunk;
          if (Buffer.byteLength(body) > 4 * 1024 * 1024) throw new Error('Hook payload too large');
        }
        const event = core.normalizeHook(first, JSON.parse(body), store.readConfig());
        if (event) store.writeEvent(event);
      } catch { /* observational hook: fail open, never print payloads */ }
      process.stdout.write('{}\n');
      break;
    }
    case 'import': console.log(store.importGif(first, second)); break;
    case 'emit': {
      if (!core.EVENTS.has(first)) throw new Error('Unknown event. Run scenarios to list reactions.');
      const event = { schema: 1, id: crypto.randomUUID(), provider: option('provider') || 'manual',
        session: option('session') || 'manual', scenario: first, time: Date.now(), cwd: path.resolve(option('cwd') || process.cwd()) };
      if (!core.validEvent(event)) throw new Error('Invalid provider or event.');
      store.writeEvent(event); console.log('Emitted ' + first); break;
    }
    case 'show': {
      if (!Object.hasOwn(core.SCENARIOS, first)) throw new Error('Unknown scenario.');
      const protocol = option('protocol');
      const image = process.stdout.isTTY && (protocol === 'iterm2' || (protocol !== 'text' && terminal.supportsImages()));
      process.stdout.write(terminal.render({ scenario: first }, { image, width: option('width') })); break;
    }
    case 'watch': terminal.watch({ protocol: option('protocol'), width: option('width'), cwd: option('cwd') }); break;
    case 'setup':
    case 'uninstall-hooks': {
      const result = configure(first, command === 'uninstall-hooks'); console.log(JSON.stringify(result, null, 2));
      if (command === 'setup' && first === 'codex') console.log('Codex requires review of new hooks. Open /hooks in Codex and trust the Meme Companion entries. This installer does not modify hook trust.');
      if (command === 'setup') console.log('Restart the affected agent session to pick up configuration changes.');
      break;
    }
    case 'doctor': {
      console.log('Data directory: ' + store.home());
      console.log('Terminal animation: ' + (terminal.supportsImages() ? 'iTerm2 detected' : 'text fallback; animated GIFs supported in iTerm2'));
      for (const scenario of Object.keys(core.SCENARIOS)) console.log(scenario + ': ' + (store.assetFor(scenario) ? 'GIF ready' : 'no GIF imported'));
      break;
    }
    case 'scenarios': console.log(core.SCENARIOS); break;
    case 'response-reactions': {
      if (!['on', 'off'].includes(first)) throw new Error('Use on or off.');
      const config = store.readConfig(); config.responseReactions = first === 'on'; store.writeConfig(config); break;
    }
    default:
      console.log(`Meme Companion\n\n  import <scenario> <local.gif>\n  show <scenario> [--protocol iterm2|text]\n  watch [--cwd /project] [--protocol iterm2|text]\n  setup codex|claude\n  uninstall-hooks codex|claude\n  emit <scenario> [--provider codex|claude|opencode|manual] [--session ID] [--cwd /project]\n  response-reactions on|off\n  scenarios\n  doctor\n\nCustom data directory: --home /directory or MEME_COMPANION_HOME.\nNo network requests. GIF files are imported locally.`);
  }
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });

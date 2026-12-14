'use strict';
const fs = require('node:fs');
const { SCENARIOS, ReactionEngine } = require('./core');
const { readEvents, assetFor } = require('./storage');
function supportsImages(env = process.env) {
  return env.TERM_PROGRAM === 'iTerm.app' || Boolean(env.ITERM_SESSION_ID);
}
function imageEscape(file, width = 24) {
  // File name is deliberately omitted. The payload is locally imported GIF bytes.
  return `\x1b]1337;File=inline=1;width=${Math.max(4, Math.min(80, Number(width) || 24))};preserveAspectRatio=1:` + fs.readFileSync(file).toString('base64') + '\x07';
}
function render(state, { image = supportsImages(), width = 24 } = {}) {
  const name = SCENARIOS[state.scenario] || state.scenario;
  const asset = assetFor(state.scenario);
  const label = `Meme Companion | ${name}${state.inferred ? ' (inferred)' : ''}\n`;
  return label + (image && asset ? imageEscape(asset.file, width) + '\n' : `[ ${state.scenario} ]\n${asset ? 'Animated GIF available in iTerm2.' : 'Import a GIF for this scenario.'}\n`);
}
function watch({ protocol, width, cwd } = {}) {
  if (!process.stdout.isTTY) throw new Error('watch needs an interactive terminal; use show for a one-off display.');
  const path = require('node:path');
  const engine = new ReactionEngine(); let last = '';
  const image = protocol === 'iterm2' || (protocol !== 'text' && supportsImages());
  const tick = () => {
    for (const event of readEvents()) {
      if (cwd && (!event.cwd || !inside(path.resolve(cwd), path.resolve(event.cwd)))) continue;
      engine.ingest(event);
    }
    const state = engine.state(); const key = state.scenario + ':' + Boolean(state.inferred);
    if (key === last) return;
    last = key;
    process.stdout.write('\x1b[H\x1b[2J' + render(state, { image, width }) + '\nCtrl+C to close.\n');
  };
  process.stdout.write('\x1b[?1049h\x1b[?25l');
  const timer = setInterval(tick, 500);
  const cleanup = () => { clearInterval(timer); process.stdout.write('\x1b[?25h\x1b[?1049l'); process.exit(0); };
  process.once('SIGINT', cleanup); process.once('SIGTERM', cleanup);
  process.once('exit', () => process.stdout.write('\x1b[?25h\x1b[?1049l'));
  try { tick(); } catch (error) { clearInterval(timer); throw error; }
}
function inside(root, target) {
  const path = require('node:path'); const rel = path.relative(root, target);
  return rel === '' || (!rel.startsWith('..' + path.sep) && rel !== '..' && !path.isAbsolute(rel));
}
module.exports = { supportsImages, imageEscape, render, watch, inside };

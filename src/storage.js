'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { SCENARIOS } = require('./core');
const home = () => path.resolve(process.env.MEME_COMPANION_HOME || path.join(os.homedir(), '.meme-companion'));
function ensure() {
  fs.mkdirSync(path.join(home(), 'events'), { recursive: true, mode: 0o700 });
  fs.mkdirSync(path.join(home(), 'library'), { recursive: true, mode: 0o700 });
}
function atomicJson(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  const temp = file + '.' + crypto.randomUUID() + '.tmp';
  fs.writeFileSync(temp, JSON.stringify(data, null, 2) + '\n', { mode: 0o600 });
  fs.renameSync(temp, file);
}
function readConfig() {
  try { return JSON.parse(fs.readFileSync(path.join(home(), 'config.json'), 'utf8')); }
  catch { return { responseReactions: true, assets: {} }; }
}
function writeConfig(data) { atomicJson(path.join(home(), 'config.json'), data); }
function writeEvent(event) {
  ensure();
  atomicJson(path.join(home(), 'events', event.time + '-' + crypto.randomUUID() + '.json'), event);
  const dir = path.join(home(), 'events');
  const names = fs.readdirSync(dir).filter(n => /^\d+-[\da-f-]+\.json$/.test(n)).sort();
  for (const name of names.slice(0, Math.max(0, names.length - 512))) {
    try { fs.unlinkSync(path.join(dir, name)); } catch { /* another process pruned it */ }
  }
}
function readEvents() {
  ensure();
  return fs.readdirSync(path.join(home(), 'events')).filter(n => /^\d+-[\da-f-]+\.json$/.test(n)).sort().slice(-512).flatMap(n => {
    try {
      const file = path.join(home(), 'events', n);
      if (fs.statSync(file).size > 8192) return [];
      return [JSON.parse(fs.readFileSync(file, 'utf8'))];
    } catch { return []; }
  });
}
function gifInfo(file) {
  const stat = fs.statSync(file);
  if (!stat.isFile() || stat.size > 15 * 1024 * 1024) throw new Error('Choose a GIF under 15 MiB.');
  const header = Buffer.alloc(10); const fd = fs.openSync(file, 'r');
  try { fs.readSync(fd, header, 0, 10, 0); } finally { fs.closeSync(fd); }
  if (!['GIF87a', 'GIF89a'].includes(header.toString('ascii', 0, 6))) throw new Error('This file is not a GIF.');
  const width = header.readUInt16LE(6), height = header.readUInt16LE(8);
  if (!width || !height || width > 4096 || height > 4096) throw new Error('GIF dimensions must be between 1 and 4096 pixels.');
  return { width, height, bytes: stat.size };
}
function importGif(scenario, file) {
  if (!Object.hasOwn(SCENARIOS, scenario)) throw new Error('Unknown scenario: ' + scenario);
  const source = path.resolve(file); gifInfo(source); ensure();
  const target = path.join(home(), 'library', scenario + '.gif');
  if (source !== target) fs.copyFileSync(source, target);
  const config = readConfig(); config.assets ||= {}; config.assets[scenario] = target; writeConfig(config);
  return target;
}
function assetFor(scenario) {
  const config = readConfig(); const file = config.assets?.[scenario];
  if (!file || typeof file !== 'string') return null;
  try { return { file: path.resolve(file), ...gifInfo(path.resolve(file)) }; } catch { return null; }
}
module.exports = { home, ensure, atomicJson, readConfig, writeConfig, writeEvent, readEvents, gifInfo, importGif, assetFor };

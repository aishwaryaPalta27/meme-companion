'use strict';
const crypto = require('node:crypto');

const SCENARIOS = Object.freeze({
  idle: 'Dancing Toothless', working: 'Let him cook', waiting: 'Mr Bean waiting',
  finished: 'Pedro celebration', passed: 'Party Parrot', failed: 'This is fine',
  question: 'Confused Travolta', interrupted: 'Homer in the bushes', explaining: 'Calculating meme'
});
const EVENTS = new Set(['idle', 'working', 'activity', 'finished', 'passed', 'failed', 'question', 'interrupted', 'explaining', 'ended']);
const TERMINAL = new Set(['finished', 'question', 'explaining', 'interrupted', 'ended']);

function classifyResponse(text) {
  if (typeof text !== 'string') return 'finished';
  const plain = text.replace(/```[\s\S]*?```/g, '').trim();
  const last = plain.split(/\n\s*\n/).at(-1) || '';
  if (last.length < 1000 && /\?\s*[*_]*$/.test(last)) return 'question';
  const concepts = plain.match(/\b(architecture|concurrency|atomic|transaction|idempotenc\w*|complexity|trade.?off|algorithm|invariant|deadlock)\b/gi) || [];
  return plain.length > 600 && new Set(concepts.map(x => x.toLowerCase())).size >= 2 ? 'explaining' : 'finished';
}

function checkResult(input, response) {
  const cmd = input?.cmd ?? input?.command;
  if (typeof cmd !== 'string' || /[;&|`\n]|\$\(/.test(cmd)) return null;
  const test = /^(?:go test\b|(?:npm|pnpm|yarn) (?:run )?test\b|pytest\b|python[\d.]* -m pytest\b|cargo test\b|npx (?:vitest run|jest)\b)/.test(cmd.trim());
  const build = /^(?:go build\b|cargo build\b|(?:npm|pnpm|yarn) (?:run )?build\b)/.test(cmd.trim());
  if (!test && !build) return null;
  if (typeof response === 'string') {
    try { response = JSON.parse(response); } catch { return null; }
  }
  if (!response || typeof response !== 'object' || response.session_id) return null;
  const exit = response.exit_code ?? response.exitCode;
  if (!Number.isInteger(exit)) return null;
  if (exit !== 0) return 'failed';
  return test ? 'passed' : null;
}

function normalizeHook(provider, input, config = {}, now = Date.now()) {
  if (!['codex', 'claude'].includes(provider) || !input || typeof input !== 'object') return null;
  const name = input.hook_event_name;
  let scenario;
  let inferred = false;
  if (name === 'UserPromptSubmit') scenario = 'working';
  else if (name === 'SessionStart') scenario = 'idle';
  else if (name === 'SessionEnd') scenario = 'ended';
  else if (name === 'Interrupt') scenario = 'interrupted';
  else if (name === 'StopFailure') scenario = 'failed';
  else if (name === 'Stop') {
    scenario = config.responseReactions === false ? 'finished' : classifyResponse(input.last_assistant_message);
    inferred = scenario !== 'finished';
  } else if (name === 'Notification' && ['permission_prompt', 'elicitation_dialog'].includes(input.notification_type)) scenario = 'question';
  else if (name === 'PreToolUse') scenario = 'activity';
  else if (name === 'PostToolUse') scenario = checkResult(input.tool_input, input.tool_response) || 'activity';
  else return null;
  const raw = String(input.session_id ?? input.thread_id ?? input.conversation_id ?? input.cwd ?? 'default');
  return {
    schema: 1, id: crypto.randomUUID(), provider,
    session: crypto.createHash('sha256').update(provider + ':' + raw).digest('hex').slice(0, 24),
    scenario, inferred, time: now,
    cwd: typeof input.cwd === 'string' ? input.cwd : '',
    // StopFailure is terminal; ordinary failed tests may be followed by more work.
    terminal: name === 'StopFailure'
  };
}

function validEvent(e, now = Date.now()) {
  return e && e.schema === 1 && typeof e.id === 'string' && e.id.length <= 100 &&
    typeof e.session === 'string' && e.session.length <= 200 &&
    ['codex', 'claude', 'opencode', 'manual', 'vscode'].includes(e.provider) && EVENTS.has(e.scenario) &&
    typeof e.cwd === 'string' && Number.isFinite(e.time) && e.time <= now + 5000 && now - e.time < 86400000;
}

class ReactionEngine {
  constructor({ longWaitMs = 60000, reactionMs = 7000, staleMs = 600000 } = {}) {
    this.longWaitMs = longWaitMs; this.reactionMs = reactionMs; this.staleMs = staleMs;
    this.sessions = new Map(); this.seen = new Set(); this.reaction = null;
  }
  ingest(e, now = Date.now()) {
    if (!validEvent(e, now) || this.seen.has(e.id)) return false;
    this.seen.add(e.id);
    if (this.seen.size > 2048) this.seen.delete(this.seen.values().next().value);
    const key = e.provider + ':' + e.session;
    const previous = this.sessions.get(key);
    if (previous && previous.time > e.time) return false;
    const active = ['working', 'activity', 'passed', 'failed'].includes(e.scenario) && !e.terminal;
    this.sessions.set(key, { ...e, active, started: active && previous?.active ? previous.started : e.time });
    if (this.sessions.size > 256) this.sessions.delete(this.sessions.keys().next().value);
    if (!['working', 'activity', 'idle', 'ended'].includes(e.scenario) && now - e.time < this.reactionMs) {
      const checkStillVisible = this.reaction && this.reaction.until > now &&
        this.reaction.key === key && ['passed', 'failed'].includes(this.reaction.scenario) &&
        ['finished', 'explaining'].includes(e.scenario);
      if (!checkStillVisible) this.reaction = { ...e, key, until: e.time + this.reactionMs };
    }
    return true;
  }
  preview(scenario, now = Date.now()) {
    if (!Object.hasOwn(SCENARIOS, scenario)) return;
    this.reaction = { scenario, provider: 'manual', inferred: false, until: now + this.reactionMs };
  }
  state(now = Date.now()) {
    const active = [...this.sessions.values()].filter(s => s.active && now - s.time < this.staleMs);
    if (this.reaction?.until > now) return { ...this.reaction, activeCount: active.length };
    const oldest = active.sort((a, b) => a.started - b.started)[0];
    return oldest
      ? { scenario: now - oldest.started >= this.longWaitMs ? 'waiting' : 'working', provider: oldest.provider, activeCount: active.length }
      : { scenario: 'idle', provider: '', activeCount: 0 };
  }
}
module.exports = { SCENARIOS, EVENTS, TERMINAL, classifyResponse, checkResult, normalizeHook, validEvent, ReactionEngine };

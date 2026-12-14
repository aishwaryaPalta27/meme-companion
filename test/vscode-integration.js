'use strict';
const vscode = require('vscode');
const assert = require('node:assert/strict');
const fs = require('node:fs');
exports.run = async function () {
  const ext = vscode.extensions.getExtension('aishwaryapalta27.meme-companion');
  assert.ok(ext, 'Extension registered');
  const api = await ext.activate();
  const document = await vscode.workspace.openTextDocument({ content: 'function demo() {\n  return "Meme Companion";\n}\n', language: 'javascript' });
  await vscode.window.showTextDocument(document);
  for (const scenario of ['idle', 'working', 'waiting', 'finished', 'passed', 'failed', 'question', 'interrupted', 'explaining']) {
    await vscode.commands.executeCommand('memeCompanion.preview', scenario);
    assert.equal(api.state().scenario, scenario);
  }
  await vscode.commands.executeCommand('memeCompanion.toggle');
  await vscode.commands.executeCommand('memeCompanion.toggle');
  await vscode.commands.executeCommand('memeCompanion.preview', 'idle');
  if (process.env.MEME_COMPANION_TEST_RESULT) fs.writeFileSync(process.env.MEME_COMPANION_TEST_RESULT, JSON.stringify({ passed: true, scenarios: 9, version: vscode.version }));
};

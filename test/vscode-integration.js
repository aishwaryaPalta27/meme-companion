'use strict';
const vscode = require('vscode');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { SCENARIOS } = require('../src/core');
async function until(check) {
  for (let i = 0; i < 100; i++) { if (check()) return; await new Promise(resolve => setTimeout(resolve, 50)); }
  assert.ok(check(), 'Expected renderer state within five seconds');
}
exports.run = async function () {
  const ext = vscode.extensions.getExtension('aishwaryapalta27.meme-companion');
  assert.ok(ext, 'Extension registered');
  const api = await ext.activate();
  const config = vscode.workspace.getConfiguration('memeCompanion');
  assert.equal(config.inspect('display').defaultValue, 'editor', 'Floating remains the default');
  await vscode.commands.executeCommand('memeCompanion.chooseDisplay', 'editor');
  const document = await vscode.workspace.openTextDocument({ content: 'function demo() {\n  return "Meme Companion";\n}\n', language: 'javascript' });
  await vscode.window.showTextDocument(document);
  for (const display of ['editor', 'sidebar']) {
    await vscode.commands.executeCommand('memeCompanion.chooseDisplay', display);
    for (const [scenario, label] of Object.entries(SCENARIOS)) {
      await vscode.commands.executeCommand('memeCompanion.preview', scenario);
      assert.equal(api.state().scenario, scenario);
      await until(() => display === 'editor' ? api.viewState().editorDecorated : Boolean(api.viewState().sidebarHtml?.includes(label)));
      if (display === 'sidebar') {
        assert.equal(api.viewState().editorDecorated, false, 'Sidebar mode removes the editor overlay');
        assert.ok(api.viewState().sidebarHtml.includes('<img '), 'Imported GIF is available to the sidebar');
      }
    }
  }
  await vscode.commands.executeCommand('workbench.action.revertAndCloseActiveEditor');
  await vscode.commands.executeCommand('memeCompanion.preview', 'idle');
  assert.equal(vscode.window.visibleTextEditors.length, 0);
  assert.ok(api.viewState().sidebarHtml.includes('<img '), 'Sidebar works without an open code file');
  await vscode.commands.executeCommand('memeCompanion.toggle');
  assert.ok(!api.viewState().sidebarHtml.includes('<img '), 'Hide stops rendering the sidebar image');
  await vscode.commands.executeCommand('memeCompanion.toggle');
  assert.ok(api.viewState().sidebarHtml.includes('<img '));
  await vscode.window.showTextDocument(await vscode.workspace.openTextDocument({ content: '// Floating view restored\n', language: 'javascript' }));
  await vscode.commands.executeCommand('memeCompanion.chooseDisplay', 'editor');
  await vscode.commands.executeCommand('memeCompanion.preview', 'idle');
  await until(() => api.viewState().editorDecorated);
  if (process.env.MEME_COMPANION_TEST_RESULT) fs.writeFileSync(process.env.MEME_COMPANION_TEST_RESULT, JSON.stringify({ passed: true, scenarios: 9, displays: 2, sidebarWithoutEditor: true, version: vscode.version }));
};

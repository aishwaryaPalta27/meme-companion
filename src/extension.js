'use strict';
const vscode = require('vscode');
const fs = require('node:fs');
const path = require('node:path');
const { SCENARIOS, ReactionEngine } = require('./core');
const { ensure, home, atomicJson, readEvents, assetFor, importGif } = require('./storage');
const { inside } = require('./terminal');

function activate(context) {
  ensure();
  const config = () => vscode.workspace.getConfiguration('memeCompanion');
  const engine = new ReactionEngine();
  let enabled = context.globalState.get('enabled', true), decoration, decoratedEditor, decorationKey = '', lastEditor;
  const status = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 20);
  status.command = 'memeCompanion.toggle';
  const output = vscode.window.createOutputChannel('Meme Companion');
  const realEditor = editor => editor && !['output', 'debug', 'vscode-scm', 'comment'].includes(editor.document.uri.scheme);
  const pickEditor = () => realEditor(vscode.window.activeTextEditor) ? vscode.window.activeTextEditor
    : vscode.window.visibleTextEditors.includes(lastEditor) ? lastEditor : vscode.window.visibleTextEditors.find(realEditor);
  const canonical = p => { try { return fs.realpathSync(p); } catch { return path.resolve(p); } };
  const relevant = event => !config().get('workspaceOnly', true) ||
    (event.cwd && (vscode.workspace.workspaceFolders || []).some(folder => folder.uri.scheme === 'file' && inside(canonical(folder.uri.fsPath), canonical(event.cwd))));
  function clear() { if (decoration) decoration.dispose(); decoration = undefined; decoratedEditor = undefined; decorationKey = ''; }
  function poll() {
    for (const event of readEvents()) if (relevant(event)) engine.ingest(event);
  }
  function refresh() {
    engine.longWaitMs = config().get('longWaitSeconds', 60) * 1000;
    engine.reactionMs = config().get('reactionSeconds', 7) * 1000;
    const state = engine.state(); const editor = pickEditor();
    status.text = enabled ? '$(smiley) ' + SCENARIOS[state.scenario] : '$(smiley) Memes hidden';
    status.tooltip = `${state.activeCount} active sessions${state.inferred ? ' · inferred from response' : ''}. Click to show/hide. Preview reactions from the Command Palette.`;
    status.show();
    if (!enabled || !editor) { clear(); return; }
    lastEditor = editor;
    const asset = assetFor(state.scenario);
    const height = Math.max(40, Math.min(260, config().get('height', 110)));
    const opacity = Math.max(0.2, Math.min(1, config().get('opacity', 0.9)));
    const range = editor.visibleRanges[0];
    let position = config().get('position') === 'top' && range ? range.start : editor.selection.active;
    if (range && !range.contains(position)) position = range.start;
    const above = range && position.line > (range.start.line + range.end.line) / 2;
    const key = [state.scenario, asset?.file, height, opacity, above, state.inferred].join('|');
    if (key !== decorationKey || !decoration) {
      clear();
      const before = asset ? {
        contentIconPath: vscode.Uri.file(asset.file),
        width: asset.width + 'px', height: asset.height + 'px',
        // Chromium renders content:url() at intrinsic size. Scale the whole
        // pseudo-element; width/height alone do not resize the GIF reliably.
        textDecoration: `none; position:absolute; z-index:10; pointer-events:none; margin-left:3ch; margin-top:${above ? -height : 8}px; transform:scale(${height / asset.height}); transform-origin:top left; opacity:${opacity};`
      } : { contentText: '  [' + SCENARIOS[state.scenario] + ': import GIF]', color: new vscode.ThemeColor('descriptionForeground') };
      decoration = vscode.window.createTextEditorDecorationType({ before, rangeBehavior: vscode.DecorationRangeBehavior.ClosedClosed });
      decorationKey = key;
      output.appendLine(`${state.scenario}${state.inferred ? ' (inferred)' : ''}: ${asset ? 'GIF' : 'missing asset'}`);
      atomicJson(path.join(context.globalStorageUri.fsPath, 'status.json'), { scenario: state.scenario, hasAsset: Boolean(asset), enabled, version: context.extension.packageJSON.version, time: Date.now() });
    }
    if (decoratedEditor && decoratedEditor !== editor) decoratedEditor.setDecorations(decoration, []);
    editor.setDecorations(decoration, [new vscode.Range(position, position)]); decoratedEditor = editor;
  }
  const safeRefresh = () => { try { refresh(); } catch (error) { output.appendLine('Refresh error: ' + error.message); } };
  const chooseScenario = async () => {
    const picked = await vscode.window.showQuickPick(Object.entries(SCENARIOS).map(([id, label]) => ({ label, description: id, id })), { placeHolder: 'Choose a meme reaction' });
    return picked?.id;
  };
  context.subscriptions.push(status, output,
    vscode.commands.registerCommand('memeCompanion.toggle', async () => { enabled = !enabled; await context.globalState.update('enabled', enabled); safeRefresh(); }),
    vscode.commands.registerCommand('memeCompanion.preview', async scenario => {
      scenario = typeof scenario === 'string' && Object.hasOwn(SCENARIOS, scenario) ? scenario : await chooseScenario();
      if (scenario) { enabled = true; engine.preview(scenario); safeRefresh(); }
    }),
    vscode.commands.registerCommand('memeCompanion.import', async () => {
      const scenario = await chooseScenario(); if (!scenario) return;
      const picked = await vscode.window.showOpenDialog({ canSelectMany: false, filters: { GIF: ['gif'] }, openLabel: 'Use this GIF' });
      if (!picked?.[0]) return;
      try { importGif(scenario, picked[0].fsPath); clear(); engine.preview(scenario); safeRefresh(); }
      catch (error) { vscode.window.showErrorMessage(error.message); }
    }),
    vscode.commands.registerCommand('memeCompanion.settings', () => vscode.commands.executeCommand('workbench.action.openSettings', '@ext:aishwaryapalta27.meme-companion')),
    vscode.window.registerUriHandler({ handleUri(uri) {
      if (uri.path === '/show') enabled = true;
      if (uri.path === '/preview') { const scenario = new URLSearchParams(uri.query).get('scenario'); if (Object.hasOwn(SCENARIOS, scenario)) engine.preview(scenario); }
      safeRefresh();
    } }),
    vscode.window.onDidChangeActiveTextEditor(safeRefresh),
    vscode.window.onDidChangeTextEditorSelection(safeRefresh),
    vscode.window.onDidChangeTextEditorVisibleRanges(safeRefresh),
    vscode.workspace.onDidChangeConfiguration(event => { if (event.affectsConfiguration('memeCompanion')) { clear(); safeRefresh(); } }),
    vscode.tasks.onDidEndTaskProcess(event => {
      const group = event.execution.task.group;
      if (!group || ![vscode.TaskGroup.Test.id, vscode.TaskGroup.Build.id].includes(group.id) || !Number.isInteger(event.exitCode)) return;
      if (event.exitCode !== 0) engine.preview('failed');
      else if (group.id === vscode.TaskGroup.Test.id) engine.preview('passed');
      safeRefresh();
    }),
    { dispose: clear });
  const timer = setInterval(() => { try { poll(); } catch (error) { output.appendLine(error.message); } safeRefresh(); }, 1000); context.subscriptions.push({ dispose: () => clearInterval(timer) });
  safeRefresh(); output.appendLine('Meme Companion ready. Editor-only; no desktop overlay or network access.');
  return { engine, refresh: safeRefresh, state: () => engine.state() };
}
module.exports = { activate };

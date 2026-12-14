'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { sidebarHtml } = require('../src/sidebar');
const base = { cspSource: 'https://*.vscode-cdn.net', imageUri: 'https://file.vscode-cdn.net/library/idle.gif', label: 'Dancing Toothless' };
test('sidebar escapes image attributes and labels and disallows scripts', () => {
  const html = sidebarHtml({ ...base, imageUri: base.imageUri + '" onerror="alert(1)', label: '</figcaption><script>alert(1)</script>' });
  assert.ok(html.includes('&quot; onerror=&quot;'));
  assert.ok(html.includes('&lt;script&gt;'));
  assert.ok(!html.includes('<script>'));
  assert.ok(html.includes("default-src 'none'"));
});
test('hiding the sidebar companion removes the image instead of only fading it', () => {
  const html = sidebarHtml({ ...base, enabled: false });
  assert.ok(!html.includes('<img '));
  assert.ok(!html.includes(base.imageUri));
  assert.ok(html.includes('Memes hidden'));
});
test('missing GIFs have an import instruction and inferred reactions are labelled', () => {
  const html = sidebarHtml({ ...base, imageUri: undefined, inferred: true });
  assert.ok(!html.includes('<img '));
  assert.ok(html.includes('Import GIF for a Scenario'));
  assert.ok(html.includes('· inferred'));
});

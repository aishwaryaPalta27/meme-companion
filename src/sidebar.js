'use strict';
function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function sidebarHtml({ cspSource, imageUri, label, inferred = false, enabled = true, height = 110, opacity = 0.9 }) {
  height = Number.isFinite(height) ? Math.max(40, Math.min(260, height)) : 110;
  opacity = Number.isFinite(opacity) ? Math.max(0.2, Math.min(1, opacity)) : 0.9;
  const caption = enabled ? label + (inferred ? ' · inferred' : '') : 'Memes hidden';
  const body = enabled && imageUri
    ? `<img src="${escapeHtml(imageUri)}" alt="${escapeHtml(label)}">`
    : `<p>${enabled ? 'Import a GIF using “Meme Companion: Import GIF for a Scenario”.' : 'Use “Meme Companion: Show / Hide” to resume.'}</p>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src ${escapeHtml(cspSource)}; style-src 'unsafe-inline';">
<title>Meme Companion</title><style>
*{box-sizing:border-box}html,body{height:100%;margin:0}body{padding:8px 12px;color:var(--vscode-foreground);background:var(--vscode-sideBar-background);font-family:var(--vscode-font-family);font-size:var(--vscode-font-size)}
figure{margin:0;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px}
.stage{display:flex;align-items:center;justify-content:center;min-height:0;max-height:calc(100% - 30px)}
img{display:block;height:${height}px;max-height:100%;max-width:100%;object-fit:contain;opacity:${opacity}}
figcaption{text-align:center;font-size:12px;line-height:1.4;flex-shrink:0}p{margin:0;text-align:center;line-height:1.5}
</style></head><body><figure><div class="stage">${body}</div><figcaption>${escapeHtml(caption)}</figcaption></figure></body></html>`;
}
module.exports = { sidebarHtml };

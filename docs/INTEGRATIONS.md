# Events, limitations, and privacy

```mermaid
flowchart LR
  A[Codex or Claude lifecycle hook] --> B[Local hook adapter]
  C[Other tool: emit command] --> B
  B --> D[Bounded local event directory]
  D --> E[Per-session reaction engine]
  E --> F[Selected VS Code display: editor or sidebar]
  E --> G[iTerm2 GIF or terminal text view]
```

No HTTP listener, remote image URL, transcript watcher, credential access, or
LLM call is involved. Hook input may contain sensitive text, so it is handled
in memory and discarded after optional classification. The spool retains at
most 512 small events. It contains a hashed session identifier, provider,
working directory, timestamp, scenario, and inference flag. Paths remain local.

`MEME_COMPANION_HOME` or CLI `--home` selects the data directory. Hooks generated
by setup pin that directory so all clients can share the same local bus. Config
and events are atomically replaced with owner-only permissions on POSIX.

## Stable bridge

Use `meme-companion emit` instead of writing spool files yourself. Available
events: `idle`, `working`, `activity`, `finished`, `passed`, `failed`, `question`,
`interrupted`, `explaining`, `ended`. `waiting` is derived from elapsed time.
Use one stable session ID per session and always supply its working directory.

`working` begins a turn; `activity` preserves its start time. Test-result events
leave that session active until a terminal event arrives. `finished`, `question`,
`explaining`, `interrupted`, and `ended` end that session's working state.
Reactions last seven seconds. Recent test results survive an immediately
following generic completion event. After a reaction, another active session
continues to show working/waiting; otherwise the view returns to idle.

Sessions without activity for ten minutes expire. This is a stale-state bound,
not detection that the process exited. Long tools without intermediate events
can outlive it. Events older than 24 hours and timestamps too far in the future
are rejected. Per-session out-of-order events and duplicate IDs are ignored.

## Codex

Registered: `SessionStart`, `UserPromptSubmit`, `PreToolUse`, `PostToolUse`,
`Stop`, `SessionEnd`, `Interrupt`. No approval decisions are returned. The hook
always exits successfully and returns `{}` even if the companion cannot write
its event file. New hook definitions require review through Codex `/hooks`.

`Stop` is a turn-stop signal; another hook could ask the agent to continue.
Subsequent prompt/tool events restore working state. This project does not
claim that a stop signal proves the user's goal is finished.

## Claude Code

Registered: common lifecycle/tool events, `Notification` for permission/input
notifications, and `StopFailure`. Claude interrupt notification coverage varies
by version; the companion does not infer an interrupt just from silence.

## Response inference

An ending question mark in the last non-code paragraph triggers `question`.
A long answer mentioning multiple technical concepts can trigger `explaining`.
These are heuristics and are marked inferred. They never trigger `passed`.

## Supported displays

- VS Code: active/last visible text editor, GIF decoration. The CSS positioning
  technique is experimental; it does not modify application files or inject a
  script into VS Code. No text editor means no floating picture. This is the
  default `memeCompanion.display = editor` mode.
- VS Code sidebar: optional `memeCompanion.display = sidebar`, rendered in the
  Explorer's Meme Companion Webview View. Works without a text editor, but is
  hidden when its view is hidden or collapsed. Local GIF access is restricted
  to the current asset's directory; webview scripts and network connections are
  disabled. The HTML updates only when the reaction or display settings change,
  so polling does not continuously restart animation. Both displays use the
  same reaction engine and GIF library.
- iTerm2: inline-image escape protocol in a dedicated watch pane; native GIF
  playback. No external converters are required.
- Other terminals: text fallback. Do not force an image protocol unless the
  terminal actually supports it.

## Verification

Unit tests cover concurrent sessions, stale and duplicate events, completion
versus check outcomes, local privacy, malformed input, workspace isolation,
hook preservation/removal, GIF validation, and redirected terminal output.
The Extension Development Host test activates the extension, previews all
nine scenarios in both displays, verifies switching removes the editor overlay,
and checks sidebar show/hide and operation without a code editor. Run it with
all nine GIFs imported into an isolated `MEME_COMPANION_HOME`. Visual animation and lifecycle hook
delivery are separate checks; a passing core test does not prove either.

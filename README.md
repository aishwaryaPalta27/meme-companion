# Meme Companion

Keep a tiny meme dancing in your code editor. Let it react when your coding
agent starts working, takes a while, finishes a response, or runs a test.

Runs locally, with no runtime dependencies, telemetry, cloud account, or model
calls. Bring your own GIFs. Code is MIT licensed; third-party artwork is not
bundled or covered by that license.

**Early preview (0.2.0).** The VS Code floating view uses experimental decoration
positioning. iTerm2 supports actual animated GIFs; other terminals get a readable
text display. This is not a desktop overlay.

## Install the terminal command

Requires Node.js 20+ and Git:

```sh
npm install -g git+https://github.com/aishwaryaPalta27/meme-companion.git
meme-companion doctor
```

Or use the source directly without a global installation:

```sh
git clone https://github.com/aishwaryaPalta27/meme-companion.git
cd meme-companion
node bin/meme-companion.js doctor
```

No install scripts run. No GIFs are automatically downloaded. To pin a version,
append a reviewed commit hash to the Git URL with `#<commit>`.

## Add your own memes

Import an actual local `.gif` file, not a GIF webpage:

```sh
meme-companion import idle ~/Downloads/toothless.gif
meme-companion import working ~/Downloads/let-him-cook.gif
meme-companion import finished ~/Downloads/pedro.gif
```

| Scenario | Suggested meme | Trigger |
| --- | --- | --- |
| `idle` | Dancing Toothless | Default companion |
| `working` | Let him cook | Prompt submitted or tool activity |
| `waiting` | Mr Bean waiting | Active session exceeds 60 seconds |
| `finished` | Pedro raccoon | Response ends; not proof of task success |
| `passed` | Party Parrot | Recognized test command exits with status 0 |
| `failed` | This is fine | Recognized build/test command fails |
| `question` | Confused Travolta | Question at the end of a response (inferred), or Claude input notification |
| `interrupted` | Homer in the bushes | Codex interrupt event |
| `explaining` | Math/calculating meme | Long technical explanation (inferred) |

See [visual source links](docs/ASSETS.md). GIFs are copied to
`~/.meme-companion/library`. Import each scenario separately. Missing assets
produce a text label, not a misleading substitute. Maximum file size: 15 MiB;
maximum dimensions: 4096 × 4096. Transparent GIFs blend best with your editor.

## VS Code

Build the local VSIX (Python 3 required only for packaging):

```sh
python3 scripts/package.py
code --install-extension dist/meme-companion-0.2.0.vsix
```

Open a code file. The GIF appears beside the cursor even when the sidebar is
closed. Commands in the Command Palette:

- **Meme Companion: Show / Hide** (also available from the status bar)
- **Meme Companion: Preview a Reaction**
- **Meme Companion: Import GIF for a Scenario**
- **Meme Companion: Choose Display**
- **Meme Companion: Settings**

### Choose your display

Run **Meme Companion: Choose Display**, or change **Meme Companion: Display**
in Settings. Each user can choose either mode:

| Display | Behavior |
| --- | --- |
| `editor` (default) | Floats beside the cursor in a visible text editor. Keeps working when the sidebar is hidden. |
| `sidebar` | Appears in a **Meme Companion** section under Explorer. Works without an open code file. Hiding or collapsing the view hides the GIF. |

The command saves a user preference, or updates the workspace preference if
that workspace already overrides it. Both modes share all nine reactions and
the same custom GIF library. Only the selected display renders the companion.
VS Code lets you resize and rearrange sidebar sections; the exact order and
height depend on your saved layout. Sidebar mode is not a whole-window overlay.
If its section is collapsed, click the **Meme Companion** heading to expand it.

Change height, opacity, reaction duration, and long-wait threshold in Settings.
The cursor/top position option applies to the floating mode. That mode stays
inside text editors, does not float over chat webviews or terminals, and hides
when no text editor is visible. Its GIF does not intercept clicks. Floating
positioning may change with VS Code updates. Sidebar mode uses the standard
Webview View API and runs no webview scripts.

By default, a VS Code window accepts only events whose working directory is
inside one of its open local workspace folders. Remote SSH/container event
transport is not implemented. Disable `memeCompanion.workspaceOnly` to see all
local sessions. Unrelated active sessions are tracked separately.

## Animated terminal view

In **iTerm2**, open a separate pane for the companion:

```sh
meme-companion watch --cwd /path/to/project
```

This uses iTerm2's inline-image protocol, which supports animated GIFs. The
agent runs in another pane; the companion never draws over its terminal UI.
Other terminals, including VS Code's integrated terminal, use text mode.
WezTerm, Kitty, tmux image passthrough, and sixel animation are not certified.
`--protocol iterm2` is an explicit override for a compatible terminal.

```sh
meme-companion show idle
meme-companion show finished --protocol text
```

Ctrl+C closes the watch view and restores the terminal cursor and screen.
Redirected output never contains an image escape sequence.

## Connect coding agents

```sh
meme-companion setup codex
meme-companion setup claude
```

The installer merges its own hooks, preserves unrelated configuration, and
backs up existing settings before changing them. Codex uses
`$CODEX_HOME/hooks.json` (normally `~/.codex/hooks.json`); Claude uses
`$CLAUDE_CONFIG_DIR/settings.json` (normally `~/.claude/settings.json`).

**Codex requires you to review and trust new hooks in `/hooks`.** This project
never changes trust records or bypasses that review. Restart the affected
agent session after setup. CLI and IDE event delivery must be verified on your
installed client; installing hooks does not establish that an already-running
IDE session has loaded them.

Hook handlers consume structured events and write only minimal local metadata.
They do not read transcripts, save response text, or affect agent approvals.
The installer deliberately does not register Codex `PermissionRequest`: that
event can occur before an automatic reviewer resolves a request, and is not
proof the user needs to answer.

Response-aware reactions use simple local rules. They are labelled **inferred**
in the UI and can be disabled:

```sh
meme-companion response-reactions off
```

Test/build outcomes require an explicit exit code and a recognized simple
command (`go test`, `pytest`, `npm test`, etc.). Compound shell commands and
unstructured results are ignored. A zero exit code means that command succeeded;
it does not establish coverage, the number of tests, or production readiness.
VS Code tasks grouped as Test/Build also provide exit-code reactions.

### OpenCode and other tools

There is a stable explicit local bridge; automatic OpenCode plugin installation
is not included in this release. An adapter for your installed OpenCode version
can invoke it on actual session lifecycle events:

```sh
meme-companion emit working --provider opencode --session session-123 --cwd /project
meme-companion emit finished --provider opencode --session session-123 --cwd /project
```

No agent needs to generate a meme choice or spend extra tokens. See
[integration details](docs/INTEGRATIONS.md) for the event contract.

## Uninstall

Remove the hooks **before** removing the command they call:

```sh
meme-companion uninstall-hooks codex
meme-companion uninstall-hooks claude
code --uninstall-extension aishwaryapalta27.meme-companion
npm uninstall -g meme-companion
```

Your imported GIFs stay in `~/.meme-companion`. Delete that directory manually
if you no longer want the library. Existing settings backups are retained.

## Development

```sh
npm test
python3 scripts/package.py
```

No dependency installation is needed to run the tests. Test the extension in an
isolated VS Code Extension Development Host using `test/vscode-integration.js`.
The core, local event transport, CLI, and editor rendering are separate modules.
See [architecture and privacy](docs/INTEGRATIONS.md).

## Acknowledgements

The editor-decoration approach was informed by
[Dancing Cat for Claude Code](https://github.com/Fateme-mokhtari/claude-dancing-cat).
The implementation here is independent and supports continuous playback and
multiple sessions. Terminal rendering follows the
[iTerm2 inline-image specification](https://iterm2.com/documentation-images.html).

Community project; not affiliated with OpenAI, Anthropic, Microsoft, or meme creators.

# AI DECK (`aideck`)

Scan your local Coding Agents (100% read-only, zero code uploaded) and unpack a cel-shaded anime SSR character card for your year in coding.

- **Website & Live Demo**: [https://aideck.rxliuli.com](https://aideck.rxliuli.com)
- **npm Package**: [https://www.npmjs.com/package/aideck](https://www.npmjs.com/package/aideck)

<p align="center">
  <img src="https://raw.githubusercontent.com/rxliuli/aideck/main/docs/screenshots/ssr-card.jpg" alt="AI DECK live cel-shaded SSR character card" width="48%" />
  <img src="https://raw.githubusercontent.com/rxliuli/aideck/main/docs/screenshots/share-modal.jpg" alt="AI DECK 16:9 share poster and link preview modal" width="48%" />
</p>

## Quick Start

```bash
npx -y aideck
```

The CLI opens your local preview page immediately and streams real-time scan progress as each local Coding Agent finishes. All parsing runs locally in memory—no source code, prompts, file paths, or repo names ever leave your machine.

### CLI Options

```bash
npx -y aideck --year 2026   # Target year (default: current year)
npx -y aideck --json        # Print anonymized summary JSON to stdout and exit
npx -y aideck --port 4319   # Custom local preview port
npx -y aideck --no-open     # Start local server without auto-opening browser
```

## Supported Local Coding Agents (macOS / Windows / Linux)

- **Antigravity** (`~/.gemini/antigravity{,-cli}/brain/*/transcript.jsonl`)
- **Claude Code** (`~/.claude/projects/**/*.jsonl`)
- **Codex CLI** (`~/.codex/sessions/**/*.jsonl`)
- **Cursor** (`state.vscdb`)
- **VS Code Copilot Chat** (`workspaceStorage/*/chatSessions/`)
- **Gemini CLI** (`~/.gemini/tmp/*/chats/*.json`)
- **OpenCode** (`opencode.db`)
- **Pi** (`~/.pi/agent/sessions/*/*.jsonl`)
- **Hermes** (`~/.hermes/state.db`)
- **Grok Bot** (`~/.grokbot/sessions/`)

## Model Families (SSR Characters)

Model families are cleanly separated from Coding Agent clients:
- **Claude** · **Gemini** · **GPT** · **Grok** · **DeepSeek** · **Qwen**

## Contributing — Add a Missing Coding Agent Harness

Using a Coding Agent harness that isn't detected yet (e.g. Windsurf, Cline, Roo Code, Aider, Zed AI, Trae, Kilo Code), or noticing a missing log path on Windows/Linux? **Pull requests are very welcome!**

1. Add a new read-only scanner module under [`packages/cli/src/scanners/`](packages/cli/src/scanners/) that yields anonymized `NormalizedTurnEvent` items (timestamps, model family, turn counts, tool-call counts, optional token totals—never prompts, code, or file paths).
2. Register the scanner in [`packages/cli/src/scanners/index.ts`](packages/cli/src/scanners/index.ts) and add its agent ID/label in [`packages/shared/src/types.ts`](packages/shared/src/types.ts) and [`packages/shared/src/models.ts`](packages/shared/src/models.ts).
3. Run `pnpm test && pnpm run typecheck && pnpm run build` and open a PR!

## Workspace Development

```bash
pnpm install
pnpm run build
pnpm test
pnpm run typecheck
pnpm run scan -- --no-open
```

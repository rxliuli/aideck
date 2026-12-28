# AI DECK (`aideck`)

Scan your local Coding Agents (100% read-only, zero code uploaded) and unpack a cel-shaded anime SSR card for your year in coding.

## Quick Start

```bash
npx -y aideck
```

### Supported Local Coding Agents (macOS / Windows / Linux)

- **Antigravity** (`~/.gemini/antigravity{,-cli}/brain/*/transcript.jsonl`)
- **Claude Code** (`~/.claude/projects/**/*.jsonl`)
- **Codex CLI** (`~/.codex/sessions/**/*.jsonl`)
- **Cursor** (`state.vscdb`)
- **VS Code Copilot Chat** (`workspaceStorage/*/chatSessions/`)
- **Gemini CLI** (`~/.gemini/tmp/*/chats/*.json`)
- **OpenCode** (`opencode.db`)
- **Pi** (`~/.pi/agent/sessions/*/*.jsonl`)
- **Hermes** (`~/.hermes/state.db`)

### Model Families (SSR Characters)

Model families are cleanly separated from Coding Agent clients:
- **Claude** · **Gemini** · **GPT** · **Grok** · **DeepSeek** · **Qwen**

## Workspace Development

```bash
pnpm install
pnpm run build
pnpm test
pnpm run typecheck
pnpm run scan -- --no-open
```

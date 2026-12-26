# agent-config-doctor (Zero-Dependency AI Coding Config Auditor, Node 18+, MIT)

[![CI](https://github.com/wei1212wei/agent-config-doctor/actions/workflows/ci.yml/badge.svg)](https://github.com/wei1212wei/agent-config-doctor/actions/workflows/ci.yml)

One zero-dependency CLI & GitHub Action to audit **every AI coding agent config in your repository** — `.claude/settings.json`, `.mcp.json` / `.cursor/mcp.json`, `AGENTS.md` / `CLAUDE.md`, `.claude/skills/*/SKILL.md`, `.cursor/rules/*.mdc`, and `.env` / `.gitignore` hygiene — in under `50ms` (`0` npm dependencies).

- **Fix Visually in Browser RAM (Zero Uploads, MIT):**
  - [Claude Code Hooks & Permissions Studio](https://wei1212wei.github.io/claude-hooks-builder/)
  - [Agent SKILL.md & Cursor .mdc Studio](https://wei1212wei.github.io/ai-skill-builder/)
  - [MCP Tool JSON Schema Builder & Config Linter](https://wei1212wei.github.io/mcp-schema-builder/)
  - [Log & Prompt Secret Redactor + .env.example Sanitizer](https://wei1212wei.github.io/env-secret-redactor/)
- **All 30 Free Zero-Backend Dev Tools:** https://wei1212wei.github.io/

---

## What It Audits Automatically (Grade A–F + Markdown PR Table)

| Config Surface | High-Impact Misconfigurations Caught |
| :--- | :--- |
| `.claude/settings.json` | `defaultMode: "bypassPermissions"`, wildcard `Bash(*)`, missing `Read(.env)` deny rules, deprecated `BeforeToolUse` keys, hardcoded secrets |
| `.mcp.json` & `.cursor/mcp.json` | Hardcoded API keys/tokens in `env`, Windows-breaking bare `npx`, fragile relative `./` server paths |
| `AGENTS.md` / `CLAUDE.md` / `.cursorrules` | Always-loaded context bloat (`>1,500` tokens or `>120` lines billed on every turn) & leaked credentials |
| `.claude/skills/*/SKILL.md` & `.cursor/rules/*.mdc` | Missing YAML frontmatter, wildcard `allowed-tools: Bash(*)`, vague triggers, bloated `alwaysApply: true` rules |
| `.env` vs `.gitignore` | `.env` present in workspace without a matching `.gitignore` entry |

---

## 20-Second Quickstart

```bash
# 1. Clone (zero npm install!)
git clone https://github.com/wei1212wei/agent-config-doctor.git
cd agent-config-doctor

# 2. Run unit & fixture tests (Node 18+)
npm test

# 3. Audit any repository directory (text, --markdown, or --json)
node bin/agent-doctor.mjs /path/to/your-repo
node bin/agent-doctor.mjs /path/to/your-repo --markdown --strict
```

---

## Complete 10-Repo Zero-Dependency MIT Dev Starter Stack (All Green CI)

| # | Repository | Purpose |
| :--- | :--- | :--- |
| 1 | [agent-config-doctor](https://github.com/wei1212wei/agent-config-doctor) | All-in-one CLI & CI auditor for `.claude/settings.json`, `.mcp.json`, `AGENTS.md`, `SKILL.md`, `.mdc` & `.env` |
| 2 | [claude-code-guardrails-kit](https://github.com/wei1212wei/claude-code-guardrails-kit) | Hardened `.claude/settings.json` + fail-closed `guard-bash.sh` & branch-aware `guard-main-push.sh` (`v1.0.1`) |
| 3 | [git-agent-hooks](https://github.com/wei1212wei/git-agent-hooks) | Universal native `.githooks` (`pre-commit` secrets/conflicts + `pre-push` main guard, zero Husky) |
| 4 | [mcp-ci-inspector](https://github.com/wei1212wei/mcp-ci-inspector) | Stdio MCP server CI auditor (`stdout` framing, `DeprecationWarning` & secret leaks + `guard-stdout.mjs`, `v1.1.0`) |
| 5 | [mcp-server-minimal-starter](https://github.com/wei1212wei/mcp-server-minimal-starter) | Pure Node 18+ JSON-RPC 2.0 stdio MCP server (`0` npm deps) with E2E stdio tests |
| 6 | [llm-rate-limit-guard](https://github.com/wei1212wei/llm-rate-limit-guard) | Per-user LLM dollar/call caps, automatic mini/Flash downgrade at 80% & RPM burst limiter |
| 7 | [llm-structured-output-starter](https://github.com/wei1212wei/llm-structured-output-starter) | Zero-dep LLM JSON extractor, strict schema validator & surgical retry-with-repair harness |
| 8 | [llm-prompt-eval-starter](https://github.com/wei1212wei/llm-prompt-eval-starter) | Zero-dep LLM prompt regression runner with hard-fail `assert` vs soft `warn` (`v1.1.0`) |
| 9 | [ai-context-budget-cli](https://github.com/wei1212wei/ai-context-budget-cli) | Terminal & CI repo LLM token budget, agent-rule bloat & secret-leak auditor |
| 10 | [chrome-mv3-zero-backend-starter](https://github.com/wei1212wei/chrome-mv3-zero-backend-starter) | Review-friendly Chrome MV3 boilerplate + `privacy.html` + CWS preflight CLI |

---

## Want 50 Production Engineering Prompts + 10 Lean Stack Rules + CLI Secret Redactor?

Grab our **[2026 AI Coding Agent Playbook & 50-Prompt Vault](https://weiwave3.gumroad.com/l/ai-coding-vault/LAUNCH25)** (**$3.75 one-time** — 25% off $5 with code `LAUNCH25`):
- 10 concise (`<35`-line) stack-specific `AGENTS.md` / `CLAUDE.md` templates
- 50 copy-paste debugging, architecture, security review & TDD prompts (Markdown + PromptSlash JSON)
- Standalone zero-dependency Node CLI log secret redactor

*(Free `$0+` Starter Pack also available at https://weiwave3.gumroad.com/l/dpxrvc)*

## License
MIT

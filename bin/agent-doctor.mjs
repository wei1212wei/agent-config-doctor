#!/usr/bin/env node
// CLI entrypoint for agent-config-doctor (Zero Dependencies, Node 18+, MIT)
import { auditRepository, formatTextReport, formatMarkdownReport } from '../src/doctor.mjs';

const args = process.argv.slice(2);
if (args.includes('-h') || args.includes('--help')) {
  console.log(`agent-config-doctor (Zero-Dependency AI Coding Config Auditor)

Usage:
  node bin/agent-doctor.mjs [targetDir] [--markdown] [--json] [--strict] [--max-rule-tokens 1500]

Checks:
  .claude/settings.json, .mcp.json, .cursor/mcp.json, AGENTS.md, CLAUDE.md,
  .cursorrules, .claude/skills/*/SKILL.md, .cursor/rules/*.mdc, and .env/.gitignore hygiene.`);
  process.exit(0);
}

let targetDir = '.';
let markdown = false;
let json = false;
let strict = false;
let maxRuleTokens = 1500;

for (let i = 0; i < args.length; i += 1) {
  const a = args[i];
  if (a === '--markdown') markdown = true;
  else if (a === '--json') json = true;
  else if (a === '--strict') strict = true;
  else if (a === '--max-rule-tokens' && args[i + 1]) maxRuleTokens = Number(args[++i]) || 1500;
  else if (!a.startsWith('-')) targetDir = a;
}

const report = auditRepository(targetDir, { maxRuleTokens });

if (json) console.log(JSON.stringify(report, null, 2));
else if (markdown) console.log(formatMarkdownReport(report));
else console.log(formatTextReport(report));

const failed = strict ? report.findings.length > 0 : !report.ok;
process.exit(failed ? 1 : 0);

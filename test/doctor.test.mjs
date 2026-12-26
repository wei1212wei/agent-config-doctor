import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { auditRepository } from '../src/doctor.mjs';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cliPath = path.join(repoRoot, 'bin', 'agent-doctor.mjs');

function makeTempRepo(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-doctor-'));
  for (const [rel, content] of Object.entries(files)) {
    const full = path.join(dir, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content, 'utf8');
  }
  return dir;
}

test('hardened AI coding repository passes with Grade A (100/100)', () => {
  const dir = makeTempRepo({
    '.gitignore': 'node_modules/\n.env\n.env.*\n!.env.example\n',
    '.env': 'PORT=3000\n',
    'AGENTS.md': '# Repo Rules\n- Run npm test before committing.\n- Never edit .env.\n',
    '.claude/settings.json': JSON.stringify({
      permissions: {
        allow: ['Bash(npm test)', 'Bash(git status)'],
        deny: ['Read(.env)', 'Read(.env.*)'],
      },
      hooks: {
        PreToolUse: [{ matcher: 'Bash', hooks: [{ type: 'command', command: '.claude/hooks/guard-bash.sh' }] }],
      },
    }),
    '.mcp.json': JSON.stringify({
      mcpServers: {
        utils: { command: 'node', args: ['/opt/mcp/server.mjs'] },
      },
    }),
    '.claude/skills/pr-review/SKILL.md':
      '---\nname: pr-review\ndescription: "Use when reviewing PR diffs for auth bugs. Do not use for docs."\nallowed-tools: Read, Grep, Glob\n---\n1. Inspect diff.\n',
    '.cursor/rules/core.mdc': '---\ndescription: "Core guardrails"\nalwaysApply: false\nglobs: src/**/*.ts\n---\n- Keep diffs small.\n',
  });

  try {
    const report = auditRepository(dir);
    assert.equal(report.ok, true);
    assert.equal(report.score, 100);
    assert.equal(report.grade, 'A');
    assert.equal(report.findings.length, 0);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('risky repository flags bypassPermissions, Bash(*), MCP secrets, relative paths, rule bloat & unignored .env', () => {
  // Dynamically assemble synthetic token to avoid static secret scanner false positives
  const syntheticKey = ['sk', 'ant', 'api03', 'abcdefghijklmnopqrstuvwxyz123456'].join('-');
  const bloatedRules = '# Rules\n' + 'Always follow every single guideline carefully.\n'.repeat(160);

  const dir = makeTempRepo({
    '.gitignore': 'node_modules/\n',
    '.env': 'API_KEY=demo\n',
    'AGENTS.md': bloatedRules,
    '.claude/settings.json': JSON.stringify({
      permissions: { defaultMode: 'bypassPermissions', allow: ['Bash(*)'], deny: [] },
      hooks: { BeforeToolUse: [] },
    }),
    '.mcp.json': JSON.stringify({
      mcpServers: {
        bad: { command: 'npx', args: ['./local-server.mjs'], env: { API_KEY: syntheticKey } },
      },
    }),
    '.claude/skills/bad/SKILL.md': '---\nname: bad\ndescription: "Code"\nallowed-tools: Bash(*)\n---\nDo it.\n',
  });

  try {
    const report = auditRepository(dir);
    assert.equal(report.ok, false);
    assert.equal(report.grade, 'F');
    const codes = new Set(report.findings.map((f) => f.code));
    assert.ok(codes.has('CLAUDE_BYPASS_PERMISSIONS'));
    assert.ok(codes.has('CLAUDE_WILDCARD_BASH'));
    assert.ok(codes.has('CLAUDE_MISSING_ENV_DENY'));
    assert.ok(codes.has('CLAUDE_DEPRECATED_HOOK_KEY'));
    assert.ok(codes.has('MCP_BARE_NPX'));
    assert.ok(codes.has('MCP_RELATIVE_ARG_PATH'));
    assert.ok(codes.has('MCP_HARDCODED_SECRET'));
    assert.ok(codes.has('AGENT_RULE_BLOAT'));
    assert.ok(codes.has('SKILL_WILDCARD_BASH'));
    assert.ok(codes.has('DOTENV_NOT_GITIGNORED'));

    // Verify CLI returns exit code 1 and Markdown table on risky repo
    const run = spawnSync(process.execPath, [cliPath, dir, '--markdown'], { encoding: 'utf8' });
    assert.equal(run.status, 1);
    assert.ok(run.stdout.includes('### Agent Config Doctor — Grade **F**'));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// Zero-Dependency All-in-One AI Coding Repo Auditor (Claude Code, Cursor, MCP, AGENTS.md, SKILL.md, .env)
import fs from 'node:fs';
import path from 'node:path';

export const SECRET_PATTERNS = [
  { type: 'ANTHROPIC_KEY', regex: /\bsk-ant-(?:api\d+-)?[A-Za-z0-9_-]{20,}\b/ },
  { type: 'OPENAI_KEY', regex: /\bsk-(?!ant-)(?:proj-)?[A-Za-z0-9_-]{20,}\b/ },
  { type: 'GITHUB_TOKEN', regex: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}\b/ },
  { type: 'GOOGLE_API_KEY', regex: /\bAIza[0-9A-Za-z_-]{35}\b/ },
  { type: 'AWS_ACCESS_KEY', regex: /\bAKIA[0-9A-Z]{16}\b/ },
  { type: 'STRIPE_KEY', regex: /\b(?:sk|rk)_(?:live|test)_[0-9A-Za-z]{16,}\b/ },
  { type: 'STRIPE_WEBHOOK', regex: /\bwhsec_[0-9A-Za-z]{16,}\b/ },
  { type: 'DB_CREDENTIAL_URL', regex: /\b(?:postgres|postgresql|mysql|mongodb(?:\+srv)?|redis):\/\/[^:\s]+:[^@\s]+@[^\s]+/i },
];

export function detectSecrets(text) {
  const s = String(text ?? '');
  return SECRET_PATTERNS.filter((p) => p.regex.test(s)).map((p) => p.type);
}

export function estimateTokens(text) {
  const s = String(text ?? '');
  if (!s) return 0;
  return Math.ceil(s.length / 3.8);
}

function readIfExists(filePath) {
  if (!fs.existsSync(filePath)) return null;
  try {
    return fs.readFileSync(filePath, 'utf8');
  } catch {
    return null;
  }
}

function collectFilesMatching(rootDir, relDir, predicate) {
  const full = path.join(rootDir, relDir);
  if (!fs.existsSync(full)) return [];
  const results = [];
  function walk(dir) {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, ent.name);
      if (ent.isDirectory()) {
        if (ent.name === 'node_modules' || ent.name === '.git') continue;
        walk(p);
      } else if (predicate(p, ent.name)) {
        results.push(p);
      }
    }
  }
  walk(full);
  return results;
}

export function auditRepository(targetDir, { maxRuleTokens = 1500, maxRuleLines = 120 } = {}) {
  const root = path.resolve(targetDir);
  const findings = [];
  const auditedFiles = [];

  const add = (severity, code, file, message, fix) => {
    findings.push({ severity, code, file, message, fix });
  };

  // 1. Audit .claude/settings.json
  const claudeSettingsPath = path.join(root, '.claude', 'settings.json');
  const claudeRaw = readIfExists(claudeSettingsPath);
  if (claudeRaw !== null) {
    auditedFiles.push('.claude/settings.json');
    try {
      const cfg = JSON.parse(claudeRaw);
      const perms = cfg.permissions || {};
      const allow = Array.isArray(perms.allow) ? perms.allow : [];
      const deny = Array.isArray(perms.deny) ? perms.deny : [];

      if (perms.defaultMode === 'bypassPermissions') {
        add(
          'CRITICAL',
          'CLAUDE_BYPASS_PERMISSIONS',
          '.claude/settings.json',
          'defaultMode is set to "bypassPermissions", disabling interactive safety prompts.',
          'Remove defaultMode: "bypassPermissions" or use explicit scoped allow/ask/deny lists.'
        );
      }
      if (allow.some((r) => /^Bash\(\s*\*\s*\)$/.test(String(r)))) {
        add(
          'CRITICAL',
          'CLAUDE_WILDCARD_BASH',
          '.claude/settings.json',
          'Wildcard "Bash(*)" in permissions.allow permits destructive shell commands without confirmation.',
          'Replace Bash(*) with scoped allow rules (e.g. Bash(npm test), Bash(git status)) + PreToolUse guard hooks.'
        );
      }
      const hasEnvDeny = deny.some((r) => String(r).includes('.env'));
      if (!hasEnvDeny) {
        add(
          'HIGH',
          'CLAUDE_MISSING_ENV_DENY',
          '.claude/settings.json',
          'permissions.deny does not block reading .env / .env.* secret files.',
          'Add "Read(.env)" and "Read(.env.*)" to permissions.deny.'
        );
      }
      if (cfg.hooks && (cfg.hooks.BeforeToolUse || cfg.hooks.AfterToolUse)) {
        add(
          'MEDIUM',
          'CLAUDE_DEPRECATED_HOOK_KEY',
          '.claude/settings.json',
          'Found deprecated hook key (BeforeToolUse / AfterToolUse) that Claude Code ignores.',
          'Rename to PreToolUse / PostToolUse.'
        );
      }
      const sec = detectSecrets(claudeRaw);
      if (sec.length > 0) {
        add('CRITICAL', 'SECRET_IN_CONFIG', '.claude/settings.json', `Detected secret-like token(s): ${sec.join(', ')}`, 'Remove hardcoded credentials immediately.');
      }
    } catch (err) {
      add('HIGH', 'INVALID_JSON', '.claude/settings.json', `JSON parse error: ${err.message}`, 'Fix JSON syntax in .claude/settings.json.');
    }
  }

  // 2. Audit MCP configs (.mcp.json, .cursor/mcp.json)
  for (const rel of ['.mcp.json', path.join('.cursor', 'mcp.json')]) {
    const p = path.join(root, rel);
    const raw = readIfExists(p);
    if (raw === null) continue;
    const normRel = rel.replace(/\\/g, '/');
    auditedFiles.push(normRel);
    try {
      const cfg = JSON.parse(raw);
      const servers = cfg.mcpServers || {};
      for (const [name, srv] of Object.entries(servers)) {
        if (!srv || typeof srv !== 'object') continue;
        if (srv.command === 'npx') {
          add(
            'MEDIUM',
            'MCP_BARE_NPX',
            normRel,
            `MCP server "${name}" uses bare "npx" which frequently fails on Windows PATH or behind offline proxies.`,
            'Prefer direct node / absolute path execution or cmd /c npx on Windows.'
          );
        }
        if (Array.isArray(srv.args)) {
          for (const a of srv.args) {
            if (typeof a === 'string' && (a.startsWith('./') || a.startsWith('../'))) {
              add(
                'MEDIUM',
                'MCP_RELATIVE_ARG_PATH',
                normRel,
                `MCP server "${name}" passes relative path "${a}", which breaks when clients launch from another cwd.`,
                'Use an absolute path or ${workspaceFolder} variable.'
              );
            }
          }
        }
      }
      const sec = detectSecrets(raw);
      if (sec.length > 0) {
        add(
          'CRITICAL',
          'MCP_HARDCODED_SECRET',
          normRel,
          `Hardcoded credential pattern(s) found in MCP config: ${sec.join(', ')}`,
          'Inject secrets via host environment variables instead of committing keys into mcp.json.'
        );
      }
    } catch (err) {
      add('HIGH', 'INVALID_JSON', normRel, `JSON parse error: ${err.message}`, `Fix JSON syntax in ${normRel}.`);
    }
  }

  // 3. Audit root agent rule files (AGENTS.md, CLAUDE.md, .cursorrules)
  for (const rel of ['AGENTS.md', 'CLAUDE.md', '.cursorrules']) {
    const p = path.join(root, rel);
    const raw = readIfExists(p);
    if (raw === null) continue;
    auditedFiles.push(rel);
    const lines = raw.split(/\r?\n/).length;
    const tokens = estimateTokens(raw);
    if (tokens > maxRuleTokens || lines > maxRuleLines) {
      add(
        'MEDIUM',
        'AGENT_RULE_BLOAT',
        rel,
        `Always-loaded rule file is bloated (${lines} lines, ~${tokens} tokens), burning context budget on every turn.`,
        `Trim ${rel} to concise repo invariants (<35–80 lines) and move specialized workflows into on-demand SKILL.md files.`
      );
    }
    const sec = detectSecrets(raw);
    if (sec.length > 0) {
      add('CRITICAL', 'SECRET_IN_RULE_FILE', rel, `Detected secret-like token(s): ${sec.join(', ')}`, 'Scrub secrets and rotate compromised credentials.');
    }
  }

  // 4. Audit SKILL.md files under .claude/skills/
  const skillFiles = collectFilesMatching(root, path.join('.claude', 'skills'), (_p, name) => name === 'SKILL.md');
  for (const fp of skillFiles) {
    const rel = path.relative(root, fp).replace(/\\/g, '/');
    const raw = readIfExists(fp) || '';
    auditedFiles.push(rel);
    const fmMatch = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/);
    if (!fmMatch) {
      add('HIGH', 'SKILL_MISSING_FRONTMATTER', rel, 'SKILL.md is missing YAML frontmatter (name & description).', 'Add --- frontmatter with lowercase-hyphen name and clear trigger description.');
    } else {
      const fm = fmMatch[1];
      if (/allowed-tools:\s*.*Bash\(\s*\*\s*\)/i.test(fm)) {
        add('CRITICAL', 'SKILL_WILDCARD_BASH', rel, 'SKILL.md grants unrestricted allowed-tools: Bash(*).', 'Scope allowed-tools strictly (e.g. Read, Grep, Glob, Bash(npm test)).');
      }
      const descMatch = fm.match(/description:\s*["']?([^\n"']+)["']?/i);
      if (!descMatch || descMatch[1].trim().length < 25) {
        add('LOW', 'SKILL_WEAK_TRIGGER', rel, 'SKILL.md description is too short/vague to trigger reliably.', 'Specify both "Use when..." and "Do not use when..." boundaries.');
      }
    }
  }

  // 5. Audit Cursor .mdc files under .cursor/rules/
  const mdcFiles = collectFilesMatching(root, path.join('.cursor', 'rules'), (_p, name) => name.endsWith('.mdc'));
  for (const fp of mdcFiles) {
    const rel = path.relative(root, fp).replace(/\\/g, '/');
    const raw = readIfExists(fp) || '';
    auditedFiles.push(rel);
    if (/alwaysApply:\s*true/i.test(raw) && estimateTokens(raw) > 500) {
      add('MEDIUM', 'CURSOR_ALWAYS_APPLY_BLOAT', rel, 'Large .mdc rule has alwaysApply: true, injecting >500 tokens into every unrelated chat.', 'Set alwaysApply: false with targeted globs.');
    }
  }

  // 6. Audit .env vs .gitignore hygiene
  const hasDotEnv = fs.existsSync(path.join(root, '.env'));
  const gitignoreRaw = readIfExists(path.join(root, '.gitignore'));
  if (hasDotEnv) {
    const ignoresEnv = gitignoreRaw !== null && /(^|\r?\n)\s*\.env(\s|$|\*)/m.test(gitignoreRaw);
    if (!ignoresEnv) {
      add(
        'CRITICAL',
        'DOTENV_NOT_GITIGNORED',
        '.gitignore',
        '.env file exists in repository root, but .gitignore does not exclude .env!',
        'Add ".env" and ".env.*" (with "!.env.example") to .gitignore immediately.'
      );
    }
  }

  // Score calculation
  const penalties = { CRITICAL: 35, HIGH: 20, MEDIUM: 10, LOW: 5 };
  let score = 100;
  for (const f of findings) {
    score -= penalties[f.severity] || 5;
  }
  score = Math.max(0, score);
  const grade = score >= 90 ? 'A' : score >= 75 ? 'B' : score >= 60 ? 'C' : score >= 40 ? 'D' : 'F';
  const hasHighOrCritical = findings.some((f) => f.severity === 'CRITICAL' || f.severity === 'HIGH');

  return {
    ok: !hasHighOrCritical,
    score,
    grade,
    auditedFiles,
    findings,
  };
}

export function formatTextReport(report) {
  const lines = [
    `agent-config-doctor — Grade ${report.grade} (${report.score}/100) | Files audited: ${report.auditedFiles.length}`,
  ];
  if (report.findings.length === 0) {
    lines.push('  ✓ All AI coding agent configs passed cleanly (0 findings).');
  } else {
    lines.push('');
    for (const f of report.findings) {
      lines.push(`  [${f.severity}] ${f.code} (${f.file}): ${f.message}`);
      lines.push(`     Fix: ${f.fix}`);
    }
  }
  return lines.join('\n');
}

export function formatMarkdownReport(report) {
  const lines = [
    `### Agent Config Doctor — Grade **${report.grade}** (${report.score}/100)`,
    '',
    `- **Audited files (${report.auditedFiles.length}):** ${report.auditedFiles.map((x) => `\`${x}\``).join(', ') || '_none_'}`,
    '',
  ];
  if (report.findings.length === 0) {
    lines.push('All AI coding agent configs passed cleanly (0 findings).');
    return lines.join('\n');
  }
  lines.push('| Severity | Rule | File | Finding |');
  lines.push('| :--- | :--- | :--- | :--- |');
  for (const f of report.findings) {
    lines.push(`| **${f.severity}** | \`${f.code}\` | \`${f.file}\` | ${f.message.replace(/\|/g, '\\|')} |`);
  }
  return lines.join('\n');
}

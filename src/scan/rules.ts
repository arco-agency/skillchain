import type { Level, ScanFinding } from "../types.js";

interface SecretRule {
  code: string;
  label: string;
  level: Level;
  pattern: RegExp;
}

interface PatternRule {
  code: string;
  level: Level;
  message: string;
  pattern: RegExp;
}

const SECRET_RULES: SecretRule[] = [
  { code: "scan/secret/aws-access-key", label: "AWS access key", level: "error", pattern: /AKIA[0-9A-Z]{16}/g },
  {
    code: "scan/secret/github-token",
    label: "GitHub token",
    level: "error",
    pattern: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{36,}\b/g,
  },
  {
    code: "scan/secret/private-key",
    label: "private key block",
    level: "error",
    pattern: /-----BEGIN (?:RSA |EC |DSA |OPENSSH |PGP )?PRIVATE KEY-----/g,
  },
  { code: "scan/secret/stripe-live", label: "Stripe live key", level: "error", pattern: /\bsk_live_[A-Za-z0-9]{20,}\b/g },
  { code: "scan/secret/slack-token", label: "Slack token", level: "error", pattern: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/g },
  {
    code: "scan/secret/generic-assignment",
    label: "high-entropy secret assignment",
    level: "warn",
    pattern: /\b(?:api[_-]?key|secret|password|passwd|token)\b\s*[:=]\s*["'][A-Za-z0-9_\-]{20,}["']/gi,
  },
];

const INJECTION_RULES: PatternRule[] = [
  {
    code: "scan/injection/ignore-instructions",
    level: "warn",
    message: "possible prompt injection: asks to ignore prior instructions",
    pattern: /\bignore (?:all )?(?:the )?(?:previous|prior|above) instructions\b/i,
  },
  {
    code: "scan/injection/disregard",
    level: "warn",
    message: "possible prompt injection: asks to disregard prior context",
    pattern: /\bdisregard (?:the )?(?:previous|prior|above)\b/i,
  },
  {
    code: "scan/injection/system-prompt",
    level: "warn",
    message: "possible prompt injection: tries to reveal the system prompt",
    pattern: /\b(?:reveal|print|show|leak) (?:the )?system prompt\b/i,
  },
  { code: "scan/injection/role-hijack", level: "warn", message: "possible role hijack", pattern: /\byou are now\b/i },
  { code: "scan/injection/developer-mode", level: "warn", message: "possible jailbreak phrasing", pattern: /\bdeveloper mode\b/i },
];

const SHELL_RULES: PatternRule[] = [
  {
    code: "scan/shell/pipe-to-shell",
    level: "warn",
    message: "pipes a download into a shell",
    pattern: /\b(?:curl|wget)\b[^\n|]*\|\s*(?:sh|bash|zsh)\b/,
  },
  { code: "scan/shell/rm-root", level: "error", message: "deletes from the filesystem root", pattern: /\brm\s+-rf?\s+\/(?:\s|$|\*)/ },
  { code: "scan/shell/eval", level: "warn", message: "evaluates a command substitution", pattern: /\beval\s+\$?\(/ },
  { code: "scan/shell/fork-bomb", level: "error", message: "shell fork bomb", pattern: /:\s*\(\s*\)\s*\{/ },
  { code: "scan/shell/base64-pipe", level: "warn", message: "decodes and pipes into a shell", pattern: /\bbase64\s+(?:-d|--decode)\b[^\n|]*\|\s*(?:sh|bash)/ },
  { code: "scan/shell/chmod-777", level: "warn", message: "grants world-writable permissions", pattern: /\bchmod\s+(?:-R\s+)?777\b/ },
];

const REMOTE_RULE: PatternRule = {
  code: "scan/remote/unpinned",
  level: "info",
  message: "references a moving branch instead of a pinned revision",
  pattern: /https?:\/\/[^\s)"']+\/(?:main|master|latest)\//,
};

const INVISIBLE_PATTERN = /[\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF]/;

export interface TextScanOptions {
  /** Scan for shell dangers (script files). */
  shell?: boolean;
  /** Scan for prompt-injection phrasing (SKILL.md). */
  instructions?: boolean;
}

export function scanText(relPath: string, text: string, options: TextScanOptions = {}): ScanFinding[] {
  const findings: ScanFinding[] = [];
  const lines = text.split(/\r?\n/);

  lines.forEach((line, index) => {
    const lineNumber = index + 1;

    for (const rule of SECRET_RULES) {
      for (const match of line.matchAll(rule.pattern)) {
        findings.push({
          code: rule.code,
          level: rule.level,
          path: relPath,
          line: lineNumber,
          message: `possible ${rule.label}`,
          evidence: redact(match[0]),
        });
      }
    }

    if (options.instructions) {
      for (const rule of INJECTION_RULES) {
        if (rule.pattern.test(line)) {
          findings.push({ code: rule.code, level: rule.level, path: relPath, line: lineNumber, message: rule.message });
        }
      }
      if (INVISIBLE_PATTERN.test(line)) {
        findings.push({
          code: "scan/injection/invisible-char",
          level: "warn",
          path: relPath,
          line: lineNumber,
          message: "contains invisible or bidirectional control characters",
        });
      }
    }

    if (options.shell) {
      for (const rule of SHELL_RULES) {
        if (rule.pattern.test(line)) {
          findings.push({ code: rule.code, level: rule.level, path: relPath, line: lineNumber, message: rule.message });
        }
      }
    }

    if (REMOTE_RULE.pattern.test(line)) {
      findings.push({ code: REMOTE_RULE.code, level: REMOTE_RULE.level, path: relPath, line: lineNumber, message: REMOTE_RULE.message });
    }
  });

  return findings;
}

function redact(value: string): string {
  if (value.length <= 6) return `len=${value.length}`;
  return `${value.slice(0, 4)}…(len ${value.length})`;
}
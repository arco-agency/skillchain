export type Level = "error" | "warn" | "info";

export interface Issue {
  code: string;
  level: Level;
  path: string;
  message: string;
  line?: number;
}

export interface SkillManifest {
  dir: string;
  name: string;
  description: string;
  license: string | null;
  compatibility: string | null;
  metadata: Record<string, string> | null;
  allowedTools: string[];
  body: string;
  bodyLines: number;
}

export interface ScanFinding extends Issue {
  evidence?: string;
}

export interface BudgetEntry {
  name: string;
  metadataTokens: number;
  bodyTokens: number;
  resourceBytes: number;
  bodyLines: number;
}

export interface LockEntry {
  name: string;
  path: string;
  hash: string;
  license: string | null;
  source: string | null;
  commit: string | null;
  validation: { errors: number; warnings: number };
  scan: { errors: number; warnings: number };
}

export interface LockFile {
  schemaVersion: 1;
  tool: string;
  entries: LockEntry[];
}

export function countLevels(issues: Issue[]): { errors: number; warnings: number } {
  let errors = 0;
  let warnings = 0;
  for (const issue of issues) {
    if (issue.level === "error") errors += 1;
    if (issue.level === "warn") warnings += 1;
  }
  return { errors, warnings };
}
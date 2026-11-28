import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import type { LockFile } from "../types.js";
import { isDirectory } from "../fsutil.js";
import { hashDirectory } from "../lock/hash.js";

export const TARGETS = {
  agents: "~/.agents/skills",
  qoder: "~/.qoder/skills",
  claude: "~/.claude/skills",
} as const;

export type TargetName = keyof typeof TARGETS;

export type InstallAction = "create" | "update" | "skip";

export interface InstallItem {
  name: string;
  action: InstallAction;
  from: string;
  to: string;
  hash: string;
}

export interface InstallPlan {
  items: InstallItem[];
  errors: string[];
}

export function resolveTargetPath(target: TargetName): string {
  const raw: string = TARGETS[target];
  return raw.startsWith("~/") ? join(homedir(), raw.slice(2)) : resolve(raw);
}

export function planInstall(lock: LockFile, root: string, targetPath: string): InstallPlan {
  const items: InstallItem[] = [];
  const errors: string[] = [];

  for (const entry of lock.entries) {
    const from = resolve(root, entry.path);
    if (!isDirectory(from)) {
      errors.push(`${entry.name}: source directory not found at ${entry.path}`);
      continue;
    }
    const hash = hashDirectory(from);
    if (hash !== entry.hash) {
      errors.push(`${entry.name}: source changed since lock (run \`skillchain lock\` again)`);
      continue;
    }

    const to = join(targetPath, entry.name);
    const action: InstallAction = !existsSync(to)
      ? "create"
      : isDirectory(to) && hashDirectory(to) === hash
        ? "skip"
        : "update";
    items.push({ name: entry.name, action, from, to, hash });
  }

  return { items, errors };
}

export function applyInstall(plan: InstallPlan, options: { force: boolean }): void {
  for (const item of plan.items) {
    if (item.action === "skip") continue;
    if (item.action === "update" && !options.force) {
      throw new Error(`${item.name}: target exists with different content (use --force to overwrite)`);
    }
    mkdirSync(join(item.to, ".."), { recursive: true });
    if (item.action === "update") rmSync(item.to, { recursive: true, force: true });
    cpSync(item.from, item.to, { recursive: true });
  }
}
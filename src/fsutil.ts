import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const DEFAULT_SKIP = new Set([
  "node_modules",
  ".git",
  "dist",
  "coverage",
  ".trash",
  "synced",
]);

export interface WalkOptions {
  skip?: ReadonlySet<string>;
  maxDepth?: number;
}

export function isDirectory(path: string): boolean {
  try {
    return statSync(path).isDirectory();
  } catch {
    return false;
  }
}

export function isFile(path: string): boolean {
  try {
    return statSync(path).isFile();
  } catch {
    return false;
  }
}

export function pathExists(path: string): boolean {
  return existsSync(path);
}

/** Returns absolute paths of every file under `root`, depth-first and sorted. */
export function walkFiles(root: string, options: WalkOptions = {}): string[] {
  const skip = options.skip ?? DEFAULT_SKIP;
  const maxDepth = options.maxDepth ?? 32;
  const files: string[] = [];

  const visit = (dir: string, depth: number): void => {
    if (depth > maxDepth) return;
    const entries = readdirSync(dir, { withFileTypes: true }).sort((a, b) =>
      a.name < b.name ? -1 : a.name > b.name ? 1 : 0,
    );
    for (const entry of entries) {
      if (skip.has(entry.name)) continue;
      const child = join(dir, entry.name);
      if (entry.isDirectory()) {
        visit(child, depth + 1);
      } else if (entry.isFile()) {
        files.push(child);
      }
    }
  };

  if (isDirectory(root)) visit(root, 0);
  return files;
}

export function readText(path: string): string {
  return readFileSync(path, "utf8");
}

/** Finds directories containing a SKILL.md, up to `maxDepth` levels below `root`. */
export function findSkillDirs(root: string, options: WalkOptions = {}): string[] {
  const skip = options.skip ?? DEFAULT_SKIP;
  const maxDepth = options.maxDepth ?? 4;
  const found: string[] = [];
  if (!isDirectory(root)) return found;
  if (isFile(join(root, "SKILL.md"))) return [root];

  for (const entry of readdirSync(root, { withFileTypes: true })) {
    if (!entry.isDirectory() || skip.has(entry.name)) continue;
    const child = join(root, entry.name);
    if (isFile(join(child, "SKILL.md"))) {
      found.push(child);
    } else if (maxDepth > 1) {
      found.push(...findSkillDirs(child, { skip, maxDepth: maxDepth - 1 }));
    }
  }
  return found.sort();
}
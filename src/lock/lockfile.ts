import { readFileSync } from "node:fs";
import { basename, relative, resolve, sep } from "node:path";
import type { LockEntry, LockFile } from "../types.js";
import { countLevels } from "../types.js";
import { isDirectory } from "../fsutil.js";
import { buildManifest, validateSkillDir } from "../spec/validate.js";
import { readSkillFile } from "../spec/frontmatter.js";
import { scanSkillDir } from "../scan/engine.js";
import { TOOL_NAME } from "../version.js";
import { hashDirectory } from "./hash.js";

export function buildLock(skillDirs: string[], root: string): LockFile {
  const entries = skillDirs
    .map((dir) => toEntry(dir, root))
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  return { schemaVersion: 1, tool: TOOL_NAME, entries };
}

export function serializeLock(lock: LockFile): string {
  return `${JSON.stringify(lock, null, 2)}\n`;
}

export function readLock(path: string): LockFile {
  const parsed = JSON.parse(readFileSync(path, "utf8")) as Partial<LockFile>;
  if (parsed.schemaVersion !== 1 || !Array.isArray(parsed.entries)) {
    throw new Error(`not a skillchain lock file: ${path}`);
  }
  return { schemaVersion: 1, tool: typeof parsed.tool === "string" ? parsed.tool : TOOL_NAME, entries: parsed.entries };
}

export interface Drift {
  name: string;
  path: string;
  expected: string;
  actual: string;
}

export function verifyLock(lock: LockFile, root: string): Drift[] {
  const drift: Drift[] = [];
  for (const entry of lock.entries) {
    const dir = resolve(root, entry.path);
    if (!isDirectory(dir)) {
      drift.push({ name: entry.name, path: entry.path, expected: entry.hash, actual: "missing" });
      continue;
    }
    const actual = hashDirectory(dir);
    if (actual !== entry.hash) {
      drift.push({ name: entry.name, path: entry.path, expected: entry.hash, actual });
    }
  }
  return drift;
}

function toEntry(dir: string, root: string): LockEntry {
  const manifest = buildManifest(dir);
  const validation = countLevels(validateSkillDir(dir));
  const scan = countLevels(scanSkillDir(dir));
  const data = readSkillFile(dir)?.data ?? {};
  return {
    name: manifest?.name ?? basename(dir),
    path: relative(root, dir).split(sep).join("/"),
    hash: hashDirectory(dir),
    license: manifest?.license ?? null,
    source: readString(data, "source") ?? readString(data, "repository"),
    commit: readString(data, "commit"),
    validation,
    scan,
  };
}

function readString(data: Record<string, unknown>, key: string): string | null {
  const value = data[key];
  return typeof value === "string" && value.trim() !== "" ? value : null;
}
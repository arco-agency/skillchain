import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { basename, relative, sep } from "node:path";
import { walkFiles } from "../fsutil.js";

const SKIP_FILES = new Set(["skills.lock.json", ".skillchain.json"]);

/** Content hash of a skill directory, independent of absolute paths and file order. */
export function hashDirectory(dir: string): string {
  const hash = createHash("sha256");
  const files = walkFiles(dir)
    .filter((file) => !SKIP_FILES.has(basename(file)))
    .map((file) => ({ abs: file, rel: relative(dir, file).split(sep).join("/") }))
    .sort((a, b) => (a.rel < b.rel ? -1 : a.rel > b.rel ? 1 : 0));

  for (const file of files) {
    hash.update(file.rel);
    hash.update("\0");
    hash.update(createHash("sha256").update(readFileSync(file.abs)).digest("hex"));
    hash.update("\n");
  }
  return `sha256:${hash.digest("hex")}`;
}
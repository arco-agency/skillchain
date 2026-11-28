import { afterEach, describe, expect, test } from "bun:test";
import { rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { cleanup, tempDir, writeSkill } from "./helpers.js";
import { hashDirectory } from "../src/lock/hash.js";
import { buildLock, serializeLock, verifyLock } from "../src/lock/lockfile.js";

const dirs: string[] = [];
afterEach(() => {
  while (dirs.length > 0) cleanup(dirs.pop() as string);
});

function root(): string {
  const dir = tempDir();
  dirs.push(dir);
  return dir;
}

describe("hash", () => {
  test("is stable across calls and changes when content changes", () => {
    const base = root();
    const dir = writeSkill(base, { name: "alpha" });
    const first = hashDirectory(dir);
    expect(hashDirectory(dir)).toBe(first);

    writeFileSync(join(dir, "extra.txt"), "changed");
    expect(hashDirectory(dir)).not.toBe(first);
  });
});

describe("lock", () => {
  test("builds a deterministic entry per skill", () => {
    const base = root();
    writeSkill(base, { name: "beta" });
    writeSkill(base, { name: "alpha" });
    const lock = buildLock([join(base, "beta"), join(base, "alpha")], base);

    expect(lock.entries.map((entry) => entry.name)).toEqual(["alpha", "beta"]);
    expect(lock.entries[0]?.hash.startsWith("sha256:")).toBe(true);
    expect(serializeLock(lock)).toBe(serializeLock(buildLock([join(base, "alpha"), join(base, "beta")], base)));
  });

  test("verify reports no drift for untouched skills", () => {
    const base = root();
    const dir = writeSkill(base, { name: "alpha" });
    const lock = buildLock([dir], base);
    expect(verifyLock(lock, base)).toEqual([]);
  });

  test("verify detects changed content and missing directories", () => {
    const base = root();
    const dir = writeSkill(base, { name: "alpha" });
    const lock = buildLock([dir], base);

    writeFileSync(join(dir, "SKILL.md"), "---\nname: alpha\ndescription: changed\n---\nbody\n");
    const drift = verifyLock(lock, base);
    expect(drift).toHaveLength(1);
    expect(drift[0]?.actual).not.toBe(drift[0]?.expected);

    rmSync(dir, { recursive: true, force: true });
    expect(verifyLock(lock, base)[0]?.actual).toBe("missing");
  });
});
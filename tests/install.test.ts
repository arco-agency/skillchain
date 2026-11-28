import { afterEach, describe, expect, test } from "bun:test";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { cleanup, tempDir, writeSkill } from "./helpers.js";
import { buildLock } from "../src/lock/lockfile.js";
import { applyInstall, planInstall } from "../src/install/targets.js";

const dirs: string[] = [];
afterEach(() => {
  while (dirs.length > 0) cleanup(dirs.pop() as string);
});

function root(): string {
  const dir = tempDir();
  dirs.push(dir);
  return dir;
}

describe("install", () => {
  test("plans create, applies, then skips on a second run", () => {
    const base = root();
    const target = join(root(), "target");
    const dir = writeSkill(base, { name: "alpha" });
    const lock = buildLock([dir], base);

    const first = planInstall(lock, base, target);
    expect(first.items[0]?.action).toBe("create");
    applyInstall(first, { force: false });
    expect(existsSync(join(target, "alpha", "SKILL.md"))).toBe(true);

    const second = planInstall(lock, base, target);
    expect(second.items[0]?.action).toBe("skip");
  });

  test("requires --force to overwrite a changed target", () => {
    const base = root();
    const target = join(root(), "target");
    const dir = writeSkill(base, { name: "alpha" });
    const lock = buildLock([dir], base);
    applyInstall(planInstall(lock, base, target), { force: false });

    writeFileSync(join(target, "alpha", "SKILL.md"), "tampered");
    const plan = planInstall(lock, base, target);
    expect(plan.items[0]?.action).toBe("update");
    expect(() => applyInstall(plan, { force: false })).toThrow();

    applyInstall(plan, { force: true });
    expect(readFileSync(join(target, "alpha", "SKILL.md"), "utf8")).toBe(readFileSync(join(dir, "SKILL.md"), "utf8"));
  });
});
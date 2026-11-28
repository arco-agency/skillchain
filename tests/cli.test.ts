import { afterEach, describe, expect, test } from "bun:test";
import { cleanup, tempDir, writeSkill } from "./helpers.js";
import { main } from "../src/cli.js";

const dirs: string[] = [];
afterEach(() => {
  while (dirs.length > 0) cleanup(dirs.pop() as string);
});

function root(): string {
  const dir = tempDir();
  dirs.push(dir);
  return dir;
}

describe("cli", () => {
  test("version and doctor succeed", () => {
    expect(main(["version"])).toBe(0);
    expect(main(["doctor"])).toBe(0);
  });

  test("validate returns 0 for a conforming skill and 2 for a missing path", () => {
    const dir = writeSkill(root(), { name: "alpha" });
    expect(main(["validate", dir])).toBe(0);
    expect(main(["validate", "/nonexistent/skillchain/path"])).toBe(2);
  });

  test("scan returns 1 when a finding is an error", () => {
    const dir = writeSkill(root(), { name: "alpha", body: `key AKIA${"0".repeat(16)}` });
    expect(main(["scan", dir])).toBe(1);
  });
});
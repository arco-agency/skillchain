import { afterEach, describe, expect, test } from "bun:test";
import { cleanup, tempDir, writeSkill } from "./helpers.js";
import { budgetSkill, summarizeBudget } from "../src/budget/tokens.js";
import { buildManifest } from "../src/spec/validate.js";

const dirs: string[] = [];
afterEach(() => {
  while (dirs.length > 0) cleanup(dirs.pop() as string);
});

function root(): string {
  const dir = tempDir();
  dirs.push(dir);
  return dir;
}

describe("budget", () => {
  test("estimates metadata and body tokens", () => {
    const dir = writeSkill(root(), { name: "alpha", body: "# Alpha\n\nSome instructions here." });
    const manifest = buildManifest(dir);
    expect(manifest).not.toBeNull();
    const entry = budgetSkill(manifest!);
    expect(entry.metadataTokens).toBeGreaterThan(0);
    expect(entry.bodyTokens).toBeGreaterThan(0);
  });

  test("warns when a body exceeds the line limit", () => {
    const body = Array.from({ length: 501 }, (_value, index) => `line ${index}`).join("\n");
    const dir = writeSkill(root(), { name: "alpha", body });
    const entry = budgetSkill(buildManifest(dir)!);
    const summary = summarizeBudget([entry]);
    expect(summary.warnings.some((warning) => warning.includes("lines"))).toBe(true);
  });
});
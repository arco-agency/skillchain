import { afterEach, describe, expect, test } from "bun:test";
import { cleanup, tempDir, writeSkill } from "./helpers.js";
import { validateSkillDir } from "../src/spec/validate.js";
import { splitFrontmatter } from "../src/spec/frontmatter.js";

const dirs: string[] = [];
afterEach(() => {
  while (dirs.length > 0) cleanup(dirs.pop() as string);
});

function root(): string {
  const dir = tempDir();
  dirs.push(dir);
  return dir;
}

describe("frontmatter", () => {
  test("parses frontmatter and body", () => {
    const parsed = splitFrontmatter("---\nname: alpha\ndescription: does alpha\n---\n# body\n");
    expect(parsed.data["name"]).toBe("alpha");
    expect(parsed.bodyLines).toBeGreaterThan(0);
  });

  test("rejects a file without leading delimiter", () => {
    expect(() => splitFrontmatter("name: alpha\n")).toThrow();
  });
});

describe("spec validation", () => {
  test("accepts a conforming skill", () => {
    const dir = writeSkill(root(), { name: "alpha" });
    expect(validateSkillDir(dir)).toEqual([]);
  });

  test("rejects a name that does not match the directory", () => {
    const dir = writeSkill(root(), { name: "alpha", frontmatter: "name: beta\ndescription: x" });
    const codes = validateSkillDir(dir).map((issue) => issue.code);
    expect(codes).toContain("spec/name-dir-mismatch");
  });

  test("rejects uppercase or double-hyphen names", () => {
    const dir = writeSkill(root(), { name: "alpha", frontmatter: "name: Alpha\ndescription: x" });
    const codes = validateSkillDir(dir).map((issue) => issue.code);
    expect(codes).toContain("spec/name-format");
  });

  test("requires a description", () => {
    const dir = writeSkill(root(), { name: "alpha", frontmatter: "name: alpha" });
    const codes = validateSkillDir(dir).map((issue) => issue.code);
    expect(codes).toContain("spec/description-required");
  });

  test("warns when the body is too long", () => {
    const body = Array.from({ length: 501 }, (_value, index) => `line ${index}`).join("\n");
    const dir = writeSkill(root(), { name: "alpha", body });
    const issues = validateSkillDir(dir);
    expect(issues.some((issue) => issue.code === "spec/body-length" && issue.level === "warn")).toBe(true);
  });
});
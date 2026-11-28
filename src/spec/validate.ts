import { basename, join } from "node:path";
import type { Issue, SkillManifest } from "../types.js";
import { isFile } from "../fsutil.js";
import { FrontmatterError, readSkillFile } from "./frontmatter.js";

const NAME_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_NAME_LENGTH = 64;
const MAX_DESCRIPTION_LENGTH = 1024;
const MAX_COMPATIBILITY_LENGTH = 500;
const MAX_BODY_LINES = 500;

export function validateSkillDir(dir: string): Issue[] {
  const issues: Issue[] = [];
  const skillPath = join(dir, "SKILL.md");

  if (!isFile(skillPath)) {
    issues.push({ code: "spec/missing-skill-md", level: "error", path: dir, message: "no SKILL.md in directory" });
    return issues;
  }

  let parsed;
  try {
    parsed = readSkillFile(dir);
  } catch (error) {
    const message = error instanceof FrontmatterError ? error.message : String(error);
    issues.push({ code: "spec/frontmatter", level: "error", path: skillPath, message });
    return issues;
  }
  if (parsed === null) {
    issues.push({ code: "spec/missing-skill-md", level: "error", path: dir, message: "no SKILL.md in directory" });
    return issues;
  }

  const { data, bodyLines } = parsed;
  const name = data["name"];
  const description = data["description"];

  if (typeof name !== "string" || name.trim() === "") {
    issues.push({ code: "spec/name-required", level: "error", path: skillPath, message: "`name` is required" });
  } else {
    if (name.length > MAX_NAME_LENGTH) {
      issues.push({ code: "spec/name-length", level: "error", path: skillPath, message: "`name` exceeds 64 characters" });
    }
    if (!NAME_PATTERN.test(name)) {
      issues.push({
        code: "spec/name-format",
        level: "error",
        path: skillPath,
        message: "`name` must be lowercase letters, digits and single hyphens",
      });
    }
    const expected = basename(dir);
    if (name !== expected) {
      issues.push({
        code: "spec/name-dir-mismatch",
        level: "error",
        path: skillPath,
        message: `\`name\` (${name}) must match the directory (${expected})`,
      });
    }
  }

  if (typeof description !== "string" || description.trim() === "") {
    issues.push({ code: "spec/description-required", level: "error", path: skillPath, message: "`description` is required" });
  } else if (description.length > MAX_DESCRIPTION_LENGTH) {
    issues.push({
      code: "spec/description-length",
      level: "error",
      path: skillPath,
      message: "`description` exceeds 1024 characters",
    });
  }

  if (data["license"] !== undefined && typeof data["license"] !== "string") {
    issues.push({ code: "spec/license-type", level: "warn", path: skillPath, message: "`license` should be a string" });
  }

  if (data["compatibility"] !== undefined) {
    const compatibility = data["compatibility"];
    if (typeof compatibility !== "string") {
      issues.push({ code: "spec/compatibility-type", level: "error", path: skillPath, message: "`compatibility` must be a string" });
    } else if (compatibility.length > MAX_COMPATIBILITY_LENGTH) {
      issues.push({ code: "spec/compatibility-length", level: "error", path: skillPath, message: "`compatibility` exceeds 500 characters" });
    }
  }

  if (data["metadata"] !== undefined && !isStringMap(data["metadata"])) {
    issues.push({
      code: "spec/metadata-type",
      level: "warn",
      path: skillPath,
      message: "`metadata` should be a map of string keys to string values",
    });
  }

  if (data["allowed-tools"] !== undefined && typeof data["allowed-tools"] !== "string") {
    issues.push({ code: "spec/allowed-tools-type", level: "error", path: skillPath, message: "`allowed-tools` must be a string" });
  }

  if (bodyLines === 0) {
    issues.push({ code: "spec/empty-body", level: "warn", path: skillPath, message: "SKILL.md body is empty" });
  } else if (bodyLines > MAX_BODY_LINES) {
    issues.push({
      code: "spec/body-length",
      level: "warn",
      path: skillPath,
      message: `body has ${bodyLines} lines; keep it under ${MAX_BODY_LINES} and split references`,
    });
  }

  return issues;
}

export function buildManifest(dir: string): SkillManifest | null {
  const parsed = readSkillFile(dir);
  if (parsed === null) return null;
  const { data, body, bodyLines } = parsed;
  const name = typeof data["name"] === "string" ? data["name"] : basename(dir);
  const description = typeof data["description"] === "string" ? data["description"] : "";
  const metadata = isStringMap(data["metadata"]) ? (data["metadata"] as Record<string, string>) : null;
  const allowedTools = typeof data["allowed-tools"] === "string"
    ? data["allowed-tools"].trim().split(/\s+/).filter(Boolean)
    : [];

  return {
    dir,
    name,
    description,
    license: typeof data["license"] === "string" ? data["license"] : null,
    compatibility: typeof data["compatibility"] === "string" ? data["compatibility"] : null,
    metadata,
    allowedTools,
    body,
    bodyLines,
  };
}

function isStringMap(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
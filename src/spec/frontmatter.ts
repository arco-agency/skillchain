import { join } from "node:path";
import { parse as parseYaml } from "yaml";
import { isFile, readText } from "../fsutil.js";

export interface ParsedSkillFile {
  data: Record<string, unknown>;
  body: string;
  bodyLines: number;
}

export class FrontmatterError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FrontmatterError";
  }
}

export function splitFrontmatter(text: string): ParsedSkillFile {
  const normalized = text.replace(/^\uFEFF/, "");
  const lines = normalized.split(/\r?\n/);
  if (lines[0]?.trim() !== "---") {
    throw new FrontmatterError("missing leading '---' frontmatter delimiter");
  }

  let end = -1;
  for (let i = 1; i < lines.length; i += 1) {
    if (lines[i]?.trim() === "---") {
      end = i;
      break;
    }
  }
  if (end === -1) {
    throw new FrontmatterError("unterminated frontmatter (no closing '---')");
  }

  const rawYaml = lines.slice(1, end).join("\n");
  const body = lines.slice(end + 1).join("\n");
  const parsed = parseYaml(rawYaml);
  if (parsed !== null && (typeof parsed !== "object" || Array.isArray(parsed))) {
    throw new FrontmatterError("frontmatter must be a YAML mapping");
  }
  const data = (parsed ?? {}) as Record<string, unknown>;
  return { data, body, bodyLines: countBodyLines(body) };
}

export function readSkillFile(dir: string): ParsedSkillFile | null {
  const path = join(dir, "SKILL.md");
  if (!isFile(path)) return null;
  return splitFrontmatter(readText(path));
}

function countBodyLines(body: string): number {
  const trimmed = body.replace(/\s+$/, "");
  if (trimmed === "") return 0;
  return trimmed.split(/\r?\n/).length;
}
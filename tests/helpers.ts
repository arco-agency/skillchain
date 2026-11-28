import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export function tempDir(prefix = "skillchain-"): string {
  return mkdtempSync(join(tmpdir(), prefix));
}

export function cleanup(dir: string): void {
  rmSync(dir, { recursive: true, force: true });
}

export interface SkillInput {
  name: string;
  description?: string;
  frontmatter?: string;
  body?: string;
  files?: Record<string, string>;
}

/** Creates a skill directory <root>/<name> with a SKILL.md and optional extra files. */
export function writeSkill(root: string, input: SkillInput): string {
  const dir = join(root, input.name);
  mkdirSync(dir, { recursive: true });
  const description = input.description ?? `Use when testing ${input.name}.`;
  const frontmatter = input.frontmatter ?? `name: ${input.name}\ndescription: ${description}`;
  const body = input.body ?? `# ${input.name}\n\nDo one thing well.`;
  writeFileSync(join(dir, "SKILL.md"), `---\n${frontmatter}\n---\n${body}\n`);
  for (const [relPath, content] of Object.entries(input.files ?? {})) {
    const full = join(dir, relPath);
    mkdirSync(join(full, ".."), { recursive: true });
    writeFileSync(full, content);
  }
  return dir;
}
import { basename, join, relative } from "node:path";
import { readFileSync } from "node:fs";
import type { ScanFinding } from "../types.js";
import { walkFiles, readText } from "../fsutil.js";
import { buildManifest } from "../spec/validate.js";
import { scanText } from "./rules.js";

const SHELL_EXTENSIONS = /\.(?:sh|bash|zsh|ksh)$/i;
const BINARY_EXTENSIONS = /\.(?:png|jpe?g|gif|webp|pdf|zip|gz|tgz|bz2|xz|woff2?|ttf|otf|ico|mp4|webm|mp3|wav|so|dylib|dll|exe|wasm)$/i;

export function scanSkillDir(dir: string): ScanFinding[] {
  const manifest = buildManifest(dir);
  if (manifest === null) {
    return [{ code: "scan/missing-skill-md", level: "error", path: dir, message: "no SKILL.md to scan" }];
  }

  const findings: ScanFinding[] = [];
  const skillRel = relative(dir, join(dir, "SKILL.md"));
  const skillText = readText(join(dir, "SKILL.md"));
  findings.push(...scanText(skillRel, skillText, { instructions: true }));
  findings.push(...checkAllowedTools(manifest.allowedTools, skillRel));

  for (const file of walkFiles(dir)) {
    if (basename(file) === "SKILL.md") continue;
    if (BINARY_EXTENSIONS.test(file)) continue;
    const buffer = readFileSync(file);
    if (buffer.includes(0)) continue;
    const rel = relative(dir, file);
    const text = buffer.toString("utf8");
    const shell = SHELL_EXTENSIONS.test(file) || firstLineIsShebang(text);
    findings.push(...scanText(rel, text, { shell, instructions: false }));
  }

  return findings;
}

function checkAllowedTools(allowedTools: string[], relPath: string): ScanFinding[] {
  const findings: ScanFinding[] = [];
  for (const tool of allowedTools) {
    if (tool === "*" || /^Bash\(\*\)$/.test(tool)) {
      findings.push({
        code: "scan/tools/wildcard",
        level: "warn",
        path: relPath,
        message: `allowed-tools grants an unrestricted capability: ${tool}`,
      });
    } else if (tool === "Bash") {
      findings.push({
        code: "scan/tools/unscoped-bash",
        level: "warn",
        path: relPath,
        message: "allowed-tools adds Bash without a command scope",
      });
    }
  }
  return findings;
}

function firstLineIsShebang(text: string): boolean {
  return text.startsWith("#!");
}
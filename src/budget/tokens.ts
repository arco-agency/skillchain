import { basename } from "node:path";
import { statSync } from "node:fs";
import type { BudgetEntry } from "../types.js";
import { walkFiles } from "../fsutil.js";
import type { SkillManifest } from "../types.js";

const CHARS_PER_TOKEN = 4;
const METADATA_OVERHEAD_TOKENS = 8;
const BODY_TOKEN_LIMIT = 5000;
const BODY_LINE_LIMIT = 500;

export function estimateTokens(text: string): number {
  return Math.ceil(text.length / CHARS_PER_TOKEN);
}

export function budgetSkill(manifest: SkillManifest): BudgetEntry {
  const metadataTokens = estimateTokens(`${manifest.name}\n${manifest.description}`) + METADATA_OVERHEAD_TOKENS;
  const resourceBytes = sumResourceBytes(manifest.dir);
  return {
    name: manifest.name,
    metadataTokens,
    bodyTokens: estimateTokens(manifest.body),
    resourceBytes,
    bodyLines: manifest.bodyLines,
  };
}

export interface BudgetSummary {
  entries: BudgetEntry[];
  totalMetadataTokens: number;
  totalBodyTokens: number;
  totalResourceBytes: number;
  warnings: string[];
}

export function summarizeBudget(entries: BudgetEntry[]): BudgetSummary {
  const warnings: string[] = [];
  let totalMetadataTokens = 0;
  let totalBodyTokens = 0;
  let totalResourceBytes = 0;

  for (const entry of entries) {
    totalMetadataTokens += entry.metadataTokens;
    totalBodyTokens += entry.bodyTokens;
    totalResourceBytes += entry.resourceBytes;
    if (entry.bodyTokens > BODY_TOKEN_LIMIT) {
      warnings.push(`${entry.name}: body ≈${entry.bodyTokens} tokens exceeds ${BODY_TOKEN_LIMIT}`);
    }
    if (entry.bodyLines > BODY_LINE_LIMIT) {
      warnings.push(`${entry.name}: body has ${entry.bodyLines} lines, over ${BODY_LINE_LIMIT}`);
    }
  }

  return { entries, totalMetadataTokens, totalBodyTokens, totalResourceBytes, warnings };
}

function sumResourceBytes(dir: string): number {
  let total = 0;
  for (const file of walkFiles(dir)) {
    if (basename(file) === "SKILL.md") continue;
    try {
      total += statSync(file).size;
    } catch {
      // A file that vanished mid-walk does not contribute to the budget.
    }
  }
  return total;
}
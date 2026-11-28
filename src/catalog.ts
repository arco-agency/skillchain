import { relative, sep } from "node:path";
import type { SkillManifest } from "./types.js";
import { buildManifest } from "./spec/validate.js";

export interface CatalogEntry {
  name: string;
  path: string;
  description: string;
  license: string | null;
  compatibility: string | null;
}

export interface Catalog {
  schemaVersion: 1;
  entries: CatalogEntry[];
}

export function buildCatalog(skillDirs: string[], root: string): Catalog {
  const entries = skillDirs
    .map((dir) => buildManifest(dir))
    .filter((manifest): manifest is SkillManifest => manifest !== null)
    .map((manifest) => ({
      name: manifest.name,
      path: relative(root, manifest.dir).split(sep).join("/"),
      description: manifest.description,
      license: manifest.license,
      compatibility: manifest.compatibility,
    }))
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  return { schemaVersion: 1, entries };
}

export function serializeCatalog(catalog: Catalog): string {
  return `${JSON.stringify(catalog, null, 2)}\n`;
}
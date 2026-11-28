#!/usr/bin/env node
import { realpathSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { findSkillDirs, pathExists } from "./fsutil.js";
import { buildManifest, validateSkillDir } from "./spec/validate.js";
import { scanSkillDir } from "./scan/engine.js";
import { budgetSkill, summarizeBudget } from "./budget/tokens.js";
import { buildLock, readLock, serializeLock, verifyLock } from "./lock/lockfile.js";
import { validateServerJson } from "./mcp/serverjson.js";
import { applyInstall, planInstall, resolveTargetPath, TARGETS, type TargetName } from "./install/targets.js";
import { formatIssue, summaryLine, toSarif } from "./report/format.js";
import { runDoctor } from "./doctor.js";
import { buildCatalog, serializeCatalog } from "./catalog.js";
import { TOOL_NAME, VERSION } from "./version.js";

type Flags = Record<string, string | boolean>;

const BOOLEAN_FLAGS = new Set(["apply", "force", "json", "help", "version", "verbose"]);

interface ParsedArgs {
  flags: Flags;
  positionals: string[];
}

export function main(argv: string[]): number {
  const { flags, positionals } = parseArgs(argv);
  const command = positionals.shift() ?? "";

  if (flags["version"] === true || command === "version") {
    console.log(`${TOOL_NAME} ${VERSION}`);
    return 0;
  }
  if (flags["help"] === true || command === "help" || command === "") {
    printHelp();
    return command === "" ? 2 : 0;
  }

  switch (command) {
    case "validate":
      return cmdValidate(positionals, flags);
    case "scan":
      return cmdScan(positionals, flags);
    case "budget":
      return cmdBudget(positionals, flags);
    case "lock":
      return cmdLock(positionals, flags);
    case "verify":
      return cmdVerify(positionals, flags);
    case "mcp":
      return cmdMcp(positionals, flags);
    case "install":
      return cmdInstall(flags);
    case "doctor":
      return cmdDoctor();
    case "index":
      return cmdIndex(positionals, flags);
    default:
      console.error(`unknown command: ${command}`);
      printHelp();
      return 2;
  }
}

function cmdValidate(paths: string[], flags: Flags): number {
  const collected = collectSkillDirs(paths);
  if (collected.errors.length > 0) return fail(collected.errors);

  const results = collected.dirs.map((dir) => ({ dir, issues: validateSkillDir(dir) }));
  const all = results.flatMap((result) => result.issues);
  if (flags["json"] === true) {
    console.log(JSON.stringify(results, null, 2));
  } else {
    for (const issue of all) console.log(formatIssue(issue));
    console.log(`validated ${results.length} skill(s): ${summaryLine(all)}`);
  }
  return all.some((issue) => issue.level === "error") ? 1 : 0;
}

function cmdScan(paths: string[], flags: Flags): number {
  const collected = collectSkillDirs(paths);
  if (collected.errors.length > 0) return fail(collected.errors);

  const results = collected.dirs.map((dir) => ({ dir, findings: scanSkillDir(dir) }));
  const all = results.flatMap((result) => result.findings);
  const sarifPath = str(flags, "sarif");
  if (sarifPath !== undefined) {
    writeFileSync(resolve(sarifPath), toSarif(TOOL_NAME, all));
    console.log(`wrote ${sarifPath}: ${summaryLine(all)}`);
  } else if (flags["json"] === true) {
    console.log(JSON.stringify(results, null, 2));
  } else {
    for (const finding of all) console.log(formatIssue(finding));
    console.log(`scanned ${results.length} skill(s): ${summaryLine(all)}`);
  }
  return all.some((issue) => issue.level === "error") ? 1 : 0;
}

function cmdBudget(paths: string[], flags: Flags): number {
  const collected = collectSkillDirs(paths);
  if (collected.errors.length > 0) return fail(collected.errors);

  const manifests = collected.dirs.map((dir) => buildManifest(dir)).filter((manifest) => manifest !== null);
  const summary = summarizeBudget(manifests.map((manifest) => budgetSkill(manifest)));
  if (flags["json"] === true) {
    console.log(JSON.stringify(summary, null, 2));
    return 0;
  }
  for (const entry of summary.entries) {
    console.log(
      `${entry.name.padEnd(32)} metadata≈${entry.metadataTokens}  body≈${entry.bodyTokens}  lines=${entry.bodyLines}  resources=${entry.resourceBytes}B`,
    );
  }
  console.log(
    `total: metadata≈${summary.totalMetadataTokens}, body≈${summary.totalBodyTokens}, resources=${summary.totalResourceBytes}B`,
  );
  for (const warning of summary.warnings) console.log(`WARN  ${warning}`);
  return 0;
}

function cmdLock(paths: string[], flags: Flags): number {
  const collected = collectSkillDirs(paths);
  if (collected.errors.length > 0) return fail(collected.errors);

  const root = resolve(str(flags, "root") ?? process.cwd());
  const lock = buildLock(collected.dirs, root);
  const out = str(flags, "out") ?? "skills.lock.json";
  writeFileSync(resolve(out), serializeLock(lock));
  console.log(`locked ${lock.entries.length} skill(s) -> ${out}`);
  return 0;
}

function cmdVerify(paths: string[], flags: Flags): number {
  const lockPath = paths[0] ?? "skills.lock.json";
  const root = resolve(str(flags, "root") ?? process.cwd());
  let lock;
  try {
    lock = readLock(resolve(lockPath));
  } catch (error) {
    return fail([String(error)]);
  }
  const drift = verifyLock(lock, root);
  if (flags["json"] === true) console.log(JSON.stringify(drift, null, 2));
  else if (drift.length === 0) console.log(`verified ${lock.entries.length} skill(s): no drift`);
  else for (const item of drift) console.log(`DRIFT ${item.name}  ${item.path}  ${item.expected} -> ${item.actual}`);
  return drift.length === 0 ? 0 : 1;
}

function cmdMcp(paths: string[], flags: Flags): number {
  const sub = paths[0];
  const file = paths[1];
  if ((sub !== "validate" && sub !== "ingest") || file === undefined) {
    return fail(["usage: skillchain mcp validate|ingest <server.json>"]);
  }
  const issues = validateServerJson(resolve(file));
  const errors = issues.filter((issue) => issue.level === "error");
  if (flags["json"] === true) console.log(JSON.stringify(issues, null, 2));
  else for (const issue of issues) console.log(formatIssue(issue));
  if (errors.length > 0) return 1;
  if (sub === "ingest" && flags["json"] !== true) console.log(`ingested ${file}`);
  return 0;
}

function cmdInstall(flags: Flags): number {
  const from = str(flags, "from");
  const targetName = (str(flags, "target") ?? "agents") as TargetName;
  if (from === undefined) return fail(["usage: skillchain install --from skills.lock.json --target agents|qoder|claude"]);
  if (!(targetName in TARGETS)) return fail([`unknown target: ${targetName}`]);

  const root = resolve(str(flags, "root") ?? process.cwd());
  let lock;
  try {
    lock = readLock(resolve(from));
  } catch (error) {
    return fail([String(error)]);
  }

  const targetPath = resolveTargetPath(targetName);
  const plan = planInstall(lock, root, targetPath);
  for (const item of plan.items) console.log(`${item.action.padEnd(6)} ${item.name} -> ${item.to}`);
  if (plan.errors.length > 0) return fail(plan.errors);

  if (flags["apply"] === true) {
    applyInstall(plan, { force: flags["force"] === true });
    console.log(`applied ${plan.items.filter((item) => item.action !== "skip").length} change(s) to ${targetPath}`);
  } else {
    console.log("dry run; pass --apply to write");
  }
  return 0;
}

function cmdDoctor(): number {
  const items = runDoctor();
  for (const item of items) console.log(`${item.ok ? "ok  " : "FAIL"} ${item.name}  ${item.detail}`);
  return items.every((item) => item.ok) ? 0 : 1;
}

function cmdIndex(paths: string[], flags: Flags): number {
  const collected = collectSkillDirs(paths);
  if (collected.errors.length > 0) return fail(collected.errors);

  const root = resolve(str(flags, "root") ?? process.cwd());
  const out = str(flags, "out") ?? "catalog.json";
  writeFileSync(resolve(out), serializeCatalog(buildCatalog(collected.dirs, root)));
  console.log(`wrote ${out} with ${collected.dirs.length} entry(ies)`);
  return 0;
}

function collectSkillDirs(paths: string[]): { dirs: string[]; errors: string[] } {
  const dirs = new Set<string>();
  const errors: string[] = [];
  const targets = paths.length > 0 ? paths : ["."];

  for (const path of targets) {
    const abs = resolve(path);
    if (!pathExists(abs)) {
      errors.push(`path not found: ${path}`);
      continue;
    }
    const found = findSkillDirs(abs);
    if (found.length === 0) errors.push(`no SKILL.md found under ${path}`);
    for (const dir of found) dirs.add(dir);
  }

  return { dirs: [...dirs].sort(), errors };
}

function parseArgs(argv: string[]): ParsedArgs {
  const flags: Flags = {};
  const positionals: string[] = [];

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === undefined) continue;

    if (arg === "-h") {
      flags["help"] = true;
      continue;
    }
    if (arg === "-v") {
      flags["version"] = true;
      continue;
    }
    if (arg === "-o") {
      flags["out"] = argv[index + 1] ?? "";
      index += 1;
      continue;
    }
    if (arg.startsWith("--")) {
      const body = arg.slice(2);
      const equals = body.indexOf("=");
      if (equals >= 0) {
        flags[body.slice(0, equals)] = body.slice(equals + 1);
        continue;
      }
      if (BOOLEAN_FLAGS.has(body)) {
        flags[body] = true;
        continue;
      }
      const next = argv[index + 1];
      if (next !== undefined && !next.startsWith("-")) {
        flags[body] = next;
        index += 1;
      } else {
        flags[body] = true;
      }
      continue;
    }
    positionals.push(arg);
  }

  return { flags, positionals };
}

function str(flags: Flags, key: string): string | undefined {
  const value = flags[key];
  return typeof value === "string" ? value : undefined;
}

function fail(messages: string[]): number {
  for (const message of messages) console.error(message);
  return 2;
}

function printHelp(): void {
  console.log(`skillchain ${VERSION} — supply-chain toolkit for agent capabilities

usage: skillchain <command> [paths...] [flags]

commands:
  validate [paths]                       Agent Skills spec conformance
  scan [paths] [--json|--sarif FILE]     security scan
  budget [paths] [--json]                token and line estimate
  lock [paths] [-o FILE] [--root DIR]    write a deterministic lockfile
  verify [lockfile] [--root DIR]         fail on drift
  mcp validate|ingest <server.json>      MCP server.json check
  install --from LOCK --target T [--apply] [--force]
  index [paths] [-o FILE]                write a capability catalog
  doctor                                 environment check

flags: --json --sarif FILE --root DIR -o FILE --apply --force --help --version`);
}

if (process.argv[1] !== undefined && isEntrypoint(process.argv[1])) {
  process.exitCode = main(process.argv.slice(2));
}

function isEntrypoint(scriptPath: string): boolean {
  try {
    return realpathSync(scriptPath) === fileURLToPath(import.meta.url);
  } catch {
    return false;
  }
}
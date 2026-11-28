import { readFileSync } from "node:fs";
import type { Issue } from "../types.js";

const OFFICIAL_SCHEMA = /modelcontextprotocol/;

/** Validates the parts of an MCP `server.json` that this tool depends on. */
export function validateServerJson(path: string): Issue[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(path, "utf8"));
  } catch (error) {
    return [{ code: "mcp/json", level: "error", path, message: `invalid JSON: ${String(error)}` }];
  }

  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return [{ code: "mcp/root", level: "error", path, message: "server.json must be an object" }];
  }

  const server = parsed as Record<string, unknown>;
  const issues: Issue[] = [];

  if (typeof server["name"] !== "string" || server["name"].trim() === "") {
    issues.push({ code: "mcp/name-required", level: "error", path, message: "`name` is required" });
  }
  if (typeof server["description"] !== "string" || server["description"].trim() === "") {
    issues.push({ code: "mcp/description-required", level: "error", path, message: "`description` is required" });
  }
  if (server["version"] !== undefined && typeof server["version"] !== "string") {
    issues.push({ code: "mcp/version-type", level: "error", path, message: "`version` must be a string" });
  }

  const packages = server["packages"];
  const remotes = server["remotes"];
  const hasPackages = Array.isArray(packages) && packages.length > 0;
  const hasRemotes = Array.isArray(remotes) && remotes.length > 0;
  if (!hasPackages && !hasRemotes) {
    issues.push({ code: "mcp/transport-required", level: "error", path, message: "one of `packages` or `remotes` is required" });
  }

  if (hasPackages) {
    (packages as unknown[]).forEach((entry, index) => {
      if (typeof entry !== "object" || entry === null) {
        issues.push({ code: "mcp/package-shape", level: "error", path, message: `packages[${index}] must be an object` });
        return;
      }
      const pkg = entry as Record<string, unknown>;
      if (typeof pkg["registryType"] !== "string") {
        issues.push({ code: "mcp/package-registry", level: "error", path, message: `packages[${index}].registryType is required` });
      }
      if (typeof pkg["identifier"] !== "string") {
        issues.push({ code: "mcp/package-identifier", level: "error", path, message: `packages[${index}].identifier is required` });
      }
    });
  }

  if (hasRemotes) {
    (remotes as unknown[]).forEach((entry, index) => {
      if (typeof entry !== "object" || entry === null) {
        issues.push({ code: "mcp/remote-shape", level: "error", path, message: `remotes[${index}] must be an object` });
        return;
      }
      const remote = entry as Record<string, unknown>;
      if (typeof remote["url"] !== "string") {
        issues.push({ code: "mcp/remote-url", level: "error", path, message: `remotes[${index}].url is required` });
      }
    });
  }

  const schema = server["$schema"];
  if (typeof schema === "string" && !OFFICIAL_SCHEMA.test(schema)) {
    issues.push({ code: "mcp/schema-url", level: "info", path, message: "`$schema` does not point at the official MCP schema" });
  }

  return issues;
}
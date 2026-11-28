import { afterEach, describe, expect, test } from "bun:test";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { cleanup, tempDir } from "./helpers.js";
import { validateServerJson } from "../src/mcp/serverjson.js";

const dirs: string[] = [];
afterEach(() => {
  while (dirs.length > 0) cleanup(dirs.pop() as string);
});

function serverFile(content: unknown): string {
  const dir = tempDir();
  dirs.push(dir);
  const path = join(dir, "server.json");
  writeFileSync(path, typeof content === "string" ? content : JSON.stringify(content));
  return path;
}

describe("mcp server.json", () => {
  test("accepts a package-based server", () => {
    const path = serverFile({
      name: "io.example/demo",
      description: "demo server",
      version: "1.0.0",
      packages: [{ registryType: "npm", identifier: "@example/demo" }],
    });
    expect(validateServerJson(path).filter((issue) => issue.level === "error")).toEqual([]);
  });

  test("accepts a remote-based server", () => {
    const path = serverFile({
      name: "io.example/demo",
      description: "demo server",
      remotes: [{ type: "sse", url: "https://example.test/sse" }],
    });
    expect(validateServerJson(path).filter((issue) => issue.level === "error")).toEqual([]);
  });

  test("requires a transport", () => {
    const path = serverFile({ name: "io.example/demo", description: "demo" });
    expect(validateServerJson(path).map((issue) => issue.code)).toContain("mcp/transport-required");
  });

  test("reports invalid JSON", () => {
    const path = serverFile("{ not json");
    expect(validateServerJson(path)[0]?.code).toBe("mcp/json");
  });
});
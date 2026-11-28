import type { Issue } from "../types.js";
import { countLevels } from "../types.js";
import { VERSION } from "../version.js";

export function formatIssue(issue: Issue): string {
  const location = issue.line === undefined ? issue.path : `${issue.path}:${issue.line}`;
  return `${issue.level.toUpperCase().padEnd(5)} ${issue.code}  ${location}  ${issue.message}`;
}

export function summaryLine(issues: Issue[]): string {
  const { errors, warnings } = countLevels(issues);
  return `${errors} error(s), ${warnings} warning(s)`;
}

export function toSarif(tool: string, issues: Issue[]): string {
  const rules = [...new Map(issues.map((issue) => [issue.code, issue.code])).keys()].map((code) => ({ id: code }));
  const results = issues.map((issue) => ({
    ruleId: issue.code,
    level: issue.level === "error" ? "error" : issue.level === "warn" ? "warning" : "note",
    message: { text: issue.message },
    locations: [
      {
        physicalLocation: {
          artifactLocation: { uri: issue.path },
          ...(issue.line === undefined ? {} : { region: { startLine: issue.line } }),
        },
      },
    ],
  }));

  return `${JSON.stringify(
    {
      $schema: "https://json.schemastore.org/sarif-2.1.0.json",
      version: "2.1.0",
      runs: [{ tool: { driver: { name: tool, version: VERSION, rules } }, results }],
    },
    null,
    2,
  )}\n`;
}
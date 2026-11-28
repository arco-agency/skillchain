# skillchain

Supply-chain toolkit for agent capabilities: **validate, scan, budget, lock and install**
[Agent Skills](https://agentskills.io/specification) and [MCP servers](https://github.com/modelcontextprotocol/registry).

Existing tools each solve one slice: the Agent Skills spec ships a validator, the official MCP
Registry publishes servers, a handful of scanners flag risks. `skillchain` connects them into a
reproducible supply chain with a deterministic lockfile and drift detection, so a set of
capabilities can be reviewed, pinned and installed the same way dependencies are.

## Why

Agent skills and MCP servers are executable trust. Today many are copy-pasted by hand, with no
pinned version, no content hash, no security review and no way to tell whether the copy you run
is the one that was reviewed. `skillchain` treats capabilities as artifacts:

```
validate -> scan -> budget -> lock -> install -> verify
```

- **validate** — conformance with the Agent Skills spec (`name`, `description`, directory match)
  and a subset of the MCP `server.json` schema.
- **scan** — prompt injection and invisible characters, leaked secrets, dangerous shell,
  over-broad `allowed-tools`, unpinned remote fetches. JSON and SARIF output.
- **budget** — token and line estimate per skill and for the whole set (progressive disclosure).
- **lock** — deterministic `skills.lock.json`: folder hash, license, source and commit when
  recorded, plus validation and scan summaries.
- **install** — materialize a locked set into a harness (`agents`, `qoder`, `claude`). Dry-run
  by default; `--apply` writes.
- **verify** — recompute hashes and fail on drift or tampering.

## Install

```bash
npm install -g @arco-agency/skillchain   # or: bunx @arco-agency/skillchain --help
```

## Usage

```bash
skillchain validate skills/                 # spec conformance
skillchain scan skills/ --sarif report.sarif
skillchain budget skills/
skillchain lock skills/ -o skills.lock.json
skillchain verify skills.lock.json
skillchain mcp validate server.json
skillchain install --from skills.lock.json --target claude          # dry-run
skillchain install --from skills.lock.json --target claude --apply  # write
skillchain doctor
```

Commands exit non-zero when they find errors, so they can gate CI.

## Standards

`skillchain` composes with existing formats instead of inventing new ones:

- Skills follow the [Agent Skills specification](https://agentskills.io/specification).
- MCP servers follow the [official `server.json` schema](https://github.com/modelcontextprotocol/registry).
- The novel artifact is `skills.lock.json`, a deterministic lock with content hashes.

## Scope and non-goals

This is a local supply-chain and CI tool, not a marketplace or a hosted registry. It does not
run skills, rank them, or phone home. Every check runs offline on files you point it at.

## License

MIT
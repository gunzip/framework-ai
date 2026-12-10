# framework-ai

A coding-agent skill that writes PagoPA PDND data contracts: the `dc-*.yaml` files describing a Data Lake table according to the [specification](https://github.com/pagopa/pdnd-data-contract-specification), which the [official lint](https://github.com/pagopa/pdnd-data-contract-cli) has to accept.

The agent does not guess. Every field comes from a source it read — a migration, an ORM entity, an Avro schema, another contract in the same repository — and ends up in the summary as `file:line`. What the sources cannot say becomes a question for the user. That is why this is a skill and not a service: the value lives in the codebase the agent runs in.

## How it is used

Inside the product repository, with the skill installed:

```text
Write the data contract for the table created by db/migration/V42__eservice_export.sql,
save it under data-contracts/ and verify it.
```

The agent reads the migration and the code using it, asks one round of questions about what the code cannot say (domain, owner, retention, which columns are PII), writes the contract, runs `check` and closes with the questions still open. When the contract already exists, ask it to update or review the file: the skill verifies that it still matches the real schema and that examples and Avro have not fallen behind.

## What is in here

```text
plugins/pdnd/
├── plugin.json
└── skills/pdnd-data-contract/
    ├── SKILL.md                  # the five steps: scan, interview, draft, validate, deliver
    ├── references/
    │   ├── spec.md               # file sections, required fields, types, constraints
    │   ├── governance.md         # PagoPA rules and the review checklist
    │   └── example-minimal.yaml  # a compliant, commented contract
    ├── scripts/pdnd-dc.cjs       # validator, self-contained bundle (nothing to install)
    └── evals/evals.json          # four cases in the harbor-bench format used by pagopa/dx
```

## The commands

| Command | What it does |
| --- | --- |
| `check <file...>` | Checks one or more contracts and prints findings by severity and area. `--json` for the detail, `--strict` to treat warnings as errors. |
| `breaking <old> <file>` | Compares two versions and reports what breaks for consumers. `<old>` is a git ref (`origin/main`) or a `.yaml` file. |
| `doctor` | Reports the prerequisites: `git` and the official CLI. |

`check` exits 0 with no errors, 1 with errors, 2 on usage problems. It covers fields and `pii`, partitioning, Avro schema, CSV and JSON examples, quality, servicelevels, servers and internal references.

The rules you cannot read off the file — one contract per table, field standards, how to answer a review — live in `references/`.

## Install

With the GitHub Copilot app, add this repository as a plugin marketplace and install `pdnd`:

```bash
copilot plugin marketplace add gunzip/framework-ai
copilot plugin install pdnd@framework-ai
```

To try the skill without installing it, copy `plugins/pdnd/skills/pdnd-data-contract/` into your agent's skills folder (`~/.agents/skills/` for Copilot CLI and Claude Code, `.github/skills/` for a repository).

The official lint is optional but recommended. It is not on public PyPI, so whoever can reach the PagoPA index installs it with `pip install pdnd-data-contract-cli`; everyone else from source, with the version pinned. Either way it needs Python 3.10 or newer, and `uv tool install --python 3.12` covers machines whose system Python is older:

```bash
pip install "pdnd-data-contract-cli @ git+https://github.com/pagopa/pdnd-data-contract-cli@pdnd_datacontract_cli_v0.1.9"
```

Then `pdnd-data-contract-cli lint dc-<entity>.yaml`. On 0.1.9 `--version` and `--help` exit 1 with a traceback while `lint` works, so use a lint to confirm the install. Without the CLI the skill relies on the bundled validator, and `doctor` tells you so.

## Development

Node 24 runs the TypeScript tests with no intermediate build.

```bash
npm install
npm test          # node --test test/*.test.ts
npm run typecheck
npm run build     # regenerates plugins/pdnd/skills/pdnd-data-contract/scripts/pdnd-dc.cjs
npm run build:check  # fails when the committed bundle is stale
```

The bundle is committed: regenerate it after any change in `src/`, or the distributed skill keeps the previous version.

The evals follow the [harbor-bench](https://github.com/pagopa/dx/tree/main/apps/harbor-bench) format and run with that CLI:

```bash
harbor-bench convert --scan-root plugins --out .harbor --config-out .harbor/config.yaml
harbor-bench compare plugins/pdnd/skills/pdnd-data-contract <ref> --token "$(gh auth token)"
```

## Where it comes from

It replaces the `pagopa/pdnd-ai-bb-datacontractagent` SaaS: the structural checks are the same, ported to TypeScript, with no service to maintain and no API key to pay for, and with the agent working inside the codebase of whoever writes the contract.

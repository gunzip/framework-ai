---
name: pdnd-data-contract
description: Writes, updates and reviews PagoPA data contracts (`dc-<entity>.yaml` of the pdnd-data-contract-specification) by grounding fields and types in the consumer's own codebase, then validating them with the bundled scripts and with pdnd-data-contract-cli. Use it to create a data contract, update one after a schema change, validate or review a `dc-*.yaml`, or prepare its pull request.
---

# PagoPA data contract

A data contract (`dc-<entity>.yaml`) describes a Data Lake table: logical fields, physical table, Avro schema, examples, quality checks, service levels. Its worth comes from being **anchored**: every name, type and constraint comes from a source you read — a migration, an ORM model, a DDL, an Avro schema, an explicit answer from the user. What is not anchored is a **gap**, and a gap closes with a question, never with a plausible guess.

## 1. Scan

Find the real schema before opening the file. Sources, in order of authority: migrations and DDL, ORM models or entities, an already versioned Avro/protobuf schema, ingestion configuration, documentation (Confluence or Jira through MCP, when available), other `dc-*.yaml` files in the same repository.

For the table you have to describe, record field by field the physical name, type, nullability, key, enum and constraints; record separately the partition, the technical fields added by ingestion, and the full name of the physical table (`db.table_schema`).

**Done when** every field you are about to write has a citable source as `file:line`, and the gaps are listed.

## 2. Interview

Ask only what the code cannot say: domain, subdomain and entity for the id, owner and contact, status, availability, retention, whether the contract describes an ingestion or a table already on the Data Lake, which columns are PII and with which classification. Group the questions into a single round and, where the repository narrows the options, offer them as choices.

**Done when** every gap from the scan has an explicit answer, or appears as "unavailable" in the final summary.

## 3. Draft

Work in this order: `id` and `info`, then `models` with their `fields`, `target_tables` with technicalFields and partition, `schema` Avro, `examples`, `quality`, `servicelevels`, finally `servers` and `terms`.

The shape of each section, the allowed types and the per-type constraints are in `references/spec.md`. The PagoPA rules the lint does not check — one contract per table, technicalFields, PII and classification, `tableName` and `id` patterns — are in `references/governance.md`.

**Done when** every section present is justified by a source, every leaf field has `type`, `description` and `pii`, and no field exists just because "a contract usually has one".

## 4. Validate

The scripts live in `scripts/`, next to this file: run the commands from the skill folder.

```bash
node scripts/pdnd-dc.cjs check dc-<entity>.yaml
```

It checks fields, partitioning, Avro schema, examples, quality and servicelevels; `--json` gives the detail, `--strict` treats warnings as errors. Then the specification's official lint:

```bash
pdnd-data-contract-cli lint dc-<entity>.yaml
```

The official CLI is not on public PyPI, and it needs Python 3.10 or newer. From the PagoPA index: `pip install pdnd-data-contract-cli`. From source, with the version pinned:

```bash
pip install "pdnd-data-contract-cli @ git+https://github.com/pagopa/pdnd-data-contract-cli@pdnd_datacontract_cli_v0.1.9"
```

When the system Python is older than 3.10, `uv` builds the tool on a newer interpreter:

```bash
uv tool install --python 3.12 "pdnd-data-contract-cli @ git+https://github.com/pagopa/pdnd-data-contract-cli@pdnd_datacontract_cli_v0.1.9"
```

On 0.1.9 `--version` and `--help` exit 1 with a traceback, `lint` does not: confirm the install with a lint, not a version. `node scripts/pdnd-dc.cjs doctor` reports whether the CLI is missing. When it is, `check` is the verification you have, and the summary says so, rather than presenting the contract as validated against the specification.

For breaking changes between two versions: `node scripts/pdnd-dc.cjs breaking <ref> dc-<entity>.yaml` compares against a git ref, `breaking old.yaml new.yaml` against a file already in the workspace. A removed or renamed field, a changed type, a `required` turned `true` break consumers and belong in the pull request description, not in a post-merge discovery. Without the official CLI you can read both versions and state what breaks, declaring the comparison as manual.

**Done when** `check` exits 0 on the latest version of the file and, when the CLI is installed, `lint` does too. A warning you choose to keep has one line of justification in the summary.

## 5. Deliver

The contract is committed together with the schema change that made it necessary, so the two never drift apart. When the data contract lives in another repository — `pagopa/pdnd-data-contracts` for Data Lake entity contracts — open the pull request there with `gh` and leave the origin repository untouched.

**Done when** the file is committed, the verification from step 4 is green on the latest version, and the pull request description lists where every non-obvious field comes from, the decisions the user made, and the gaps left open.

## Reviewing an existing contract

For a `dc-*.yaml` that already exists, steps 1 and 2 become reading the file and its sources: verify that every field still matches the real schema, that examples and Avro are aligned, and that the references (`quality.dataset`, `examples[].model`, `servicelevels`) point at what the contract declares. The shared checklist is in `references/governance.md`; steps 4 and 5 stay identical.

## References

- `references/spec.md` — file sections, required fields, allowed types, per-type constraints, example formats, quality, servicelevels. Read it when you write or fix any section.
- `references/governance.md` — PagoPA rules and the review checklist. Read it before declaring a contract finished, and when reviewing an existing file.
- `references/example-minimal.yaml` — a compliant, commented contract, as a starting point for the shape.

For the formal detail the source is `datacontract.schema.json` in the `pagopa/pdnd-data-contract-specification` repository: if a rule in these references and your memory of the specification diverge, the references win, and when in doubt read the schema.

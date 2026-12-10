# Rules and review

Organisation rules the structural check does not cover, plus the checklist to apply before declaring a contract finished or reviewing an existing one.

## Rules

**One contract, one table.** `target_tables` has a single entry. The specification allows more, but one contract per table keeps quality checks, service levels, examples and ownership together. If you find several tables, which one to keep is the user's call: ask, do not decide.

**PII and classification.** `pii` is required on every field that carries a value; a container does not declare it, the leaves inside it do. A `pii: true` field cannot be `classification: public`: personal data is not public. The combination is almost always an oversight, and it is fixed before delivery.

**Technical fields are peers of logical fields.** The `technicalFields` of `target_tables` are top-level columns of the physical table, not nested fields of a logical one. Write them in the same shape as a model field, and use them like any other in partitioning, service levels and quality examples. When you list "every column", merge `fields` and `technicalFields`.

**References stay inside the contract.** `quality.dataset` is one of the contract's tables and `examples[].model` one of its models. A value pointing outside describes a table the contract does not declare. The name after `checks for` is a **model**, not a table: the official lint resolves it against `models`, so `checks for silver_eservice` fails where `dataset: db_interop.silver_eservice` succeeds.

**A JSON example holds one object.** The official lint parses `examples[].data` of kind `json` as a single document and reads its keys, so an array or one record per line fails there. Several records belong in a `csv` example. `servers[].format: json` with `delimiter: new_line` describes how the data travels, not how the example is written.

**Names.** File `dc-<entity>.yaml` in kebab-case. `id` as `urn:domain:subdomain:entity`, all kebab-case. `tableName` as `<db>.<layer>_<table>`, with `layer` among `gold`, `silver`, `bronze` and `diamond`.

**One field, one source.** Every field of the contract matches a real column and comes from a source you read: a migration, a DDL, an entity, an Avro schema, or an answer from the user. A field added out of assumed completeness is a field somebody will consume and that does not exist.

**The contract follows the schema.** When a migration changes a column, the contract changes in the same commit, together with Avro and examples. A contract describing a previous version is worse than a missing contract, because consumers trust it.

## Field standards

Some field names have a standard shape in the organisation. When a contract field matches or resembles one of these, align its type, pattern and example.

| Field | Type | Pattern | Example | Notes |
| --- | --- | --- | --- | --- |
| `IUN` | `string` | `^[A-Z]{4}-[A-Z]{4}-[A-Z]{4}-[0-9]{6}-[A-Z]-[0-9]$` | `ABCD-EFGH-ILMN-202401-X-1` | unique identifier of a SEND notification; the pattern is pending confirmation from data platform governance, so propose it and do not impose it |

## Review

Walk the checklist in order and note, for each item, whether it holds or what is missing. Separate what breaks from what improves: the two lists do not mix.

**Fix** — the contract is wrong or stays ambiguous:

- a missing required item: `dataContractSpecification`, `id`, `info` with `title`, `version`, `owner`, `contact`, and `pii` on every leaf field;
- a contract field that does not exist in the real schema, or a column that exists in the schema and is missing from the contract;
- a type that does not match the column, or a constraint applied to a type that does not admit it (lengths on a number, minimums on a string);
- `id` or `tableName` outside their pattern;
- `quality.dataset` or `examples[].model` pointing outside the contract, or a `checks for` header naming something that is not a model;
- `partitionBy`, `timestampField`, `lastUpdateField`, the `updates` and `deletes` fields naming columns that do not exist;
- Avro disagreeing with the fields, or examples violating the declared type;
- a JSON example that is not one object, or a CSV example missing the records the JSON one cannot carry;
- `pii: true` with `classification: public`;
- more than one `target_tables`, or a field with no source.

**Improve** — the contract is correct but reads worse:

- a `description` repeating the field name instead of explaining the meaning;
- a missing `title` where the column name is cryptic or abbreviated;
- a missing `enum` on a column with a known closed set of values;
- a missing `references` on an obvious foreign key;
- an unrepresentative or placeholder `example` (`TODO`, `xxx`, `lorem`);
- service levels missing or generic where the delivery has a real cadence;
- examples with a single row, when the real table has distinct cases.

Close the review with the two lists kept apart and, for every item, the current value and the proposed one. An "improve" item the user already dismissed does not come back.

## Breaking changes for consumers

A delivered contract is an interface. These break whoever consumes it:

- removing or renaming a field;
- changing the type of a field;
- turning `required` from `false` to `true`;
- tightening `enum`, `minLength`, `maxLength`, `pattern`, `minimum`, `maximum` on values that used to pass;
- changing `model` or `tableName`;
- changing the type of an example consumers use as a parsing reference.

Adding fields, widening a set, introducing a new model or a new example do not break. When the change breaks, the contract takes a new `info.version` and the pull request says so: consumers know what awaits them before they upgrade. `node scripts/pdnd-dc.cjs breaking <ref> dc-<entity>.yaml` compares against the base branch and recognises the mechanical breaks on its own.

## How to answer a review

Every item says where to look, what is wrong with the current value, and which value to put there. When the fix needs a decision — which table to keep, whether a choice was deliberate, which URL is the real one — ask the question instead of choosing. Do not quote the specification from memory: if a rule is not in these two files, verify it against the schema before using it.

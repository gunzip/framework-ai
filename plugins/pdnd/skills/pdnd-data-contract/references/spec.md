# Data contract specification

Shape of the `dc-<entity>.yaml` file. The file name is kebab-case and `entity` is the one imported into or exported from the Data Lake. The canonical source is `datacontract.schema.json` in `pagopa/pdnd-data-contract-specification`: this page holds the shape to write, the schema is the truth when in doubt.

## Top-level object

| Field | Type | Requirement |
| --- | --- | --- |
| `dataContractSpecification` | string | **required**, specification version: `0.10.1` or `0.9.3` |
| `id` | string | **required**, URN `urn:domain:subdomain:entity` in kebab-case, unique company-wide |
| `info` | Info object | **required** |
| `servers` | map of Server objects | optional |
| `terms` | Terms object | optional |
| `models` | map of Model objects | optional |
| `definitions` | map of Definition objects | optional |
| `schema` | Schema object | optional |
| `examples` | list of Example objects | optional |
| `servicelevels` | Service Levels object | optional |
| `quality` | Quality object | optional |
| `links` | map string→string | optional |
| `tags` | list of strings | optional |

`id` follows `^urn:([a-z0-9]+(-[a-z0-9]+)*):([a-z0-9]+(-[a-z0-9]+)*):([a-z0-9]+(-[a-z0-9]+)*)$`. Example: domain `data-lake`, subdomain `subdomain-test`, entity `example-entity` → `urn:data-lake:subdomain-test:example-entity`.

## Info

`title`, `version`, `owner` and `contact` are required. `status` and `description` are optional.

`version` is the version of the document, not of the specification or of the data product. `status` comes from this list: `proposed`, `in development`, `active`, `deprecated`, `retired`.

## Contact

`name`, `url`, `email`: all optional, but `url` must be a valid URL and `email` a valid address. A contract whose contact does not answer is not a contract: use the real team or channel.

## Server

`type` is required. The fields that follow depend on the type; the supported types are `s3`, `azure`, `postgres`, `oracle`, `kafka`, `sftp`, `api`, `impala`, `kinesis`. Every server also accepts optional `description` and `environment`.

You need one server per environment exposing the data (usually `collaudo` and `produzione`). The fields that matter for a delivery onto object storage are `location`, `format` and `delimiter`:

- `format`: `json`, `csv`, `parquet`, `delta`, ...
- `delimiter`: for `json` it is `new_line` (NDJSON) or `array`; for `csv` it is the separator character. A `format: json` without `delimiter` leaves the format ambiguous and the check reports it.

An `api` server needs `location` (the base URL) and, when present, the authentication `type`; a `kafka` server needs the host list and the topic; a database needs the database name and the schema name.

## Terms

`usage` describes how the data may be used (free text), `noticePeriod` the contractual notice as an ISO 8601 duration (for example `P1M`), `limitations` the limits, `billing` and `policies` the commercial and policy aspects. Write `usage` concretely — what comes out, how often, within which limits — not as a generic formula.

## Model

The map key is the model name and matches the logical table name: name it after the table without the database prefix, `silver_eservice` for `db_interop.silver_eservice`, so `checks for` and `dataset` stay readable and distinct (see Quality). Fields: `type` (`table` by default, or `view`, `object`), `description`, `title`, `fields`, `config`.

`target_tables` (a list of objects with a required `tableName`) describes the physical table:

| Field | Content |
| --- | --- |
| `tableName` | `<db>.<layer>_<table>`, with `layer` in `gold`, `silver`, `bronze`, `diamond` — pattern `^[a-zA-Z0-9_]+\.(gold\|silver\|bronze\|diamond)_[a-zA-Z0-9_]+$` |
| `dbName` | name of the physical database |
| `technicalFields` | map of technical fields, shaped like a model field |
| `partitionBy` | list of `{field, type}` — `field` must be a column of the table, technical or logical; optional `extraction` (`year`, `month`, `week`, `day`) and `source` for the originating field |
| `partitionType` | `hidden` or `physical` |
| `storageTarget` | `{type, storage, path}` plus `provider`, `region`, `options` |

## Field

The map key is the field name, which is the physical column name.

Required: `pii` on every field carrying a value. Containers (`object`, `record`, `struct`, `array`, `map`, or a field with `fields`/`items`/`keys`/`values`) do not declare it: the leaf does. Strongly expected: `type`, `description`.

| Field | Notes |
| --- | --- |
| `type` | a type from the list at the bottom |
| `title` | readable name when the column name is cryptic |
| `description` | meaning of the data, not a translation of the name |
| `enum` | list of allowed values |
| `required` | defaults to `false`; set it to `true` only when the column does not admit null |
| `primary` | primary key, defaults to `false` |
| `unique` | unique value, defaults to `false` |
| `references` | `model.field` of another model, for a foreign key |
| `format` | `email`, `uri`, `uuid` — string types only |
| `example` | **always a string**, even for numbers and booleans: `example: "true"`, `example: "600"` |
| `pii` | required on leaves; `true` when the field holds personal data |
| `classification` | `sensitive`, `restricted`, `internal`, `public` |
| `tags` | list of strings; see the standard tags below |
| `config` | `avroType`, `avroLogicalType` and other key-value pairs |
| `fields` / `items` / `keys` / `values` | nesting: objects for `object`/`record`/`struct`, `items` for `array`, `keys` and `values` for `map` |

Constraints are tied to the type, and applying them to the wrong type is an error:

- `minLength`, `maxLength`, `pattern`, `format`: `string`, `text`, `varchar` only.
- `minimum`, `maximum`, `exclusiveMinimum`, `exclusiveMaximum`, `precision`, `scale`: numeric types only.

`precision` defaults to 38 and `scale` to 0. Do not repeat the field name in `title` or `description`: when the only value added is the name again, drop the `title`.

## Definition

Shared definitions, referenced from a field with `$ref: "#/definitions/<name>"`. `type` is required; then `title`, `description`, `enum`, `format`, the length and range constraints and nested `$ref`s, under the same per-type rules as fields. Worth it when two models share the same structure or the same standard field.

## Avro schema

```yaml
schema:
  type: avro          # the only supported value
  specification:
    models:
      - silver_eservice: |-
          {"type": "record", "name": "SilverEservice", "namespace": "...", "fields": [...]}
```

One entry per model, key equal to the model name. The record `name` inside the JSON is independent of that key and convention has it PascalCase, so the model `eservice` carries `"name": "Eservice"`. The JSON must agree with the fields: same names, compatible types (`string`, `int`, `long`, `boolean`, `double`, ...), `["null", "T"]` with `"default": null` for fields that are not `required`.

## Examples

Every entry has `type` (`csv`, `json`, `yaml`, `custom`), `model` (a model of the contract) and `data`. `description` is optional.

- `csv`: the first row is the header with the column names, every following row has the same number of values.
- `json`: one JSON object, not a list and not one object per line; the keys must exist in the model fields and the values must match the declared type. The official lint parses `data` with `json.loads` and calls `.keys()` on the result, so an array fails with `'list' object has no attribute 'keys'` and NDJSON with `Extra data: line 2 column 1`. To show several records, add a `csv` example; `servers[].format: json` with `delimiter: new_line` describes the delivery and says nothing about the shape of an example.
- `yaml`: a YAML document with the same key-to-model correspondence.

Examples are what consumers read first and what the check compares against the fields: regenerate them when the schema changes, never leave them behind.

## Quality

`type: SodaCL` with a `specification` holding the text of a `checks.yml`, plus a `dataset` naming the table the checks run on. `specification` is a **string**, written as a block scalar: the published `datacontract.schema.json` declares it `oneOf: [string]`, so a YAML map of checks fails validation with `data.quality.specification must be valid exactly by one definition`. `dataset` is the physical table of the contract (`target_tables[].tableName`); any other value points the checks at a table the contract does not describe.

The name after `checks for` is not that dataset: the official lint resolves it against the **model names** of the contract and rejects the file when it finds none (`unknown model '<name>'`). A physical table that starts with the database (`db_interop.silver_eservice`) is therefore never a valid header, and neither is a table declared only under `target_tables`. The two names stay distinct: the header addresses a model, `dataset` addresses a table.

```yaml
models:
  silver_eservice:
    # ...
    target_tables:
      - tableName: db_interop.silver_eservice
quality:
  type: SodaCL
  specification: |-
    checks for silver_eservice:
      - row_count > 0
      - missing_count(id) = 0
  dataset: db_interop.silver_eservice
```

## Service levels

Every entry is an object with an optional `description` and measurable fields.

| Entry | Fields |
| --- | --- |
| `availability` | `percentage` (for example `99.9%`) |
| `retention` | `period` (simple duration or ISO 8601), `unlimited`, `timestampField` |
| `latency` | `threshold`, `sourceTimestampField`, `processedTimestampField` |
| `freshness` | `threshold`, `timestampField` |
| `frequency` | `type` (`batch`, `micro-batching`, `streaming`, `manual`), `interval`, `cron` |
| `support` | `time`, `responseTime` |
| `backup` | `interval`, `cron`, `recoveryTime`, `recoveryPoint` |
| `growth` | `rate` (for example `1000 record/day`), `size` |
| `updates` | `fields`, `lastUpdateField` |
| `deletes` | `mode` (`logic`, `hard`), `fields`, `statusFields`, `deleteTimeField` — `deleteTimeField` only with `logic` |

`timestampField`, `sourceTimestampField`, `processedTimestampField`, `lastUpdateField` and the fields of `updates`/`deletes` must exist in the table: the check verifies it.

## Data types

Strings: `string`, `text`, `varchar`. Numbers: `number`, `decimal`, `numeric`, `int`, `integer`, `long`, `bigint`, `float`, `double`. Temporal: `timestamp`, `timestamp_tz`, `timestamp_ntz`, `date`. Others: `boolean`, `bytes`, `null`. Composite: `array`, `map`, `object`, `record`, `struct`.

## Standard tags

| Tag | On | Value |
| --- | --- | --- |
| `nullValue` | field | representation of null, for example `ND` |
| `dlInputPartitionKey` | field | `true`/`false`, whether the field is a partition key in the source |
| `dateFormat` | date or timestamp field | format, for example `yyyy-MM-dd'T'HH:mm:ss.SSS` |

## Config

Free key-value pairs on a model or a field. The recognised ones: `avroNamespace` (model), `avroType` and `avroLogicalType` (field) for the Avro export. A `timestamp` field with millisecond precision becomes `avroType: long` with `avroLogicalType: timestamp-millis`.

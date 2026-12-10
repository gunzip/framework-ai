// Behaviour of the local checks: each test breaks one aspect of a valid contract
// and asserts the finding it must produce (severity, area, named location). The
// contract is parsed through the same zod adapter the CLI uses.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

import { parseContract } from "../src/contract.ts";
import { checkContract } from "../src/check.ts";

const cleanPath = fileURLToPath(new URL("../plugins/pdnd/skills/pdnd-data-contract/references/example-minimal.yaml", import.meta.url));

// The zod adapter types a contract as `Record<string, unknown>` because it cannot
// know the document. The tests walk it by path and break it on purpose, so they
// narrow it once to the shape they touch instead of casting at every access.
interface FieldNode {
  title?: string;
  type?: string;
  required?: boolean;
  pii?: boolean;
  items?: FieldNode;
  [key: string]: unknown;
}

interface Fixture {
  info: { title: string; [key: string]: unknown };
  servers: Record<string, Record<string, unknown>>;
  models: {
    eservice: {
      fields: Record<string, FieldNode>;
      target_tables: Record<string, unknown>[];
    };
  };
  schema: { specification: { models: Record<string, string>[] } };
  examples: { model: string; data: string; [key: string]: unknown }[];
  quality: { dataset: string; [key: string]: unknown };
  servicelevels: { updates: { lastUpdateField: string; [key: string]: unknown } };
  definitions?: Record<string, unknown>;
  [key: string]: unknown;
}

function cleanContract(): Fixture {
  return parseContract(readFileSync(cleanPath, "utf8")) as Fixture;
}

function titles(findings: { title: string }[]): string {
  return findings.map((finding) => finding.title).join("\n");
}

function one(findings: { title: string; detail: string; severity: string; area: string }[]) {
  assert.equal(findings.length, 1, `expected a single finding, got:\n${titles(findings)}`);
  return findings[0]!;
}

test("a consistent contract produces no findings", () => {
  assert.deepEqual(checkContract(cleanContract()), []);
});

test("an Avro block naming a model outside the contract is an error", () => {
  const contract = cleanContract();
  contract.schema.specification.models = [{ eserviceX: contract.schema.specification.models[0]!.eservice }];

  const finding = one(checkContract(contract));
  assert.equal(finding.severity, "error");
  assert.equal(finding.area, "schema");
  assert.match(finding.title, /eserviceX/);
});

test("a model field missing from the Avro schema is an error", () => {
  const contract = cleanContract();
  contract.schema.specification.models[0].eservice = JSON.stringify({
    type: "record",
    name: "eservice",
    fields: [
      { name: "id", type: "string" },
      { name: "producerId", type: "string" },
      { name: "name", type: "string" },
      { name: "version", type: "int" },
      { name: "enabled", type: ["null", "boolean"], default: null },
    ],
  });

  const finding = one(checkContract(contract));
  assert.equal(finding.severity, "error");
  assert.match(finding.detail, /createdAt/);
});

test("an Avro field the model does not declare is an error", () => {
  const contract = cleanContract();
  contract.schema.specification.models[0].eservice = JSON.stringify({
    type: "record",
    name: "eservice",
    fields: [
      { name: "id", type: "string" },
      { name: "producerId", type: "string" },
      { name: "name", type: "string" },
      { name: "version", type: "int" },
      { name: "enabled", type: ["null", "boolean"], default: null },
      { name: "createdAt", type: "string" },
      { name: "deletedAt", type: ["null", "string"], default: null },
    ],
  });

  const finding = one(checkContract(contract));
  assert.equal(finding.severity, "error");
  assert.match(finding.detail, /deletedAt/);
});

test("a disagreement between model required and Avro nullability is an error", () => {
  const contract = cleanContract();
  contract.schema.specification.models[0].eservice = JSON.stringify({
    type: "record",
    name: "eservice",
    fields: [
      { name: "id", type: ["null", "string"], default: null },
      { name: "producerId", type: "string" },
      { name: "name", type: "string" },
      { name: "version", type: "int" },
      { name: "enabled", type: ["null", "boolean"], default: null },
      { name: "createdAt", type: "string" },
    ],
  });

  const finding = one(checkContract(contract));
  assert.equal(finding.severity, "error");
  assert.match(finding.detail, /id/);
});

test("a different field order between model and Avro is a warning", () => {
  const contract = cleanContract();
  contract.schema.specification.models[0].eservice = JSON.stringify({
    type: "record",
    name: "eservice",
    fields: [
      { name: "producerId", type: "string" },
      { name: "id", type: "string" },
      { name: "name", type: "string" },
      { name: "version", type: "int" },
      { name: "enabled", type: ["null", "boolean"], default: null },
      { name: "createdAt", type: "string" },
    ],
  });

  const finding = one(checkContract(contract));
  assert.equal(finding.severity, "warning");
});

test("an Avro block that is not valid JSON is an error", () => {
  const contract = cleanContract();
  contract.schema.specification.models[0].eservice = "{ non json";

  const finding = one(checkContract(contract));
  assert.equal(finding.severity, "error");
});

test("a CSV header that does not match the model is an error", () => {
  const contract = cleanContract();
  contract.examples[0].data =
    "id,producerId,name,version,enabled,createdAt,deletedAt\n" +
    "017ec2a3-880d-4ca3-9805-c32901238e38,017ec2a3-880d-4ca3-9805-c32901238e38,Protocollo,1,true,2025-01-31T10:15:00Z,\n";

  const finding = one(checkContract(contract));
  assert.equal(finding.severity, "error");
  assert.match(finding.detail, /deletedAt/);
});

test("a CSV row with a different number of columns than the header is an error", () => {
  const contract = cleanContract();
  contract.examples[0].data =
    "id,producerId,name,version,enabled,createdAt\n" +
    "017ec2a3-880d-4ca3-9805-c32901238e38,017ec2a3-880d-4ca3-9805-c32901238e38,Protocollo, interno,1,true,2025-01-31T10:15:00Z\n";

  const finding = one(checkContract(contract));
  assert.equal(finding.severity, "error");
  assert.match(finding.title, /rows/);
});

test("JSON example keys that do not match the model are an error", () => {
  const contract = cleanContract();
  contract.examples[1].data =
    '{"id":"017ec2a3-880d-4ca3-9805-c32901238e38","producerId":"017ec2a3-880d-4ca3-9805-c32901238e38","name":"Protocollo","version":1,"enabled":true,"createdAt":"2025-01-31T10:15:00Z","deletedAt":null}\n';

  const finding = one(checkContract(contract));
  assert.equal(finding.severity, "error");
  assert.match(finding.detail, /deletedAt/);
});

test("a required field absent from every JSON example record is an error", () => {
  const contract = cleanContract();
  contract.examples[1].data =
    '{"id":"017ec2a3-880d-4ca3-9805-c32901238e38","producerId":"017ec2a3-880d-4ca3-9805-c32901238e38","name":"Protocollo","version":1,"enabled":true}\n';

  const finding = one(checkContract(contract));
  assert.equal(finding.severity, "error");
  assert.match(finding.detail, /createdAt/);
});

test("a server with format json and no delimiter is a warning", () => {
  const contract = cleanContract();
  delete contract.servers.collaudo.delimiter;

  const finding = one(checkContract(contract));
  assert.equal(finding.severity, "warning");
  assert.equal(finding.area, "servers");
  assert.match(finding.detail, /collaudo/);
});

test("a partition field the model does not declare is an error", () => {
  const contract = cleanContract();
  contract.models.eservice.target_tables[0].partitionBy = [{ field: "dl_event_ts", type: "timestamp_tz", extraction: "day" }];

  const finding = one(checkContract(contract));
  assert.equal(finding.severity, "error");
  assert.match(finding.detail, /dl_event_ts/);
});

test("partitioning on a nested field is a warning", () => {
  const contract = cleanContract();
  contract.models.eservice.fields.metadata = {
    title: "Metadata",
    description: "Additional attributes.",
    required: false,
    type: "map",
    pii: false,
    fields: {
      tenant: { title: "Tenant", description: "Entity.", required: false, type: "string", pii: false },
    },
  };
  contract.schema.specification.models[0].eservice = JSON.stringify({
    type: "record",
    name: "eservice",
    fields: [
      { name: "id", type: "string" },
      { name: "producerId", type: "string" },
      { name: "name", type: "string" },
      { name: "version", type: "int" },
      { name: "enabled", type: ["null", "boolean"], default: null },
      { name: "createdAt", type: "string" },
      { name: "metadata", type: ["null", { type: "map", values: "string" }], default: null },
    ],
  });
  contract.examples[0].data =
    "id,producerId,name,version,enabled,createdAt,metadata\n" +
    "017ec2a3-880d-4ca3-9805-c32901238e38,017ec2a3-880d-4ca3-9805-c32901238e38,Protocollo,1,true,2025-01-31T10:15:00Z,{}\n" +
    "017ec2a3-880d-4ca3-9805-c32901238e39,017ec2a3-880d-4ca3-9805-c32901238e39,Firma,2,false,2025-02-01T08:00:00Z,{}\n";
  contract.models.eservice.target_tables[0].partitionBy = [{ field: "tenant", type: "string", extraction: "day" }];

  const finding = one(checkContract(contract));
  assert.equal(finding.severity, "warning");
  assert.equal(finding.area, "partitioning");
});

test("several physical tables in one contract raise a warning naming the one to keep", () => {
  const contract = cleanContract();
  contract.models.eservice.target_tables.push({
    tableName: "db_interop.silver_eservice_history",
    technicalFields: { dl_event_tms: { type: "timestamp_tz", required: true, pii: false } },
  });

  const finding = one(checkContract(contract));
  assert.equal(finding.severity, "warning");
  assert.equal(finding.area, "target_tables");
  assert.match(finding.detail, /eservice_history/);
  assert.match(finding.detail, /eservice/);
});

test("a table name outside the schema pattern is an error", () => {
  const contract = cleanContract();
  contract.models.eservice.target_tables[0].tableName = "eservice";
  contract.quality.dataset = "eservice";

  const finding = one(checkContract(contract));
  assert.equal(finding.severity, "error");
  assert.equal(finding.area, "target_tables");
  assert.match(finding.detail, /eservice/);
  assert.match(finding.detail, /db_interop\.silver_eservice/);
});

test("a quality check dataset outside the contract is an error", () => {
  const contract = cleanContract();
  contract.quality.dataset = "db_interop.silver_eservice_old";

  const finding = one(checkContract(contract));
  assert.equal(finding.severity, "error");
  assert.match(finding.detail, /db_interop.silver_eservice_old/);
});

// The official lint resolves `checks for <name>` against the model names, so a
// header carried over from the physical table fails there while the local checks
// stay green.
test("a quality check header naming no model is an error", () => {
  const contract = cleanContract();
  contract.quality.specification = "checks for db_interop.silver_eservice:\n  - row_count > 0\n";

  const finding = one(checkContract(contract));
  assert.equal(finding.severity, "error");
  assert.equal(finding.area, "quality");
  assert.match(finding.detail, /db_interop\.silver_eservice/);
  assert.match(finding.detail, /eservice/);
});

// The published schema declares `quality.specification` as a string, so a YAML
// map fails validation before the linters run.
test("a quality specification written as a map is an error", () => {
  const contract = cleanContract();
  contract.quality.specification = { "checks for eservice": ["row_count > 0"] };

  const finding = one(checkContract(contract));
  assert.equal(finding.severity, "error");
  assert.match(finding.title, /not a string/);
});

test("a quality check header on the model stays valid when the dataset is qualified", () => {
  const contract = cleanContract();
  contract.models.eservice.target_tables[0].tableName = "db_interop.silver_eservice";
  contract.quality.dataset = "db_interop.silver_eservice";

  assert.deepEqual(checkContract(contract), []);
});

test("a JSON example holding an array is an error", () => {
  const contract = cleanContract();
  contract.examples[1].data = JSON.stringify([
    {
      id: "017ec2a3-880d-4ca3-9805-c32901238e38",
      producerId: "017ec2a3-880d-4ca3-9805-c32901238e38",
      name: "Protocollo",
      version: 1,
      enabled: true,
      createdAt: "2025-01-31T10:15:00Z",
    },
  ]);

  const finding = one(checkContract(contract));
  assert.equal(finding.severity, "error");
  assert.match(finding.title, /single JSON document/);
  assert.match(finding.detail, /JSON array/);
});

test("a JSON example holding one record per line is an error", () => {
  const contract = cleanContract();
  const record = (id: string) =>
    `{"id":"${id}","producerId":"017ec2a3-880d-4ca3-9805-c32901238e38","name":"Protocollo","version":1,"enabled":true,"createdAt":"2025-01-31T10:15:00Z"}`;
  contract.examples[1].data = `${record("017ec2a3-880d-4ca3-9805-c32901238e38")}\n${record("017ec2a3-880d-4ca3-9805-c32901238e39")}\n`;

  const finding = one(checkContract(contract));
  assert.equal(finding.severity, "error");
  assert.match(finding.title, /single JSON document/);
  assert.match(finding.detail, /more than one JSON object/);
});

test("an example naming a model outside the contract is an error", () => {
  const contract = cleanContract();
  contract.examples[0].model = "eserviceX";

  const finding = one(checkContract(contract));
  assert.equal(finding.severity, "error");
  assert.match(finding.detail, /eserviceX/);
});

test("JSON example values of a different type than the model are a warning", () => {
  const contract = cleanContract();
  contract.examples[1].data =
    '{"id":"017ec2a3-880d-4ca3-9805-c32901238e38","producerId":"017ec2a3-880d-4ca3-9805-c32901238e38","name":"Protocollo","version":"1","enabled":"true","createdAt":"2025-01-31T10:15:00Z"}\n';

  const finding = one(checkContract(contract));
  assert.equal(finding.severity, "warning");
  assert.match(finding.detail, /version/);
});

test("a value below the model minimum is a warning", () => {
  const contract = cleanContract();
  contract.examples[1].data =
    '{"id":"017ec2a3-880d-4ca3-9805-c32901238e38","producerId":"017ec2a3-880d-4ca3-9805-c32901238e38","name":"Protocollo","version":0,"enabled":true,"createdAt":"2025-01-31T10:15:00Z"}\n';

  const finding = one(checkContract(contract));
  assert.equal(finding.severity, "warning");
  assert.match(finding.detail, /minimum/);
});

test("a field name repeating title or description is a warning", () => {
  const contract = cleanContract();
  contract.models.eservice.fields.name = {
    ...contract.models.eservice.fields.name,
    name: "Status",
    title: "Status",
  };

  const finding = one(checkContract(contract));
  assert.equal(finding.severity, "warning");
  assert.equal(finding.area, "fields");
  assert.match(finding.detail, /name/);
});

test("a servicelevels reference to a missing field is an error", () => {
  const contract = cleanContract();
  contract.servicelevels.updates.lastUpdateField = "lastUpdate";

  const finding = one(checkContract(contract));
  assert.equal(finding.severity, "error");
  assert.equal(finding.area, "servicelevels");
  assert.match(finding.detail, /lastUpdate/);
});

test("leading or trailing spaces in a value are a warning", () => {
  const contract = cleanContract();
  contract.info.title = "E-service catalogue ";

  const finding = one(checkContract(contract));
  assert.equal(finding.severity, "warning");
  assert.equal(finding.area, "document");
  assert.match(finding.detail, /info\.title/);
});

test("findings are sorted by severity: errors first", () => {
  const contract = cleanContract();
  contract.info.title = "E-service catalogue ";
  delete contract.servers.collaudo.delimiter;
  contract.quality.dataset = "db_interop.silver_eservice_old";

  const findings = checkContract(contract);
  assert.deepEqual(
    findings.map((finding) => finding.severity),
    ["error", "warning", "warning"],
  );
});

test("a field without pii is an error naming the field", () => {
  const contract = cleanContract();
  delete contract.models.eservice.fields.name.pii;

  const finding = one(checkContract(contract));
  assert.equal(finding.severity, "error");
  assert.equal(finding.area, "fields");
  assert.match(finding.detail, /`eservice\.name`/);
});

test("pii is also required on nested fields, reported by path", () => {
  const contract = cleanContract();
  contract.models.eservice.fields.recipients = {
    title: "Recipients",
    description: "Notification recipients.",
    required: false,
    type: "array",
    pii: false,
    items: {
      title: "Recipient",
      description: "A single recipient.",
      type: "object",
      pii: false,
      fields: {
        fiscalCode: { title: "Tax code", description: "Tax code of the recipient.", type: "string" },
      },
    },
  };
  const avro = JSON.parse(contract.schema.specification.models[0].eservice);
  avro.fields.push({
    name: "recipients",
    type: ["null", { type: "array", items: { type: "record", name: "Recipient", fields: [{ name: "fiscalCode", type: "string" }] } }],
    default: null,
  });
  contract.schema.specification.models[0].eservice = JSON.stringify(avro);
  contract.examples = [];

  const finding = one(checkContract(contract));
  assert.equal(finding.severity, "error");
  assert.match(finding.detail, /recipients\.items\.fields\.fiscalCode/);
});

test("fields inheriting from a $ref definition do not ask for pii", () => {
  const contract = cleanContract();
  contract.models.eservice.fields.name = { $ref: "#/definitions/NomeCommerciale", required: true };
  contract.definitions = {
    NomeCommerciale: {
      title: "Commercial name",
      description: "Name the e-service is published under.",
      type: "string",
    },
  };
  assert.deepEqual(checkContract(contract), []);
});

test("several fields without pii end up in a single error", () => {
  const contract = cleanContract();
  delete contract.models.eservice.fields.name.pii;
  delete contract.models.eservice.fields.createdAt.pii;

  const finding = one(checkContract(contract));
  assert.equal(finding.severity, "error");
  assert.match(finding.detail, /name/);
  assert.match(finding.detail, /createdAt/);
});

test("container fields do not ask for pii: only leaves declare it", () => {
  const contract = cleanContract();
  contract.models.eservice.fields.recipients = {
    title: "Recipients",
    description: "Entities receiving the e-service.",
    required: false,
    type: "array",
    items: {
      type: "object",
      fields: {
        fiscalCode: {
          title: "Tax code",
          description: "Tax code of the receiving entity.",
          required: true,
          type: "string",
          pii: false,
        },
      },
    },
  };
  const avro = JSON.parse(contract.schema.specification.models[0].eservice);
  avro.fields.push({ name: "recipients", type: ["null", { type: "array", items: { type: "record", name: "Recipient", fields: [{ name: "fiscalCode", type: "string" }] } }], default: null });
  contract.schema.specification.models[0].eservice = JSON.stringify(avro);
  contract.examples = [];

  assert.deepEqual(checkContract(contract), []);
});

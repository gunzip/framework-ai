import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { parseContract } from "../src/contract.ts";
import { checkContract } from "../src/check.ts";

const cleanPath = fileURLToPath(new URL("../plugins/pdnd/skills/pdnd-data-contract/references/esempio-minimo.yaml", import.meta.url));

function cleanContract(): any {
  return parseContract(readFileSync(cleanPath, "utf8"));
}

function titles(findings: { title: string }[]): string {
  return findings.map((finding) => finding.title).join("\n");
}

function one(findings: { title: string; detail: string; severity: string; area: string }[]) {
  assert.equal(findings.length, 1, `atteso un solo finding, trovati:\n${titles(findings)}`);
  return findings[0]!;
}

test("un contratto coerente non produce finding", () => {
  assert.deepEqual(checkContract(cleanContract()), []);
});

test("il blocco Avro che punta a un model inesistente è un errore", () => {
  const contract = cleanContract();
  contract.schema.specification.models = [{ EserviceX: contract.schema.specification.models[0]!.Eservice }];

  const finding = one(checkContract(contract));
  assert.equal(finding.severity, "error");
  assert.equal(finding.area, "schema");
  assert.match(finding.title, /EserviceX/);
});

test("un campo del model assente dallo schema Avro è un errore", () => {
  const contract = cleanContract();
  contract.schema.specification.models[0].Eservice = JSON.stringify({
    type: "record",
    name: "Eservice",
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

test("un campo Avro che il model non dichiara è un errore", () => {
  const contract = cleanContract();
  contract.schema.specification.models[0].Eservice = JSON.stringify({
    type: "record",
    name: "Eservice",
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

test("required del model e nullability Avro che non concordano sono un errore", () => {
  const contract = cleanContract();
  contract.schema.specification.models[0].Eservice = JSON.stringify({
    type: "record",
    name: "Eservice",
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

test("l'ordine dei campi diverso tra model e Avro è un warning", () => {
  const contract = cleanContract();
  contract.schema.specification.models[0].Eservice = JSON.stringify({
    type: "record",
    name: "Eservice",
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

test("un blocco Avro che non è JSON valido è un errore", () => {
  const contract = cleanContract();
  contract.schema.specification.models[0].Eservice = "{ non json";

  const finding = one(checkContract(contract));
  assert.equal(finding.severity, "error");
});

test("l'header CSV che non corrisponde al model è un errore", () => {
  const contract = cleanContract();
  contract.examples[0].data =
    "id,producerId,name,version,enabled,createdAt,deletedAt\n" +
    "017ec2a3-880d-4ca3-9805-c32901238e38,017ec2a3-880d-4ca3-9805-c32901238e38,Protocollo,1,true,2025-01-31T10:15:00Z,\n";

  const finding = one(checkContract(contract));
  assert.equal(finding.severity, "error");
  assert.match(finding.detail, /deletedAt/);
});

test("una riga CSV con un numero di colonne diverso dall'header è un errore", () => {
  const contract = cleanContract();
  contract.examples[0].data =
    "id,producerId,name,version,enabled,createdAt\n" +
    "017ec2a3-880d-4ca3-9805-c32901238e38,017ec2a3-880d-4ca3-9805-c32901238e38,Protocollo, interno,1,true,2025-01-31T10:15:00Z\n";

  const finding = one(checkContract(contract));
  assert.equal(finding.severity, "error");
  assert.match(finding.title, /righe/);
});

test("le chiavi di un esempio JSON che non corrispondono al model sono un errore", () => {
  const contract = cleanContract();
  contract.examples[1].data =
    '{"id":"017ec2a3-880d-4ca3-9805-c32901238e38","producerId":"017ec2a3-880d-4ca3-9805-c32901238e38","name":"Protocollo","version":1,"enabled":true,"createdAt":"2025-01-31T10:15:00Z","deletedAt":null}\n';

  const finding = one(checkContract(contract));
  assert.equal(finding.severity, "error");
  assert.match(finding.detail, /deletedAt/);
});

test("un campo required assente da ogni record dell'esempio JSON è un errore", () => {
  const contract = cleanContract();
  contract.examples[1].data =
    '{"id":"017ec2a3-880d-4ca3-9805-c32901238e38","producerId":"017ec2a3-880d-4ca3-9805-c32901238e38","name":"Protocollo","version":1,"enabled":true}\n';

  const finding = one(checkContract(contract));
  assert.equal(finding.severity, "error");
  assert.match(finding.detail, /createdAt/);
});

test("un server con format json senza delimiter è un warning", () => {
  const contract = cleanContract();
  delete contract.servers.collaudo.delimiter;

  const finding = one(checkContract(contract));
  assert.equal(finding.severity, "warning");
  assert.equal(finding.area, "servers");
  assert.match(finding.detail, /collaudo/);
});

test("un campo di partizionamento non dichiarato nel model è un errore", () => {
  const contract = cleanContract();
  contract.models.Eservice.target_tables[0].partitionBy = [{ field: "dl_event_ts", type: "timestamp_tz", extraction: "day" }];

  const finding = one(checkContract(contract));
  assert.equal(finding.severity, "error");
  assert.match(finding.detail, /dl_event_ts/);
});

test("il partizionamento su un campo annidato è un warning", () => {
  const contract = cleanContract();
  contract.models.Eservice.fields.metadata = {
    title: "Metadati",
    description: "Attributi aggiuntivi.",
    required: false,
    type: "map",
    pii: false,
    fields: {
      tenant: { title: "Tenant", description: "Ente.", required: false, type: "string", pii: false },
    },
  };
  contract.schema.specification.models[0].Eservice = JSON.stringify({
    type: "record",
    name: "Eservice",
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
  contract.models.Eservice.target_tables[0].partitionBy = [{ field: "tenant", type: "string", extraction: "day" }];

  const finding = one(checkContract(contract));
  assert.equal(finding.severity, "warning");
  assert.equal(finding.area, "partitioning");
});

test("più tabelle fisiche nello stesso contratto sono un warning che dice quale tenere", () => {
  const contract = cleanContract();
  contract.models.Eservice.target_tables.push({
    tableName: "eservice_history",
    technicalFields: { dl_event_tms: { type: "timestamp_tz", required: true, pii: false } },
  });

  const finding = one(checkContract(contract));
  assert.equal(finding.severity, "warning");
  assert.equal(finding.area, "target_tables");
  assert.match(finding.detail, /eservice_history/);
  assert.match(finding.detail, /eservice/);
});

test("un dataset dei quality check fuori dal contratto è un errore", () => {
  const contract = cleanContract();
  contract.quality.dataset = "eservice_old";

  const finding = one(checkContract(contract));
  assert.equal(finding.severity, "error");
  assert.match(finding.detail, /eservice_old/);
});

test("un esempio riferito a un model fuori dal contratto è un errore", () => {
  const contract = cleanContract();
  contract.examples[0].model = "EserviceX";

  const finding = one(checkContract(contract));
  assert.equal(finding.severity, "error");
  assert.match(finding.detail, /EserviceX/);
});

test("valori dell'esempio JSON di tipo diverso dal model sono un warning", () => {
  const contract = cleanContract();
  contract.examples[1].data =
    '{"id":"017ec2a3-880d-4ca3-9805-c32901238e38","producerId":"017ec2a3-880d-4ca3-9805-c32901238e38","name":"Protocollo","version":"1","enabled":"true","createdAt":"2025-01-31T10:15:00Z"}\n';

  const finding = one(checkContract(contract));
  assert.equal(finding.severity, "warning");
  assert.match(finding.detail, /version/);
});

test("un valore fuori dal minimum dichiarato nel model è un warning", () => {
  const contract = cleanContract();
  contract.examples[1].data =
    '{"id":"017ec2a3-880d-4ca3-9805-c32901238e38","producerId":"017ec2a3-880d-4ca3-9805-c32901238e38","name":"Protocollo","version":0,"enabled":true,"createdAt":"2025-01-31T10:15:00Z"}\n';

  const finding = one(checkContract(contract));
  assert.equal(finding.severity, "warning");
  assert.match(finding.detail, /minimum/);
});

test("il name del campo che ripete title o description è un warning", () => {
  const contract = cleanContract();
  contract.models.Eservice.fields.name = { ...contract.models.Eservice.fields.name, name: "Nome" };

  const finding = one(checkContract(contract));
  assert.equal(finding.severity, "warning");
  assert.equal(finding.area, "fields");
  assert.match(finding.detail, /name/);
});

test("un riferimento di servicelevels a un campo inesistente è un errore", () => {
  const contract = cleanContract();
  contract.servicelevels.updates.lastUpdateField = "lastUpdate";

  const finding = one(checkContract(contract));
  assert.equal(finding.severity, "error");
  assert.equal(finding.area, "servicelevels");
  assert.match(finding.detail, /lastUpdate/);
});

test("spazi iniziali o finali in un valore sono un warning", () => {
  const contract = cleanContract();
  contract.info.title = "Catalogo degli e-service ";

  const finding = one(checkContract(contract));
  assert.equal(finding.severity, "warning");
  assert.equal(finding.area, "document");
  assert.match(finding.detail, /info\.title/);
});

test("la lista dei finding è ordinata per severità: prima gli errori", () => {
  const contract = cleanContract();
  contract.info.title = "Catalogo degli e-service ";
  delete contract.servers.collaudo.delimiter;
  contract.quality.dataset = "eservice_old";

  const findings = checkContract(contract);
  assert.deepEqual(
    findings.map((finding) => finding.severity),
    ["error", "warning", "warning"],
  );
});

test("un campo senza pii è un errore che nomina il campo", () => {
  const contract = cleanContract();
  delete contract.models.Eservice.fields.name.pii;

  const finding = one(checkContract(contract));
  assert.equal(finding.severity, "error");
  assert.equal(finding.area, "fields");
  assert.match(finding.detail, /`Eservice\.name`/);
});

test("pii obbligatorio vale anche per i campi annidati, con il loro percorso", () => {
  const contract = cleanContract();
  contract.models.Eservice.fields.recipients = {
    title: "Destinatari",
    description: "Destinatari della notifica.",
    required: false,
    type: "array",
    pii: false,
    items: {
      title: "Destinatario",
      description: "Un destinatario.",
      type: "object",
      pii: false,
      fields: {
        fiscalCode: { title: "Codice fiscale", description: "Codice fiscale.", type: "string" },
      },
    },
  };
  const avro = JSON.parse(contract.schema.specification.models[0].Eservice);
  avro.fields.push({
    name: "recipients",
    type: ["null", { type: "array", items: { type: "record", name: "Recipient", fields: [{ name: "fiscalCode", type: "string" }] } }],
    default: null,
  });
  contract.schema.specification.models[0].Eservice = JSON.stringify(avro);
  contract.examples = [];

  const finding = one(checkContract(contract));
  assert.equal(finding.severity, "error");
  assert.match(finding.detail, /recipients\.items\.fields\.fiscalCode/);
});

test("i campi che ereditano da una definition con $ref non chiedono pii", () => {
  const contract = cleanContract();
  contract.models.Eservice.fields.name = { $ref: "#/definitions/NomeCommerciale", required: true };
  contract.definitions = {
    NomeCommerciale: {
      title: "Nome commerciale",
      description: "Nome con cui l'e-service è pubblicato.",
      type: "string",
    },
  };
  assert.deepEqual(checkContract(contract), []);
});

test("più campi senza pii finiscono in un solo errore", () => {
  const contract = cleanContract();
  delete contract.models.Eservice.fields.name.pii;
  delete contract.models.Eservice.fields.createdAt.pii;

  const finding = one(checkContract(contract));
  assert.equal(finding.severity, "error");
  assert.match(finding.detail, /name/);
  assert.match(finding.detail, /createdAt/);
});

test("i campi contenitore non chiedono pii: lo dichiarano solo le foglie", () => {
  const contract = cleanContract();
  contract.models.Eservice.fields.recipients = {
    title: "Destinatari",
    description: "Enti destinatari dell'e-service.",
    required: false,
    type: "array",
    items: {
      type: "object",
      fields: {
        fiscalCode: {
          title: "Codice fiscale",
          description: "Codice fiscale dell'ente destinatario.",
          required: true,
          type: "string",
          pii: false,
        },
      },
    },
  };
  const avro = JSON.parse(contract.schema.specification.models[0].Eservice);
  avro.fields.push({ name: "recipients", type: ["null", { type: "array", items: { type: "record", name: "Recipient", fields: [{ name: "fiscalCode", type: "string" }] } }], default: null });
  contract.schema.specification.models[0].Eservice = JSON.stringify(avro);
  contract.examples = [];

  assert.deepEqual(checkContract(contract), []);
});

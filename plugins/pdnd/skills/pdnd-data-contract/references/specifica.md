# Specifica del data contract

Forma del file `dc-<entità>.yaml`. Il nome del file è in kebab-case e `entità` è quella importata o esportata dal Data Lake. La fonte canonica è `datacontract.schema.json` in `pagopa/pdnd-data-contract-specification`: qui c'è la forma da scrivere, lo schema è la verità in caso di dubbio.

## Oggetto principale

| Campo | Tipo | Obbligo |
| --- | --- | --- |
| `dataContractSpecification` | string | **obbligatorio**, versione della specifica: `0.10.1` o `0.9.3` |
| `id` | string | **obbligatorio**, URN `urn:domain:subdomain:entity` in kebab-case, univoco a livello aziendale |
| `info` | oggetto Info | **obbligatorio** |
| `servers` | map di oggetti Server | facoltativo |
| `terms` | oggetto Terms | facoltativo |
| `models` | map di oggetti Model | facoltativo |
| `definitions` | map di oggetti Definition | facoltativo |
| `schema` | oggetto Schema | facoltativo |
| `examples` | lista di oggetti Example | facoltativo |
| `servicelevels` | oggetto Service Levels | facoltativo |
| `quality` | oggetto Quality | facoltativo |
| `links` | map string→string | facoltativo |
| `tags` | lista di string | facoltativo |

`id` segue `^urn:([a-z0-9]+(-[a-z0-9]+)*):([a-z0-9]+(-[a-z0-9]+)*):([a-z0-9]+(-[a-z0-9]+)*)$`. Esempio: dominio `data-lake`, sottodominio `subdomain-test`, entità `example-entity` → `urn:data-lake:subdomain-test:example-entity`.

## Info

Obbligatori `title`, `version`, `owner`, `contact`. Facoltativi `status` e `description`.

`version` è la versione del documento, non della specifica né del prodotto dati. `status` viene da questo elenco: `proposed`, `in development`, `active`, `deprecated`, `retired` (lo schema lo fissa in inglese; la pagina Confluence riporta le traduzioni italiane).

## Contact

`name`, `url`, `email`: tutti facoltativi, ma `url` deve essere un URL e `email` un indirizzo email validi. Un contratto con un contatto che non risponde non è un contratto: usa il team o il canale reale.

## Server

`type` è obbligatorio. I campi successivi dipendono dal tipo; i tipi gestiti sono `s3`, `azure`, `postgres`, `oracle`, `kafka`, `sftp`, `api`, `impala`, `kinesis`. Ogni server ha anche `description` e `environment` facoltativi.

Serve un server per ogni ambiente che espone i dati (in genere `collaudo` e `produzione`). I campi che contano per una consegna su object storage sono `location`, `format` e `delimiter`:

- `format`: `json`, `csv`, `parquet`, `delta`, ...
- `delimiter`: per `json` vale `new_line` (NDJSON) o `array`; per `csv` il carattere separatore. Un `format: json` senza `delimiter` lascia ambiguo il formato e il check lo segnala.

Per un server `api` servono `location` (l'URL di base) e, se c'è, `type` di autenticazione; per `kafka` l'elenco host e il topic; per i database il nome del database e quello dello schema.

## Terms

`usage` descrive come si può usare il dato (testo libero), `noticePeriod` il preavviso contrattuale in durata ISO 8601 (es. `P1M`), `limitations` i limiti, `billing` e `policies` gli aspetti economici e di policy. Scrivi `usage` in modo concreto — cosa esce, con quale periodicità, con quali limiti — non con formule generiche.

## Model

La chiave della map è il nome del modello e coincide con il nome della tabella logica. Campi: `type` (`table` per default, oppure `view`, `object`), `description`, `title`, `fields`, `config`.

`target_tables` (lista di oggetti con `tableName` obbligatorio) descrive la tabella fisica:

| Campo | Contenuto |
| --- | --- |
| `tableName` | `<db>.<layer>_<tabella>`, con `layer` in `gold`, `silver`, `bronze`, `diamond` — pattern `^[a-zA-Z0-9_]+\.(gold\|silver\|bronze\|diamond)_[a-zA-Z0-9_]+$` |
| `dbName` | nome del database fisico |
| `technicalFields` | mappa di campi tecnici, con la stessa forma di un campo del modello |
| `partitionBy` | lista di `{field, type}` — `field` deve essere una colonna della tabella, tecnica o logica; `extraction` facoltativo (`year`, `month`, `week`, `day`) e `source` per il campo di origine |
| `partitionType` | `hidden` o `physical` |
| `storageTarget` | `{type, storage, path}` più `provider`, `region`, `options` |

## Field

La chiave della map è il nome del campo, che è il nome della colonna fisica.

Obbligatorio: `pii` su ogni campo che porta un valore. I contenitori (`object`, `record`, `struct`, `array`, `map`, o un campo con `fields`/`items`/`keys`/`values`) non lo dichiarano: la foglia sì. Fortemente attesi: `type`, `description`.

| Campo | Note |
| --- | --- |
| `type` | un tipo dell'elenco in fondo |
| `title` | nome leggibile quando il nome della colonna è criptico |
| `description` | semantica del dato, non la traduzione del nome |
| `enum` | lista di valori ammessi |
| `required` | default `false`; mettilo a `true` solo se la colonna non ammette null |
| `primary` | chiave primaria, default `false` |
| `unique` | valore unico, default `false` |
| `references` | `modello.campo` di un altro modello, per una chiave esterna |
| `format` | `email`, `uri`, `uuid` — solo per tipi testuali |
| `example` | **sempre una stringa**, anche per numeri e booleani: `example: "true"`, `example: "600"` |
| `pii` | obbligatorio sulle foglie; `true` se il campo contiene dati personali |
| `classification` | `sensitive`, `restricted`, `internal`, `public` |
| `tags` | lista di string; vedi i tag standard sotto |
| `config` | `avroType`, `avroLogicalType` e altre coppie chiave-valore |
| `fields` / `items` / `keys` / `values` | annidamento: oggetti per `object`/`record`/`struct`, `items` per `array`, `keys` e `values` per `map` |

I vincoli sono legati al tipo e applicarli al tipo sbagliato è un errore:

- `minLength`, `maxLength`, `pattern`, `format`: solo `string`, `text`, `varchar`.
- `minimum`, `maximum`, `exclusiveMinimum`, `exclusiveMaximum`, `precision`, `scale`: solo tipi numerici.

`precision` vale 38 e `scale` vale 0 per default. Il nome del campo non va ripetuto in `title` o `description`: se il valore aggiunto è solo la ripetizione del nome, `title` avanza.

## Definition

Definizioni condivise, richiamate dai campi con `$ref: "#/definitions/<nome>"`. `type` è obbligatorio; poi `title`, `description`, `enum`, `format`, i vincoli di lunghezza e di intervallo e `$ref` annidati, con le stesse regole per tipo dei campi. Conviene quando due modelli condividono la stessa struttura o lo stesso campo standard.

## Schema Avro

```yaml
schema:
  type: avro          # unico valore supportato
  specification:
    models:
      - Eservice: |-
          {"type": "record", "name": "Eservice", "namespace": "...", "fields": [...]}
```

Una voce per modello, chiave uguale al nome del modello. Il JSON deve essere coerente con i campi: stessi nomi, tipi compatibili (`string`, `int`, `long`, `boolean`, `double`, ...), `["null", "T"]` con `"default": null` per i campi non `required`.

## Examples

Ogni voce ha `type` (`csv`, `json`, `yaml`, `custom`), `model` (un modello del contratto) e `data`. `description` è facoltativa.

- `csv`: la prima riga è l'intestazione con i nomi delle colonne, ogni riga successiva ha lo stesso numero di valori.
- `json`: o un array JSON, o NDJSON con un oggetto per riga; le chiavi devono esistere nei campi del modello e i valori rispettare il tipo dichiarato.
- `yaml`: un documento YAML con la stessa corrispondenza chiave-modello.

Gli esempi sono la parte che i consumer leggono per primi e che il check confronta con i campi: vanno rigenerati quando cambia lo schema, non lasciati indietro.

## Quality

`type: SodaCL` con `specification` che contiene il testo di un `checks.yml`, più `dataset` con la tabella su cui girano i controlli. `dataset` è la tabella fisica del contratto (`target_tables[].tableName`); un valore diverso riferisce i controlli a una tabella che il contratto non descrive.

```yaml
quality:
  type: SodaCL
  specification: |-
    checks for db_interop.silver_eservice:
      - row_count > 0
      - missing_count(id) = 0
  dataset: db_interop.silver_eservice
```

## Service levels

Ogni voce è un oggetto con `description` facoltativa e campi misurabili.

| Voce | Campi |
| --- | --- |
| `availability` | `percentage` (es. `99.9%`) |
| `retention` | `period` (durata semplice o ISO 8601), `unlimited`, `timestampField` |
| `latency` | `threshold`, `sourceTimestampField`, `processedTimestampField` |
| `freshness` | `threshold`, `timestampField` |
| `frequency` | `type` (`batch`, `micro-batching`, `streaming`, `manual`), `interval`, `cron` |
| `support` | `time`, `responseTime` |
| `backup` | `interval`, `cron`, `recoveryTime`, `recoveryPoint` |
| `growth` | `rate` (es. `1000 record/day`), `size` |
| `updates` | `fields`, `lastUpdateField` |
| `deletes` | `mode` (`logic`, `hard`), `fields`, `statusFields`, `deleteTimeField` — `deleteTimeField` solo con `logic` |

`timestampField`, `sourceTimestampField`, `processedTimestampField`, `lastUpdateField` e i campi di `updates`/`deletes` devono esistere nella tabella: il check lo verifica.

## Tipi di dati

Testuali: `string`, `text`, `varchar`. Numerici: `number`, `decimal`, `numeric`, `int`, `integer`, `long`, `bigint`, `float`, `double`. Temporali: `timestamp`, `timestamp_tz`, `timestamp_ntz`, `date`. Altri: `boolean`, `bytes`, `null`. Composti: `array`, `map`, `object`, `record`, `struct`.

## Tag standard

| Tag | Su | Valore |
| --- | --- | --- |
| `nullValue` | campo | rappresentazione del nullo, es. `ND` |
| `dlInputPartitionKey` | campo | `true`/`false`, se il campo è chiave di partizione nella sorgente |
| `dateFormat` | campo data/timestamp | formato, es. `yyyy-MM-dd'T'HH:mm:ss.SSS` |

## Config

Coppie chiave-valore libere su modello o campo. Le riconosciute: `avroNamespace` (modello), `avroType` e `avroLogicalType` (campo) per l'export Avro. Un campo `timestamp` con precisione al millisecondo diventa `avroType: long` con `avroLogicalType: timestamp-millis`.

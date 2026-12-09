---
name: pdnd-data-contract
description: Scrive, aggiorna e revisiona i data contract PagoPA (`dc-<entità>.yaml` della specifica pdnd-data-contract-specification) ricavando campi e tipi dalla codebase e validandoli con gli script inclusi e con pdnd-data-contract-cli. Usala per creare un data contract, aggiornarne uno dopo una modifica di schema, validare o revisionare un `dc-*.yaml`, o prepararne la pull request.
---

# Data contract PagoPA

Un data contract (`dc-<entità>.yaml`) descrive una tabella del Data Lake: campi logici, tabella fisica, schema Avro, esempi, controlli di qualità, service level. Il suo valore sta nell'essere **ancorato**: ogni nome, tipo e vincolo viene da una sorgente letta — migrazione, modello ORM, DDL, schema Avro, risposta esplicita dell'utente. Ciò che non è ancorato è un **buco**, e un buco si chiude con una domanda, mai con un'ipotesi plausibile.

## 1. Scansione

Cerca lo schema reale prima di aprire il file. Sorgenti, in ordine di autorità: migrazioni e DDL, modello ORM o entità, schema Avro/protobuf già versionato, configurazione di ingestion, documentazione (Confluence o Jira via MCP, se disponibile), altri `dc-*.yaml` dello stesso repo.

Per la tabella che devi descrivere annota colonna per colonna nome fisico, tipo, nullabilità, chiave, enum e vincoli; annota a parte la partizione, i campi tecnici aggiunti dall'ingestion e il nome completo della tabella fisica (`db.schema_tabella`).

**Finito quando** ogni campo che scriverai ha una sorgente citabile come `file:riga`, e i buchi sono elencati.

## 2. Intervista

Chiedi solo ciò che il codice non può dire: dominio, sottodominio ed entità per l'id, owner e contatto, stato, disponibilità, retention, se il contratto descrive un'ingestion o una tabella già presente sul Data Lake, quali colonne sono PII e con quale classificazione. Raggruppa le domande in un giro solo e, dove le opzioni si ricavano dal repo, proponile come scelte.

**Finito quando** ogni buco della scansione ha una risposta esplicita, oppure compare come "non disponibile" nel riepilogo finale.

## 3. Stesura

Ordine di lavoro: `id` e `info`, poi `models` con i `fields`, `target_tables` con technicalFields e partizione, `schema` Avro, `examples`, `quality`, `servicelevels`, infine `servers` e `terms`.

La forma di ogni sezione, i tipi ammessi e i vincoli per tipo sono in `references/specifica.md`. Le regole PagoPA che il lint non controlla — un contratto per tabella, technicalFields, PII e classificazione, pattern di `tableName` e `id` — sono in `references/governance.md`.

**Finito quando** ogni sezione presente è giustificata da una sorgente, ogni campo foglia ha `type`, `description` e `pii`, e nessun campo esiste solo perché "un contratto così di solito ce l'ha".

## 4. Validazione

Gli script stanno in `scripts/`, accanto a questo file: lancia i comandi dalla cartella della skill.

```bash
node scripts/pdnd-dc.cjs check dc-<entità>.yaml
```

Controlla campi, partizionamento, schema Avro, esempi, quality e servicelevels; `--json` dà il dettaglio, `--strict` tratta gli avvisi come errori. Poi il lint ufficiale della specifica:

```bash
pdnd-data-contract-cli lint dc-<entità>.yaml
```

Il lint ufficiale non è su PyPI pubblico: si installa dall'indice PagoPA (`pip install pdnd-data-contract-cli`) o dal sorgente, con la versione fissata:

```bash
pip install "pdnd-data-contract-cli @ git+https://github.com/pagopa/pdnd-data-contract-cli@pdnd_datacontract_cli_v0.1.9"
```

`node scripts/pdnd-dc.cjs doctor` dice se manca. Quando manca, `check` è la verifica disponibile e il riepilogo lo dice, senza presentare il contratto come validato dalla specifica.

Per le rotture fra due versioni: `node scripts/pdnd-dc.cjs breaking <ref> dc-<entità>.yaml` confronta con un ref git, `breaking vecchio.yaml nuovo.yaml` con un file già nel workspace. Un campo rimosso o rinominato, un tipo cambiato, un `required` passato a `true` rompono i consumer e vanno scritti nella PR, non scoperti dopo. Senza la CLI ufficiale puoi leggere le due versioni e dire cosa si rompe, dichiarando che il confronto è manuale.

**Finito quando** `check` esce 0 sull'ultima versione del file e, se la CLI è installata, anche `lint`. Un avviso che scegli di lasciare ha una riga di motivazione nel riepilogo.

## 5. Consegna

Il contratto va committato insieme alla modifica di schema che lo ha reso necessario, così non resta indietro. Quando il data contract vive in un altro repo — `pagopa/pdnd-data-contracts` per i contratti delle entità del Data Lake — apri la PR là con `gh` e lascia intatto il repo di partenza.

**Finito quando** il file è committato, le verifiche del passo 4 sono verdi sull'ultima versione, e il messaggio della PR elenca da dove viene ogni campo non ovvio, le decisioni prese dall'utente e i buchi rimasti aperti.

## Revisione di un contratto esistente

Per un `dc-*.yaml` già scritto, i passi 1 e 2 diventano la lettura del file e delle sue sorgenti: verifica che ogni campo corrisponda ancora allo schema reale, che esempi e Avro siano allineati, e che i riferimenti (`quality.dataset`, `examples[].model`, `servicelevels`) puntino a ciò che il contratto dichiara. La checklist condivisa è in `references/governance.md`; i passi 4 e 5 restano identici.

## Riferimenti

- `references/specifica.md` — sezioni del file, campi obbligatori, tipi ammessi, vincoli per tipo, formato di esempi, quality, servicelevels. Da leggere quando scrivi o correggi una qualsiasi sezione.
- `references/governance.md` — regole PagoPA e checklist di revisione. Da leggere prima di dichiarare finito un contratto e quando revisioni un file esistente.
- `references/esempio-minimo.yaml` — un contratto conforme e commentato, come punto di partenza per la struttura.

Per il dettaglio formale la fonte è `datacontract.schema.json` nel repo `pagopa/pdnd-data-contract-specification`: se una regola di questi riferimenti e il tuo ricordo della specifica divergono, vincono i riferimenti, e in caso di dubbio si legge lo schema.

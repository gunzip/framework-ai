# framework-ai

Una skill per coding agent che scrive i data contract PagoPA della PDND: i file `dc-*.yaml` che descrivono una tabella del Data Lake secondo la [specifica](https://github.com/pagopa/pdnd-data-contract-specification) e che il [lint ufficiale](https://github.com/pagopa/pdnd-data-contract-cli) deve accettare.

L'agent non tira a indovinare. Ogni campo ha una sorgente letta — una migrazione, un'entità ORM, uno schema Avro, un altro contratto dello stesso repo — e finisce nel riepilogo come `file:riga`. Quello che le sorgenti non dicono diventa una domanda all'utente. È per questo che è una skill e non un servizio: il valore è nel contesto della codebase in cui gira.

## Come si usa

Dentro il repo del prodotto, con la skill installata:

```text
Scrivi il data contract della tabella creata da db/migration/V42__eservice_export.sql,
salvalo in data-contracts/ e verificalo.
```

L'agent legge la migrazione e il codice che la usa, apre un giro di domande su ciò che il codice non può dire (dominio, owner, retention, quali colonne sono PII), scrive il contratto, lancia `check` e chiude con le domande ancora aperte. Se il contratto esiste già, gli si chiede di aggiornarlo o di revisionarlo: la skill verifica che rispecchi ancora lo schema reale e che esempi e Avro non siano rimasti indietro.

## Cosa c'è dentro

```text
plugins/pdnd/
├── plugin.json
└── skills/pdnd-data-contract/
    ├── SKILL.md                  # i cinque passi: scansione, intervista, stesura, validazione, consegna
    ├── references/
    │   ├── specifica.md          # sezioni del file, campi obbligatori, tipi, vincoli
    │   ├── governance.md         # regole PagoPA e checklist di revisione
    │   └── esempio-minimo.yaml   # contratto conforme e commentato
    ├── scripts/pdnd-dc.cjs       # validatore, bundle autonomo (nessuna dipendenza da installare)
    └── evals/evals.json          # quattro casi nel formato harbor-bench di pagopa/dx
```

## I comandi

| Comando | Cosa fa |
| --- | --- |
| `check <file...>` | Controlla uno o più contratti e stampa i finding per gravità e area. `--json` per il dettaglio, `--strict` per trattare gli avvisi come errori. |
| `breaking <vecchio> <file>` | Confronta due versioni e dice cosa si rompe per i consumer. `<vecchio>` è un ref git (`origin/main`) o un file `.yaml`. |
| `doctor` | Verifica i prerequisiti: `git` e la CLI ufficiale. |

`check` esce 0 quando non trova errori, 1 quando ce ne sono, 2 sui problemi d'uso. Copre campi e `pii`, partizionamento, schema Avro, esempi CSV e JSON, quality, servicelevels, server e riferimenti interni.

Le regole che non si leggono dal file — un contratto per tabella, gli standard dei campi, come si risponde a una revisione — stanno in `references/`.

## Installazione

Con GitHub Copilot app, aggiungi questo repository come marketplace di plugin e installa `pdnd`:

```bash
copilot plugin marketplace add gunzip/framework-ai
copilot plugin install pdnd@framework-ai
```

Per provare la skill senza installarla, copia `plugins/pdnd/skills/pdnd-data-contract/` nella cartella delle skill del tuo agent (`~/.agents/skills/` per Copilot CLI e Claude Code, `.github/skills/` per un repo).

Il lint ufficiale è opzionale ma consigliato. Non è su PyPI pubblico: chi ha accesso all'indice PagoPA lo installa con `pip install pdnd-data-contract-cli`, gli altri dal sorgente, con la versione fissata:

```bash
pip install "pdnd-data-contract-cli @ git+https://github.com/pagopa/pdnd-data-contract-cli@pdnd_datacontract_cli_v0.1.9"
```

Poi `pdnd-data-contract-cli lint dc-<entità>.yaml`. Senza la CLI, la skill usa il validatore incluso e `doctor` te lo segnala.

## Sviluppo

Node 24 esegue i test TypeScript senza build intermedia.

```bash
npm install
npm test          # node --test test/*.test.ts
npm run typecheck
npm run build     # rigenera plugins/pdnd/skills/pdnd-data-contract/scripts/pdnd-dc.cjs
```

Il bundle è committato: dopo ogni modifica in `src/` va rigenerato, altrimenti la skill distribuita resta alla versione precedente.

Gli evals seguono il formato di [harbor-bench](https://github.com/pagopa/dx/tree/main/apps/harbor-bench) e si eseguono con quella CLI:

```bash
harbor-bench convert --scan-root plugins --out .harbor --config-out .harbor/config.yaml
harbor-bench compare plugins/pdnd/skills/pdnd-data-contract <ref> --token "$(gh auth token)"
```

## Da dove viene

Sostituisce l'applicativo SaaS `pagopa/pdnd-ai-bb-datacontractagent`: i controlli strutturali sono gli stessi, portati in TypeScript, ma non c'è un servizio da mantenere né una chiave API da pagare, e l'agent lavora sulla codebase di chi scrive il contratto.

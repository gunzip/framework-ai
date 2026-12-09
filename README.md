# framework-ai

Una skill per coding agent che scrive i data contract PagoPA della PDND: i file `dc-*.yaml` che descrivono le tabelle del Data Lake secondo la [specifica](https://github.com/pagopa/pdnd-data-contract-specification) e che il [lint ufficiale](https://github.com/pagopa/pdnd-data-contract-cli) deve accettare.

Il valore sta nell'ancoraggio: campi, tipi e vincoli vengono dalla codebase del consumer — migrazioni, entità ORM, schema Avro — e dalle sorgenti che il suo agent già raggiunge, come Confluence e Jira via MCP. Ciò che le sorgenti non dicono resta una domanda, non un'ipotesi.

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

Lo script `pdnd-dc` fa tre cose: `check <file...>` controlla il contratto e stampa i finding per gravità e area (`--json`, `--strict`), `breaking <ref> <file>` confronta il contratto con la versione su un ref git e dice cosa si rompe per i consumer, `doctor` verifica i prerequisiti.

`check` esce 0 quando non ci sono errori, 1 quando ce ne sono, 2 sui problemi d'uso. Copre campi e `pii`, partizionamento, schema Avro, esempi CSV e JSON, quality, servicelevels, server e riferimenti interni. Le regole che non si leggono dal file — un contratto per tabella, gli standard dei campi, come si risponde a una revisione — sono in `references/`.

## Installazione

Con GitHub Copilot app, aggiungi questo repository come marketplace di plugin e installa `pdnd`:

```bash
copilot plugin marketplace add gunzip/framework-ai
copilot plugin install pdnd@framework-ai
```

Per provare la skill senza installarla, copia `plugins/pdnd/skills/pdnd-data-contract/` nella cartella delle skill del tuo agent (`~/.agents/skills/` per Copilot CLI e Claude Code, `.github/skills/` per un repo).

Il lint ufficiale è opzionale ma consigliato. Non è su PyPI pubblico: chi ha accesso all'indice PagoPA lo installa con `pip install pdnd-data-contract-cli`, gli altri dal sorgente con la versione fissata:

```bash
pip install "pdnd-data-contract-cli @ git+https://github.com/pagopa/pdnd-data-contract-cli@pdnd_datacontract_cli_v0.1.9"
```

Poi `pdnd-data-contract-cli lint dc-<entità>.yaml`. Senza, la skill usa il validatore incluso e `doctor` te lo segnala.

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

La skill sostituisce l'applicativo SaaS `pagopa/pdnd-ai-bb-datacontractagent`: stesso dominio, stessi controlli strutturali portati in TypeScript, senza servizio da mantenere, senza chiave API propria e con il contesto del consumer al posto di un prompt generico.

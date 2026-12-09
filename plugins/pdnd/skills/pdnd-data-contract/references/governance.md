# Regole e revisione

Regole dell'organizzazione che il controllo strutturale non copre, più la checklist da applicare prima di dichiarare finito un contratto o di revisionarne uno esistente.

## Regole

**Un contratto, una tabella.** `target_tables` ha un solo elemento. La specifica ne ammette di più, ma un contratto per tabella tiene insieme controlli di qualità, service level, esempi e responsabilità. Se trovi più tabelle, la scelta di quale tenere è dell'utente: chiedila, non deciderla.

**PII e classificazione.** `pii` è obbligatorio su ogni campo che porta un valore; un contenitore non lo dichiara, le foglie dentro di esso sì. Un campo `pii: true` non può essere `classification: public`: un dato personale non è pubblico. La combinazione è quasi sempre una svista, e va corretta prima di consegnare.

**I technicalFields sono pari ai campi logici.** I `technicalFields` di `target_tables` sono colonne di primo livello della tabella fisica, non campi annidati di un campo logico. Vanno scritti con la stessa forma di un campo del modello e usati come gli altri in partizionamento, service levels ed esempi di qualità. Quando elenchi "tutte le colonne", unisci `fields` e `technicalFields`.

**I riferimenti restano nel contratto.** `quality.dataset` è una delle tabelle del contratto e `examples[].model` uno dei suoi modelli. Un valore che punta fuori descrive una tabella che il contratto non dichiara.

**Nomi.** File `dc-<entità>.yaml` in kebab-case. `id` come `urn:domain:subdomain:entity` tutto in kebab-case. `tableName` come `<db>.<layer>_<tabella>`, con `layer` tra `gold`, `silver`, `bronze` e `diamond`.

**Un campo, una sorgente.** Ogni campo del contratto corrisponde a una colonna reale e nasce da una sorgente letta: migrazione, DDL, entità, schema Avro, o una risposta dell'utente. Un campo aggiunto per completezza presunta è un campo che qualcuno consumerà e che non esiste.

**Il contratto segue lo schema.** Quando una migrazione cambia una colonna, il contratto si aggiorna nella stessa modifica, insieme ad Avro ed esempi. Un contratto che descrive una versione precedente è peggio di un contratto assente, perché i consumer si fidano.

## Standard dei campi

Alcuni nomi di campo hanno una forma standardizzata nell'organizzazione. Quando un campo del contratto corrisponde o somiglia a uno di questi, allinea tipo, pattern ed esempio.

| Campo | Tipo | Pattern | Esempio | Note |
| --- | --- | --- | --- | --- |
| `IUN` | `string` | `^[A-Z]{4}-[A-Z]{4}-[A-Z]{4}-[0-9]{6}-[A-Z]-[0-9]$` | `ABCD-EFGH-ILMN-202401-X-1` | identificativo univoco di una notifica SEND; il pattern è da confermare con la governance della data platform, quindi proponilo e non imporlo |

## Revisione

Passa la checklist in ordine e annota per ogni voce se è a posto o cosa manca. Distingui ciò che rompe da ciò che migliora: le due liste non si mescolano.

**Da correggere** — il contratto è sbagliato o resta ambiguo:

- un obbligatorio mancante: `dataContractSpecification`, `id`, `info` con `title`, `version`, `owner`, `contact`, e `pii` su ogni campo foglia;
- un campo del contratto che non esiste nello schema reale, o che esiste nello schema e manca nel contratto;
- un tipo che non corrisponde alla colonna, o un vincolo applicato a un tipo che non lo ammette (lunghezze su un numero, minimi su una stringa);
- `id` o `tableName` fuori pattern;
- `quality.dataset` o `examples[].model` che puntano fuori dal contratto;
- `partitionBy`, `timestampField`, `lastUpdateField`, campi di `updates` e `deletes` che nominano colonne inesistenti;
- Avro in disaccordo con i campi, o esempi che violano il tipo dichiarato;
- `pii: true` con `classification: public`;
- più di una `target_tables`, o un campo senza sorgente.

**Da migliorare** — il contratto è corretto ma si legge peggio:

- `description` che ripete il nome del campo invece di spiegarne la semantica;
- `title` assente dove il nome della colonna è criptico o abbreviato;
- `enum` mancante su una colonna che ammette un insieme chiuso di valori noti;
- `references` assente su una chiave esterna evidente;
- `example` poco rappresentativo o segnaposto (`TODO`, `xxx`, `lorem`);
- service levels assenti o generici dove la consegna ha una periodicità reale;
- esempi con una sola riga, quando la tabella reale ha casi diversi.

Chiudi la revisione con due elenchi separati e, per ogni voce, il valore attuale e quello proposto. Una voce "da migliorare" che l'utente ha già scartato non si ripropone.

## Rotture per i consumer

Un contratto già consegnato è un'interfaccia. Rompono chi lo consuma:

- rimuovere o rinominare un campo;
- cambiare il tipo di un campo;
- passare `required` da `false` a `true`;
- restringere `enum`, `minLength`, `maxLength`, `pattern`, `minimum`, `maximum` su valori che prima passavano;
- cambiare `model` o `tableName`;
- cambiare il tipo di un esempio che i consumer usano come riferimento di parsing.

Aggiungere campi, allargare un insieme, introdurre un nuovo modello o un nuovo esempio non rompono. Quando la modifica rompe, il contratto va in una versione nuova di `info.version` e la PR lo dice: chi consuma sa cosa lo aspetta prima di aggiornare. `node scripts/pdnd-dc.cjs breaking <ref> dc-<entità>.yaml` confronta con il branch di base e riconosce da sé le rotture meccaniche.

## Come si risponde a una revisione

Ogni voce dice dove guardare, cosa non va nel valore attuale e quale valore metterci. Se la correzione richiede una decisione — quale tabella tenere, se una scelta era voluta, quale URL è quello vero — poni la domanda invece di scegliere. Non citare la specifica a memoria: se una regola non è in questi due file, verifica sullo schema prima di usarla.

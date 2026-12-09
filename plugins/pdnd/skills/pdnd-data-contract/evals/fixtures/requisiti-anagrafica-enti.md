# Anagrafica enti erogatori per il cruscotto direzionale

Richiesta: PDND-1422 — a cura di Chiara Bertoldi (Area Dati)

Serve un estratto dell'anagrafica degli enti erogatori per alimentare il cruscotto
direzionale. L'estratto si aggiorna una volta al giorno e deve contenere, per ogni
ente, le informazioni che oggi vengono chieste a mano all'help desk.

Campi richiesti, così come li chiama il business:

- il codice fiscale dell'ente
- la denominazione
- la data di adesione alla PDND
- quanti e-service l'ente ha pubblicato
- se l'ente è attivo

Note sparse dalla riunione:

- il cruscotto fa i tagli per ente e per mese di adesione
- il codice fiscale compare anche negli esiti delle richieste di accesso, quindi
  potrebbe già esistere una tabella analoga
- non sappiamo quali tabelle siano a disposizione: chiedere al team che cura il
  data lake

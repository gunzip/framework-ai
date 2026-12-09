# Entity registry for the management dashboard

Request: PDND-1422 — owned by Chiara Bertoldi (Data Area)

We need an extract of the producing-entity registry to feed the management
dashboard. The extract refreshes once a day and must contain, for each entity,
the information that today is requested by hand from the help desk.

Fields requested, as the business names them:

- the entity's tax code
- the legal name
- the date the entity joined PDND
- how many e-services the entity has published
- whether the entity is active

Loose meeting notes:

- the dashboard slices by entity and by month of joining
- the tax code also appears in the outcomes of the access requests, so a
  similar table may already exist
- we do not know which tables are available: ask the team that maintains the
  data lake

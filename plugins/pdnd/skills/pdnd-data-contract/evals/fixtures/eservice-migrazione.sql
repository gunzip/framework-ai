-- V37__eservice_export.sql
-- Export giornaliero degli e-service verso il data lake.

CREATE TABLE IF NOT EXISTS silver_eservice_export (
    id                   uuid         NOT NULL,
    producer_id          uuid         NOT NULL,
    name                 varchar(255) NOT NULL,
    description          text,
    mode                 varchar(32)  NOT NULL,
    technology           varchar(32)  NOT NULL,
    producer_mail        varchar(255) NOT NULL,
    daily_calls_total    integer,
    published_at         timestamptz,
    archived_at          timestamptz,
    payload_raw          jsonb,
    dl_event_tms         timestamptz  NOT NULL DEFAULT now(),
    PRIMARY KEY (id)
);

COMMENT ON COLUMN silver_eservice_export.id IS 'Identificativo dell''e-service';
COMMENT ON COLUMN silver_eservice_export.producer_id IS 'Ente erogatore';
COMMENT ON COLUMN silver_eservice_export.producer_mail IS 'PEC dell''ente erogatore, usata per le notifiche';

CREATE INDEX IF NOT EXISTS silver_eservice_export_published_at_idx
    ON silver_eservice_export (published_at);

-- Nessuna partizione fisica: la tabella viene ripartita a valle da un job notturno.

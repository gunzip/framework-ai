-- V37__eservice_export.sql
-- Daily export of the e-services towards the data lake.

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

COMMENT ON COLUMN silver_eservice_export.id IS 'E-service identifier';
COMMENT ON COLUMN silver_eservice_export.producer_id IS 'Producing entity';
COMMENT ON COLUMN silver_eservice_export.producer_mail IS 'PEC of the producing entity, used for notifications';

CREATE INDEX IF NOT EXISTS silver_eservice_export_published_at_idx
    ON silver_eservice_export (published_at);

-- No physical partition: the table is split downstream by a nightly job.

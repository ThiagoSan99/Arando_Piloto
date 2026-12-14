-- Propuesta para PostgreSQL 9.5. Solo requiere 001_base.sql.
BEGIN;

CREATE TABLE arando.actuacion_caso (
    id bigserial PRIMARY KEY,
    caso_id bigint NOT NULL REFERENCES arando.caso_alerta,
    tipo text NOT NULL CHECK (tipo IN ('SEGUIMIENTO', 'CIERRE')),
    responsable text NOT NULL CHECK (btrim(responsable) <> ''),
    accion text CHECK (btrim(accion) <> ''),
    observaciones text CHECK (btrim(observaciones) <> ''),
    motivo text CHECK (btrim(motivo) <> ''),
    fecha_registro timestamptz NOT NULL,
    CHECK (
        (tipo = 'SEGUIMIENTO' AND accion IS NOT NULL AND motivo IS NULL)
        OR (tipo = 'CIERRE' AND accion IS NULL AND observaciones IS NULL AND motivo IS NOT NULL)
    )
);

CREATE INDEX actuacion_caso_historial ON arando.actuacion_caso (caso_id, id);
CREATE UNIQUE INDEX actuacion_caso_cierre_unico ON arando.actuacion_caso (caso_id)
    WHERE tipo = 'CIERRE';

COMMIT;

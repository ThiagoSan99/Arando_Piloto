BEGIN;
ALTER TABLE arando.sesion
  ADD COLUMN reemplaza_sesion_id bigint UNIQUE REFERENCES arando.sesion(id),
  ADD COLUMN motivo_cambio text;

ALTER TABLE arando.sesion
  ADD CONSTRAINT sesion_motivo_cambio_no_vacio
  CHECK (motivo_cambio IS NULL OR length(btrim(motivo_cambio)) > 0);
COMMIT;

-- Procedencia individual: el texto de SIMAT se conserva sin alteraciones.
BEGIN;
ALTER TABLE arando.estudiante ADD COLUMN punto_focal text
    CHECK (punto_focal IS NULL OR length(btrim(punto_focal)) > 0);
COMMIT;

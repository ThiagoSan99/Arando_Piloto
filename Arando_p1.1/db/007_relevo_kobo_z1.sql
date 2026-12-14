-- Releva el formulario publicado de Zona 1. PostgreSQL 9.5.
BEGIN;

SELECT pg_advisory_xact_lock(hashtext('DEMO-ARANDO-ASISTENCIA'));
LOCK TABLE arando.formulario_kobo, arando.campo_asistencia_kobo IN SHARE ROW EXCLUSIVE MODE;

DO $$
DECLARE
    origen constant text := 'ajALNif5LjuRGAP8jo2run';
    destino constant text := 'aofCKP5PkJKQ9Zoio73iGq';
    cantidad_origen integer;
    cantidad_destino integer;
BEGIN
    SELECT count(*) INTO cantidad_origen FROM arando.formulario_kobo
    WHERE uid = origen OR uid LIKE origen || '/%';
    IF cantidad_origen = 0 THEN
        RETURN;
    END IF;

    IF cantidad_origen <> 40 OR EXISTS (
        SELECT 1 FROM arando.formulario_kobo f
        JOIN arando.grupo_docente gd ON gd.id = f.grupo_docente_id
        JOIN arando.aula a ON a.id = gd.aula_id
        LEFT JOIN arando.campo_asistencia_kobo k ON k.formulario_uid = f.uid
        WHERE f.uid = origen OR f.uid LIKE origen || '/%'
        GROUP BY f.uid, f.formato, a.codigo_kobo
        HAVING f.uid IS DISTINCT FROM origen || '/' || a.codigo_kobo OR f.formato <> 'GRUPAL_V1'
            OR count(k.campo) <> 2
            OR count(*) FILTER (WHERE k.campo IN ('asistencia_' || a.codigo_kobo || '_1',
                                                 'asistencia_' || a.codigo_kobo || '_2')) <> 2
    ) THEN
        RAISE EXCEPTION 'La configuración de origen de Kobo Zona 1 está incompleta o en conflicto';
    END IF;

    SELECT count(*) INTO cantidad_destino FROM arando.formulario_kobo
    WHERE uid = destino OR uid LIKE destino || '/%';
    IF cantidad_destino = 0 THEN
        INSERT INTO arando.formulario_kobo (uid, grupo_docente_id, formato, activo)
        SELECT destino || substr(uid, length(origen) + 1), grupo_docente_id, formato, true
        FROM arando.formulario_kobo WHERE uid LIKE origen || '/%';

        INSERT INTO arando.campo_asistencia_kobo (formulario_uid, campo, estudiante_id)
        SELECT destino || substr(formulario_uid, length(origen) + 1), campo, estudiante_id
        FROM arando.campo_asistencia_kobo WHERE formulario_uid LIKE origen || '/%';
    ELSIF cantidad_destino <> 40 OR EXISTS (
        SELECT 1 FROM arando.formulario_kobo f
        LEFT JOIN arando.formulario_kobo d ON d.uid = destino || substr(f.uid, length(origen) + 1)
        WHERE f.uid LIKE origen || '/%'
          AND (d.grupo_docente_id IS DISTINCT FROM f.grupo_docente_id
               OR d.formato IS DISTINCT FROM f.formato OR d.activo IS DISTINCT FROM true)
    ) OR (SELECT count(*) FROM arando.campo_asistencia_kobo
          WHERE formulario_uid LIKE destino || '/%') <> 80 OR EXISTS (
        SELECT 1 FROM arando.campo_asistencia_kobo k
        LEFT JOIN arando.campo_asistencia_kobo d
          ON d.formulario_uid = destino || substr(k.formulario_uid, length(origen) + 1)
          AND d.campo = k.campo
        WHERE k.formulario_uid LIKE origen || '/%'
          AND d.estudiante_id IS DISTINCT FROM k.estudiante_id
    ) THEN
        RAISE EXCEPTION 'La configuración de destino de Kobo Zona 1 está incompleta o en conflicto';
    END IF;

    UPDATE arando.formulario_kobo SET activo = false, fecha_actualizacion = now()
    WHERE uid LIKE origen || '/%' AND activo;
END $$;

COMMIT;

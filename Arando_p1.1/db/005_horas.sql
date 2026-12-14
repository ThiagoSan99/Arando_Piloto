-- Reglas de horas presenciales. Requiere 001_base.sql. PostgreSQL 9.5.
BEGIN;

ALTER TABLE arando.clei ADD COLUMN horas_presenciales_maximas_semanales integer
    CHECK (horas_presenciales_maximas_semanales > 0);

CREATE FUNCTION arando.regla_horas_clei(codigo text)
RETURNS TABLE (meta integer, maximo integer)
LANGUAGE sql IMMUTABLE STRICT AS $$
    SELECT meta, maximo
    FROM (VALUES ('1', 'I', 400, 17), ('2', 'II', 400, 17),
                 ('3', 'III', 400, 17), ('4', 'IV', 400, 17),
                 ('5', 'V', 220, 8), ('6', 'VI', 220, 8)) AS regla(numero, romano, meta, maximo)
    CROSS JOIN LATERAL (
        SELECT regexp_replace(upper(btrim(codigo)), '^CLEI[[:space:]_.-]*', '') AS nivel
    ) AS normalizado
    WHERE nivel = romano OR ltrim(nivel, '0') = numero
       OR (numero = '1' AND upper(btrim(codigo)) = 'DEMO-Z1');
$$;

WITH reglados AS (
    SELECT c.id, r.meta, r.maximo
    FROM arando.clei c CROSS JOIN LATERAL arando.regla_horas_clei(c.codigo) r
)
UPDATE arando.clei c
SET horas_presenciales_requeridas = r.meta, horas_presenciales_maximas_semanales = r.maximo
FROM reglados r WHERE c.id = r.id;

CREATE FUNCTION arando.configurar_horas_clei() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
    regla record;
BEGIN
    SELECT * INTO regla FROM arando.regla_horas_clei(NEW.codigo);
    IF FOUND THEN
        NEW.horas_presenciales_requeridas := regla.meta;
        NEW.horas_presenciales_maximas_semanales := regla.maximo;
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER clei_configurar_horas
    BEFORE INSERT OR UPDATE OF codigo, horas_presenciales_requeridas, horas_presenciales_maximas_semanales
    ON arando.clei FOR EACH ROW EXECUTE PROCEDURE arando.configurar_horas_clei();

CREATE INDEX sesion_activa_por_grupo_fecha ON arando.sesion (grupo_id, fecha)
    WHERE estado IN ('PROGRAMADA', 'REALIZADA');

-- Una versión de fila por grupo serializa la programación aun con aislamientos
-- que conservan la instantánea de la transacción. La recepción bloquea el grupo
-- para leer su contexto, por lo que se usa una fila aparte para esta escritura.
CREATE TABLE arando.control_sesiones_grupo (
    grupo_id bigint PRIMARY KEY REFERENCES arando.grupo ON DELETE CASCADE
);

CREATE FUNCTION arando.comprobar_horario_sesion() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, arando AS $$
DECLARE
    inicio_semana date;
    limite integer;
    segundos numeric;
BEGIN
    IF NEW.estado NOT IN ('PROGRAMADA', 'REALIZADA') THEN
        RETURN NEW;
    END IF;
    IF TG_OP = 'UPDATE' THEN
        IF OLD.estado IN ('PROGRAMADA', 'REALIZADA')
           AND (OLD.grupo_id, OLD.fecha, OLD.hora_inicio, OLD.hora_fin)
               = (NEW.grupo_id, NEW.fecha, NEW.hora_inicio, NEW.hora_fin) THEN
            RETURN NEW;
        END IF;
    END IF;

    INSERT INTO arando.control_sesiones_grupo (grupo_id) VALUES (NEW.grupo_id)
    ON CONFLICT (grupo_id) DO UPDATE SET grupo_id = excluded.grupo_id;

    IF EXISTS (
        SELECT 1 FROM arando.sesion s
        WHERE s.grupo_id = NEW.grupo_id AND s.fecha = NEW.fecha AND s.id <> NEW.id
          AND s.estado IN ('PROGRAMADA', 'REALIZADA')
          AND s.hora_inicio < NEW.hora_fin AND s.hora_fin > NEW.hora_inicio
    ) THEN
        RAISE EXCEPTION 'La sesión se solapa con otra sesión del grupo'
            USING ERRCODE = '23514', CONSTRAINT = 'sesion_solapada';
    END IF;

    SELECT c.horas_presenciales_maximas_semanales INTO limite
    FROM arando.grupo g JOIN arando.clei c ON c.id = g.clei_id WHERE g.id = NEW.grupo_id;
    IF limite IS NOT NULL THEN
        inicio_semana := date_trunc('week', NEW.fecha::timestamp)::date;
        SELECT sum(extract(epoch FROM s.hora_fin - s.hora_inicio)::numeric) INTO segundos
        FROM arando.sesion s
        WHERE s.grupo_id = NEW.grupo_id AND s.fecha BETWEEN inicio_semana AND inicio_semana + 6
          AND s.estado IN ('PROGRAMADA', 'REALIZADA');
        IF segundos > limite * 3600::numeric THEN
            RAISE EXCEPTION 'La sesión supera el límite semanal de horas del CLEI'
                USING ERRCODE = '23514', CONSTRAINT = 'sesion_tope_semanal';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER sesion_comprobar_horario
    AFTER INSERT OR UPDATE OF grupo_id, fecha, hora_inicio, hora_fin, estado
    ON arando.sesion FOR EACH ROW EXECUTE PROCEDURE arando.comprobar_horario_sesion();

REVOKE EXECUTE ON FUNCTION arando.comprobar_horario_sesion() FROM public;

CREATE FUNCTION arando.horas_desde_segundos(segundos numeric) RETURNS numeric
LANGUAGE sql IMMUTABLE STRICT AS $$
    SELECT rtrim(rtrim(round(segundos / 3600, 10)::text, '0'), '.')::numeric;
$$;

-- Los acumulados admiten fracciones. PostgreSQL exige recrear la vista al cambiar sus tipos.
DROP VIEW arando.v_horas_matricula;
CREATE VIEW arando.v_horas_matricula AS
SELECT m.id AS matricula_id, m.estudiante_id, m.grupo_id,
       c.horas_presenciales_requeridas AS horas_requeridas,
       arando.horas_desde_segundos(h.segundos_cumplidos) AS horas_cumplidas,
       arando.horas_desde_segundos(greatest(meta.segundos - h.segundos_cumplidos, 0)) AS horas_pendientes,
       CASE WHEN meta.segundos = 0 THEN 0
            WHEN c.horas_presenciales_maximas_semanales IS NULL THEN
                arando.porcentaje((h.segundos_cumplidos / 3600)::bigint, c.horas_presenciales_requeridas)
            ELSE round(h.segundos_cumplidos * 100 / meta.segundos, 2)
       END AS porcentaje_cumplimiento,
       c.horas_presenciales_maximas_semanales AS horas_maximas_semanales,
       arando.horas_desde_segundos(h.segundos_registrados) AS horas_registradas,
       arando.horas_desde_segundos(h.segundos_registrados - h.segundos_cumplidos) AS horas_excedentes,
       CASE WHEN meta.segundos > 0 THEN h.segundos_cumplidos >= meta.segundos END AS cumple_horas,
       cierre.finalizada AS matricula_finalizada,
       CASE WHEN meta.segundos > 0 THEN cierre.finalizada AND h.segundos_cumplidos < meta.segundos
       END AS meta_pendiente_al_cierre,
       referencia.hoy AS fecha_corte,
       h.semanas
FROM arando.matricula m
JOIN arando.grupo g ON g.id = m.grupo_id
JOIN arando.clei c ON c.id = g.clei_id
CROSS JOIN LATERAL (
    SELECT c.horas_presenciales_requeridas * 3600::numeric AS segundos,
           c.horas_presenciales_maximas_semanales * 3600::numeric AS segundos_semanales
) AS meta
CROSS JOIN (SELECT (now() AT TIME ZONE 'America/Bogota')::date AS hoy) AS referencia
CROSS JOIN LATERAL (
    SELECT m.estado <> 'EN_CURSO' OR coalesce(m.fecha_fin < referencia.hoy, false) AS finalizada,
           least(m.fecha_fin, referencia.hoy) AS fecha_corte
) AS cierre
CROSS JOIN LATERAL (
    WITH calendario AS (
        SELECT inicio::date AS semana_inicio
        FROM generate_series(date_trunc('week', m.fecha_inicio::timestamp),
                             date_trunc('week', cierre.fecha_corte::timestamp),
                             interval '1 week') AS inicio
        WHERE m.fecha_inicio <= cierre.fecha_corte
    ), marcas AS (
        SELECT date_trunc('week', s.fecha::timestamp)::date AS semana_inicio,
               count(*) AS sesiones_con_marca,
               count(*) FILTER (WHERE a.estado = 'PRESENTE') AS sesiones_presentes,
               count(*) FILTER (WHERE a.revalidada) AS sesiones_revalidadas,
               count(*) FILTER (WHERE a.estado = 'AUSENTE' AND NOT a.revalidada) AS ausencias_efectivas,
               sum(CASE WHEN c.horas_presenciales_maximas_semanales IS NULL THEN 18000::numeric
                        ELSE extract(epoch FROM s.hora_fin - s.hora_inicio)::numeric END)
                    FILTER (WHERE a.estado = 'PRESENTE' OR a.revalidada) AS segundos_registrados
        FROM arando.v_asistencia_realizada a
        JOIN arando.sesion s ON s.id = a.sesion_id
        WHERE a.matricula_id = m.id
          AND (c.horas_presenciales_maximas_semanales IS NULL
               OR s.fecha BETWEEN m.fecha_inicio AND cierre.fecha_corte)
        GROUP BY date_trunc('week', s.fecha::timestamp)::date
    ), programacion AS (
        SELECT date_trunc('week', s.fecha::timestamp)::date AS semana_inicio,
               sum(extract(epoch FROM s.hora_fin - s.hora_inicio)::numeric) AS segundos_programados
        FROM arando.sesion s
        WHERE s.grupo_id = m.grupo_id AND s.estado IN ('PROGRAMADA', 'REALIZADA')
          AND s.fecha BETWEEN m.fecha_inicio AND CASE WHEN cierre.finalizada THEN cierre.fecha_corte
                ELSE least(m.fecha_fin, date_trunc('week', cierre.fecha_corte::timestamp)::date + 6) END
        GROUP BY date_trunc('week', s.fecha::timestamp)::date
    ), acumulados AS (
        SELECT semana_inicio, coalesce(segundos_registrados, 0) AS segundos_registrados,
               coalesce(segundos_programados, 0) AS segundos_programados,
               least(coalesce(segundos_registrados, 0), meta.segundos_semanales) AS segundos_cumplidos,
               (semana_inicio <= cierre.fecha_corte AND cierre.finalizada)
                   OR least(semana_inicio + 6, m.fecha_fin) < referencia.hoy AS semana_cerrada,
               coalesce(sesiones_con_marca, 0) AS sesiones_con_marca,
               coalesce(sesiones_presentes, 0) AS sesiones_presentes,
               coalesce(sesiones_revalidadas, 0) AS sesiones_revalidadas,
               coalesce(ausencias_efectivas, 0) AS ausencias_efectivas
        FROM calendario FULL JOIN marcas USING (semana_inicio)
        LEFT JOIN programacion USING (semana_inicio)
    ), semanas AS (
        SELECT *, CASE WHEN meta.segundos_semanales IS NOT NULL
                      THEN greatest(least(segundos_programados, meta.segundos_semanales) - segundos_cumplidos, 0)
                  END AS segundos_faltantes
        FROM acumulados
    )
    SELECT coalesce(sum(segundos_registrados), 0) AS segundos_registrados,
           coalesce(sum(segundos_cumplidos), 0) AS segundos_cumplidos,
           coalesce(json_agg(json_build_object(
               'semana_inicio', semana_inicio,
               'semana_fin', semana_inicio + 6,
               'semana_cerrada', semana_cerrada,
               'horas_programadas', arando.horas_desde_segundos(segundos_programados)::text,
               'horas_registradas', arando.horas_desde_segundos(segundos_registrados)::text,
               'horas_cumplidas', arando.horas_desde_segundos(segundos_cumplidos)::text,
               'horas_faltantes', arando.horas_desde_segundos(segundos_faltantes)::text,
               'alerta_semanal', semana_cerrada AND coalesce(segundos_faltantes > 0, false),
               'horas_excedentes', arando.horas_desde_segundos(segundos_registrados - segundos_cumplidos)::text,
               'horas_disponibles', arando.horas_desde_segundos(meta.segundos_semanales - segundos_cumplidos)::text,
               'sesiones_con_marca', sesiones_con_marca::text,
               'sesiones_presentes', sesiones_presentes::text,
               'sesiones_revalidadas', sesiones_revalidadas::text,
               'ausencias_efectivas', ausencias_efectivas::text
           ) ORDER BY semana_inicio), '[]'::json) AS semanas
    FROM semanas
) AS h;

COMMIT;

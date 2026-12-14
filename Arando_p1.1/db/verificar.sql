-- Solo para una base de PRUEBA con el esquema recién creado y vacío.
-- Las claves de prueba son negativas para no avanzar las secuencias de aplicación.
BEGIN;
SET LOCAL search_path = arando, pg_catalog;

INSERT INTO proyecto (id,nombre) VALUES (-1,'Proyecto de prueba');
INSERT INTO departamento (id,nombre,codigo_dane) VALUES (-1,'Departamento de prueba','05');
INSERT INTO municipio VALUES ('05001',-1,'Municipio de prueba');
INSERT INTO zona (id,proyecto_id,departamento_id,nombre) VALUES (-1,-1,-1,'Zona de prueba');
INSERT INTO institucion (id,zona_id,nombre,municipio_id) VALUES (-1,-1,'Sede A','05001'),(-2,-1,'Sede B','05001');
INSERT INTO aula (id,institucion_id,nombre) VALUES (-1,-1,'Aula A'),(-2,-2,'Aula B');
INSERT INTO clei (id,codigo,nombre,horas_presenciales_requeridas) VALUES (-1,'QA','Ciclo de prueba',20);
INSERT INTO docente (id,codigo,institucion_id,nombres,apellidos) VALUES (-1,'DOC-QA',-1,'Docente','Prueba');
INSERT INTO grupo (id,aula_id,clei_id) VALUES (-1,-1,-1),(-2,-2,-1);
INSERT INTO grupo_docente (id,grupo_id,docente_id,aula_id,institucion_id) VALUES (-1,-1,-1,-1,-1);
INSERT INTO asignacion_docente (id,grupo_docente_id,fecha_inicio) VALUES (-1,-1,'2026-01-01');
INSERT INTO estudiante (id,codigo) VALUES (-1,'QA-1'),(-2,'QA-2');
INSERT INTO carga_simat VALUES (2026,repeat('a',64));
INSERT INTO habilitacion_simat (id,carga_anio,estudiante_id,numero_fuente,zona_reportada,etc,municipio_id)
VALUES (-1,2026,-1,1,1,'ETC de prueba','05001');
INSERT INTO matricula (id,grupo_id,estudiante_id,fecha_inicio) VALUES (-1,-1,-1,'2026-01-01');
INSERT INTO sesion (id,grupo_docente_id,grupo_id,asignacion_id,fecha,hora_inicio,hora_fin,estado)
SELECT -n,-1,-1,-1,date '2026-02-01' + n,time '08:00',time '10:00','REALIZADA'
FROM generate_series(1,5) AS n;

-- Un formulario grupal incluye una sola pregunta mapeada. QA-2 queda sin marca.
INSERT INTO formulario_kobo (uid,grupo_docente_id,formato,activo) VALUES ('QA-GRUPO',-1,'GRUPAL_V1',true);
INSERT INTO campo_asistencia_kobo VALUES ('QA-GRUPO','marca_qa',-1);
INSERT INTO asistencia (id,estudiante_id,sesion_id,grupo_id,matricula_id,estado)
VALUES (-1,-1,-1,-1,-1,'PRESENTE'),(-2,-1,-2,-1,-1,'AUSENTE');
INSERT INTO importacion_kobo (id,formulario_uid,envio_id,formato,estado)
VALUES (-1,'QA-GRUPO',700,'GRUPAL_V1','CREADA');
INSERT INTO detalle_kobo VALUES (-1,-2,'marca_qa');
INSERT INTO caso_alerta (id,estudiante_id,nivel_actual,ausencias_efectivas) VALUES (-1,-1,'TEMPRANA',1);
INSERT INTO notificacion_ausencia
    (id,asistencia_referencia,asistencia_id,caso_id,identificador,destinatario,asunto,cuerpo)
VALUES (-1,-2,-2,-1,'00000000-0000-4000-8000-000000000001','qa@example.invalid','Prueba','Prueba');

DO $$
BEGIN
    IF porcentaje(1,32) <> 3.12 OR porcentaje(3,32) <> 9.38 OR porcentaje(1,0) <> 0
       OR porcentaje(23,160) <> 14.37 THEN
        RAISE EXCEPTION 'El redondeo se aparta del piloto';
    END IF;
    UPDATE sesion SET estado='PROGRAMADA' WHERE id=-5;
    BEGIN
        INSERT INTO asistencia (id,estudiante_id,sesion_id,grupo_id,estado) VALUES (-9,-1,-5,-1,'PRESENTE');
        RAISE EXCEPTION 'Se aceptó una asistencia en sesión programada';
    EXCEPTION WHEN check_violation THEN NULL; END;
    UPDATE sesion SET estado='REALIZADA' WHERE id=-5;
    IF NOT EXISTS (SELECT FROM v_indicadores_estudiante WHERE estudiante_id=-1 AND porcentaje_asistencia=50
                   AND ausencias_efectivas=1 AND nivel_riesgo='TEMPRANA')
       OR NOT EXISTS (SELECT FROM v_horas_matricula WHERE matricula_id=-1 AND horas_cumplidas=5)
       OR NOT EXISTS (SELECT FROM v_indicadores_estudiante WHERE estudiante_id=-2 AND marcas=0
                      AND porcentaje_asistencia=0 AND nivel_riesgo IS NULL) THEN
        RAISE EXCEPTION 'Falló el cálculo inicial o se contó una ausencia implícita';
    END IF;
    BEGIN
        INSERT INTO matricula (id,grupo_id,estudiante_id,fecha_inicio) VALUES (-2,-2,-1,'2026-01-02');
        RAISE EXCEPTION 'Se aceptó una segunda matrícula en curso';
    EXCEPTION WHEN unique_violation THEN NULL; END;
    BEGIN
        INSERT INTO grupo_docente VALUES (-2,-2,-1,-2,-2);
        RAISE EXCEPTION 'Se aceptó un docente de otra institución';
    EXCEPTION WHEN foreign_key_violation THEN NULL; END;
    BEGIN
        INSERT INTO asistencia (id,estudiante_id,sesion_id,grupo_id,matricula_id,estado)
        VALUES (-9,-2,-1,-1,-1,'PRESENTE');
        RAISE EXCEPTION 'Se aceptó la matrícula de otro estudiante';
    EXCEPTION WHEN foreign_key_violation THEN NULL; END;
    BEGIN
        INSERT INTO asistencia (id,estudiante_id,sesion_id,grupo_id,matricula_id,estado)
        VALUES (-9,-1,-1,-1,-1,'AUSENTE');
        RAISE EXCEPTION 'Se aceptó una marca contradictoria';
    EXCEPTION WHEN unique_violation THEN NULL; END;
    BEGIN
        INSERT INTO importacion_kobo (id,formulario_uid,envio_id,formato,estado)
        VALUES (-2,'QA-GRUPO',700,'GRUPAL_V1','EXISTENTE');
        RAISE EXCEPTION 'Se duplicó el recibo de Kobo';
    EXCEPTION WHEN unique_violation THEN NULL; END;
    BEGIN
        INSERT INTO caso_alerta (id,estudiante_id,nivel_actual,ausencias_efectivas) VALUES (-2,-1,'TEMPRANA',1);
        RAISE EXCEPTION 'Se aceptaron dos expedientes activos';
    EXCEPTION WHEN unique_violation THEN NULL; END;
    BEGIN
        INSERT INTO notificacion_ausencia (id,asistencia_referencia,identificador,destinatario,asunto,cuerpo)
        VALUES (-2,-2,'00000000-0000-4000-8000-000000000002','qa@example.invalid','Repetido','Prueba');
        RAISE EXCEPTION 'Se duplicó el aviso al mismo destinatario';
    EXCEPTION WHEN unique_violation THEN NULL; END;
END $$;

-- Dos decisiones históricas sobre la misma marca deben reconocer una sola sesión.
INSERT INTO revalidacion (id,asistencia_id,decision,tipo_autorizador,autorizado_por,registrado_por,motivo,fecha_decision)
VALUES (-1,-2,'RECHAZADA','DOCENTE','Docente de prueba','qa','Registro histórico','2026-02-05'),
       (-2,-2,'APROBADA','COORDINADOR','Coordinación de prueba','qa','Revisión histórica','2026-02-06');

DO $$
DECLARE
    n integer;
    nivel_esperado text;
BEGIN
    IF NOT EXISTS (SELECT FROM v_indicadores_estudiante WHERE estudiante_id=-1 AND porcentaje_asistencia=50
                   AND ausencias_historicas=1 AND ausencias_efectivas=0 AND nivel_riesgo IS NULL)
       OR NOT EXISTS (SELECT FROM v_horas_matricula WHERE matricula_id=-1 AND horas_cumplidas=10
                      AND horas_pendientes=10 AND porcentaje_cumplimiento=50) THEN
        RAISE EXCEPTION 'La revalidación alteró la marca original o el cálculo de horas/riesgo';
    END IF;
    FOR n IN 3..5 LOOP
        -- Histórico sin matrícula: cuenta para el riesgo, sin sumar horas a la matrícula.
        INSERT INTO asistencia (id,estudiante_id,sesion_id,grupo_id,estado) VALUES (-n,-1,-n,-1,'AUSENTE');
        nivel_esperado := CASE n WHEN 3 THEN 'TEMPRANA' WHEN 4 THEN 'AMARILLA' ELSE 'ROJA' END;
        IF NOT EXISTS (SELECT FROM v_indicadores_estudiante WHERE estudiante_id=-1 AND nivel_riesgo=nivel_esperado
                       AND ausencias_efectivas=n-2 AND ausencias_historicas=n-1) THEN
            RAISE EXCEPTION 'Falló el nivel esperado %', nivel_esperado;
        END IF;
    END LOOP;
    UPDATE caso_alerta SET estado='CERRADA', fecha_cierre=now() WHERE id=-1;
    IF NOT EXISTS (SELECT FROM v_indicadores_estudiante WHERE estudiante_id=-1 AND ausencias_efectivas=3)
       OR NOT EXISTS (SELECT FROM v_horas_matricula WHERE matricula_id=-1 AND horas_cumplidas=10) THEN
        RAISE EXCEPTION 'El cierre o el histórico sin matrícula alteraron los indicadores';
    END IF;
END $$;
ROLLBACK;

-- Datos ficticios exclusivos del clúster desechable de la prueba.
SET search_path = arando, pg_catalog;
INSERT INTO proyecto(id,nombre) VALUES (1,'QA');
INSERT INTO departamento(id,nombre) VALUES (1,'QA');
INSERT INTO zona(id,proyecto_id,departamento_id,nombre) VALUES (1,1,1,'QA');
INSERT INTO institucion(id,zona_id,nombre) VALUES (1,1,'QA');
INSERT INTO aula(id,institucion_id,nombre) VALUES (1,1,'QA');
INSERT INTO clei(id,codigo,nombre) VALUES (1,'QA','QA');
INSERT INTO grupo(id,aula_id,clei_id) VALUES (1,1,1);
INSERT INTO docente(id,codigo,institucion_id,nombres,apellidos) VALUES (1,'D1',1,'IDENTIDAD-PRUEBA','QA');
INSERT INTO grupo_docente(id,grupo_id,docente_id,aula_id,institucion_id) VALUES (1,1,1,1,1);
INSERT INTO estudiante(id,codigo,estado,aula_id,clei_id) VALUES(1,'E00001','ACTIVO',1,1);
INSERT INTO carga_simat(anio,huella_archivo) VALUES (2026,repeat('a',64));
INSERT INTO habilitacion_simat(carga_anio,estudiante_id,numero_fuente,zona_reportada,etc,punto_focal)
VALUES(2026,1,1,1,'QA','SIMAT-ORIGEN');
INSERT INTO asignacion_docente(id,grupo_docente_id,fecha_inicio,fecha_fin) VALUES (1,1,'2026-01-01','2026-01-31');
INSERT INTO matricula(id,grupo_id,estudiante_id,fecha_inicio,fecha_fin) VALUES(1,1,1,'2026-01-01','2026-01-31');
INSERT INTO formulario_kobo(uid,grupo_docente_id,formato,activo) VALUES('QA',1,'GRUPAL_V1',true);
INSERT INTO campo_asistencia_kobo VALUES('QA','asistencia_uno',1);
INSERT INTO sesion(id,grupo_docente_id,grupo_id,fecha,hora_inicio,hora_fin,estado) VALUES(1,1,1,'2026-01-01','08:00','10:00','REALIZADA'),(2,1,1,'2026-01-02','08:00','10:00','REALIZADA');
INSERT INTO asistencia(estudiante_id,sesion_id,grupo_id,matricula_id,estado) VALUES(1,1,1,1,'PRESENTE'),(1,2,1,1,'AUSENTE');

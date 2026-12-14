-- Datos anteriores a la migración 005, incluidos excesos ya registrados.
SET search_path = arando, pg_catalog;
INSERT INTO proyecto (id,nombre) VALUES (1,'QA de horas');
INSERT INTO departamento (id,nombre) VALUES (1,'QA');
INSERT INTO zona (id,proyecto_id,departamento_id,nombre) VALUES (1,1,1,'QA');
INSERT INTO institucion (id,zona_id,nombre) VALUES (1,1,'QA');
INSERT INTO aula (id,institucion_id,nombre) VALUES (1,1,'QA');
INSERT INTO clei (id,codigo,nombre,horas_presenciales_requeridas,horas_autonomas_requeridas) VALUES
    (1,'CLEI 01','Primero',250,30),(2,'clei-ii','Segundo',150,0),(3,'CLEI_3','Tercero',0,0),
    (4,'IV','Cuarto',0,0),(5,'05','Quinto',150,21),(6,'clei.vi','Sexto',0,0),
    (7,'DEMO-Z1','Demo',40,0),(8,'LEGADO-IV','Histórico',35,12);
INSERT INTO grupo (id,aula_id,clei_id) VALUES (1,1,1),(5,1,5),(8,1,8);
INSERT INTO docente (id,codigo,institucion_id,nombres,apellidos) VALUES (1,'D-QA',1,'Docente','QA');
INSERT INTO grupo_docente (id,grupo_id,docente_id,aula_id,institucion_id) VALUES
    (1,1,1,1,1),(5,5,1,1,1),(8,8,1,1,1);
INSERT INTO estudiante (id,codigo) VALUES
    (1,'QA-HORAS-1'),(2,'QA-HORAS-2'),(3,'QA-HORAS-3'),(4,'QA-HORAS-4'),(5,'QA-HORAS-5');
INSERT INTO matricula (id,grupo_id,estudiante_id,fecha_inicio,fecha_fin) VALUES
    (1,1,1,'2024-01-01','2024-01-28'),(2,5,2,'2024-01-07','2024-01-14'),
    (3,8,3,'2024-01-02','2024-01-07'),(4,5,4,'2024-02-01','2024-02-03'),
    (5,5,5,'2022-01-03','2022-07-17');
INSERT INTO sesion (id,grupo_docente_id,grupo_id,fecha,hora_inicio,hora_fin,estado) VALUES
    (101,1,1,'2023-12-31','08:00','09:00','REALIZADA'),
    (102,1,1,'2024-01-01','08:00','15:30','REALIZADA'),
    (103,1,1,'2024-01-03','08:00','15:30','REALIZADA'),
    (104,1,1,'2024-01-07','08:00','12:00','REALIZADA'),
    (105,1,1,'2024-01-08','08:00','11:45','REALIZADA'),
    (106,1,1,'2024-01-09','08:00','10:15','PROGRAMADA'),
    (107,1,1,'2024-01-10','08:00','11:00','CANCELADA'),
    (108,1,1,'2024-01-11','08:00','11:00','REPROGRAMADA'),
    (109,1,1,'2024-01-12','08:00','08:15','REALIZADA'),
    (110,1,1,'2024-01-15','08:00','09:00','PROGRAMADA'),
    (111,1,1,'2024-01-19','08:00','09:00','REALIZADA'),
    (501,5,5,'2024-01-05','08:00','12:00','REALIZADA'),
    (502,5,5,'2024-01-07','08:00','17:00','REALIZADA'),
    (503,5,5,'2024-01-08','08:00','09:30','REALIZADA'),
    (801,8,8,'2024-01-01','08:00','08:30','REALIZADA');
INSERT INTO sesion (id,grupo_docente_id,grupo_id,fecha,hora_inicio,hora_fin,estado)
SELECT 1000 + semana,5,5,date '2022-01-03' + 7 * semana,'08:00','16:00','REALIZADA'
FROM generate_series(0,27) semana;
INSERT INTO asistencia (id,estudiante_id,sesion_id,grupo_id,matricula_id,estado) VALUES
    (101,1,101,1,1,'PRESENTE'),(102,1,102,1,1,'PRESENTE'),(103,1,103,1,1,'AUSENTE'),
    (104,1,104,1,1,'PRESENTE'),(105,1,105,1,1,'AUSENTE'),(109,1,109,1,1,'PRESENTE'),
    (111,1,111,1,NULL,'PRESENTE'),(501,2,501,5,2,'PRESENTE'),(502,2,502,5,2,'PRESENTE'),
    (503,2,503,5,2,'PRESENTE'),(801,3,801,8,3,'PRESENTE');
INSERT INTO asistencia (id,estudiante_id,sesion_id,grupo_id,matricula_id,estado)
SELECT id,5,id,5,5,'PRESENTE' FROM sesion WHERE id BETWEEN 1000 AND 1027;
INSERT INTO revalidacion (asistencia_id,decision,tipo_autorizador,autorizado_por,registrado_por,motivo,fecha_decision) VALUES
    (103,'APROBADA','DOCENTE','Docente','QA','Decisión histórica','2024-01-04'),
    (103,'APROBADA','COORDINADOR','Coordinación','QA','Ratificación histórica','2024-01-05'),
    (105,'RECHAZADA','DOCENTE','Docente','QA','Decisión histórica','2024-01-09');

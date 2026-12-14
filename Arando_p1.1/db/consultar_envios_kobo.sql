-- Abrir en Query Tool de pgAdmin, en la base de Arando.
-- Una fila por estudiante y envío de los formularios publicados de Zona 1.
SELECT i.formulario_uid AS uid_formulario, i.envio_id AS envio_kobo,
       i.fecha_procesamiento AS recibido_en,
       s.id AS sesion_id, s.fecha AS fecha_clase, ins.codigo_kobo AS institucion,
       au.codigo_kobo AS aula, e.codigo AS estudiante,
       COALESCE(NULLIF(btrim(e.punto_focal), ''), NULLIF(btrim(h.punto_focal), '')) AS punto_focal,
       a.estado AS asistencia, k.campo_formulario
FROM arando.importacion_kobo i
JOIN arando.detalle_kobo k ON k.importacion_id = i.id
JOIN arando.asistencia a ON a.id = k.asistencia_id
JOIN arando.estudiante e ON e.id = a.estudiante_id
LEFT JOIN arando.habilitacion_simat h ON h.estudiante_id = e.id
JOIN arando.sesion s ON s.id = a.sesion_id
JOIN arando.grupo_docente gd ON gd.id = s.grupo_docente_id
JOIN arando.aula au ON au.id = gd.aula_id
JOIN arando.institucion ins ON ins.id = gd.institucion_id
WHERE i.formulario_uid IN ('ajALNif5LjuRGAP8jo2run', 'aofCKP5PkJKQ9Zoio73iGq')
ORDER BY i.id DESC, e.codigo;

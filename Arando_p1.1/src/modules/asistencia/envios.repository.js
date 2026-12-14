import { QueryTypes } from 'sequelize';

// La página contiene recibos completos aunque un envío tenga varias marcas.
export function listarEnvios(db, uid, antes) {
  return db.query(
    `WITH pagina AS (
        SELECT id, envio_id, fecha_procesamiento, formulario_uid
        FROM arando.importacion_kobo
        WHERE formulario_uid = $1 AND ($2::bigint IS NULL OR id < $2)
        ORDER BY id DESC LIMIT 50
      )
      SELECT p.id, p.envio_id, p.formulario_uid, p.fecha_procesamiento,
             s.id AS sesion_id, s.fecha, au.codigo_kobo AS aula,
             count(*)::integer AS marcas,
             count(*) FILTER (WHERE a.estado='PRESENTE')::integer AS presentes,
             count(*) FILTER (WHERE a.estado='AUSENTE')::integer AS ausentes
      FROM pagina p JOIN arando.detalle_kobo k ON k.importacion_id=p.id
      JOIN arando.asistencia a ON a.id=k.asistencia_id
      JOIN arando.sesion s ON s.id=a.sesion_id
      JOIN arando.grupo_docente gd ON gd.id=s.grupo_docente_id
      JOIN arando.aula au ON au.id=gd.aula_id
      GROUP BY p.id,p.envio_id,p.formulario_uid,p.fecha_procesamiento,s.id,s.fecha,au.codigo_kobo
      ORDER BY p.id DESC`,
    { type: QueryTypes.SELECT, bind: [uid, antes] },
  );
}

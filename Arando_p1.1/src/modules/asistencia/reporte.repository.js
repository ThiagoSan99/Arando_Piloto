import Sequelize from 'sequelize';
import { leerInstantanea } from '../../db/consultas.js';

export function reporteSesion(db, id) {
  return leerInstantanea(db, async (transaction) => {
    const opciones = { bind: [id], type: Sequelize.QueryTypes.SELECT, transaction };
    const [sesion] = await db.query(
      `SELECT s.id, s.fecha, s.hora_inicio, s.hora_fin, s.estado, s.grupo_id,
              a.codigo_kobo AS aula, i.codigo_kobo AS institucion, c.codigo AS clei, d.codigo AS docente
         FROM arando.sesion s JOIN arando.grupo_docente gd ON gd.id=s.grupo_docente_id
         JOIN arando.grupo g ON g.id=s.grupo_id JOIN arando.clei c ON c.id=g.clei_id
         JOIN arando.aula a ON a.id=g.aula_id JOIN arando.docente d ON d.id=gd.docente_id
         JOIN arando.institucion i ON i.id=gd.institucion_id
        WHERE s.id=$1`,
      opciones,
    );
    if (!sesion) return null;
    const marcas = await db.query(
      `SELECT e.codigo AS estudiante, COALESCE(NULLIF(btrim(e.punto_focal), ''), NULLIF(btrim(h.punto_focal), '')) AS punto_focal, a.estado, a.revalidada, a.matricula_id,
              COALESCE((SELECT json_agg(json_build_object('uid',i.formulario_uid,
                'envio_id', i.envio_id::text, 'campo', k.campo_formulario) ORDER BY i.id)
                FROM arando.detalle_kobo k JOIN arando.importacion_kobo i ON i.id=k.importacion_id
                WHERE k.asistencia_id=a.id), '[]'::json) AS procedencia
         FROM arando.v_asistencia_realizada a JOIN arando.estudiante e ON e.id=a.estudiante_id
         LEFT JOIN arando.habilitacion_simat h ON h.estudiante_id=e.id
        WHERE a.sesion_id=$1 ORDER BY e.codigo`,
      opciones,
    );
    const presentes = marcas.filter((marca) => marca.estado === 'PRESENTE').length;
    return {
      sesion,
      totales: { marcas: marcas.length, presentes, ausentes: marcas.length - presentes },
      marcas,
    };
  });
}

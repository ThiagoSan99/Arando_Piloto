import Sequelize from 'sequelize';
import { ErrorHttp } from '../../middlewares/errores.js';

const { QueryTypes, Transaction } = Sequelize;
const columnas = `s.id, s.grupo_docente_id, s.grupo_id, s.asignacion_id, s.horario_id,
  s.fecha, s.hora_inicio, s.hora_fin, s.estado, s.observaciones,
  s.reemplaza_sesion_id, s.motivo_cambio, s.fecha_creacion, s.fecha_actualizacion,
  gd.docente_id, d.codigo AS docente_codigo,
  gd.aula_id, au.nombre AS aula_nombre, gd.institucion_id,
  c.codigo AS clei_codigo, c.horas_presenciales_maximas_semanales`;

export function repositorioSesiones(db) {
  const select = (sql, bind, transaction) =>
    db.query(sql, { type: QueryTypes.SELECT, bind, transaction });
  async function bloqueoFecha(transaction, fecha) {
    await db.query('SELECT pg_advisory_xact_lock(hashtext($fecha))', {
      bind: { fecha },
      transaction,
    });
  }
  async function verificarDisponibilidad(transaction, grupo, fecha, inicio, fin, excluir = null) {
    const asignaciones = await select(
      `SELECT gd.id AS grupo_docente_id, gd.grupo_id, gd.docente_id, gd.aula_id, ad.id AS asignacion_id,
              d.codigo AS docente_codigo, au.nombre AS aula_nombre, c.codigo AS clei_codigo,
              c.horas_presenciales_maximas_semanales
       FROM arando.grupo_docente gd
       JOIN arando.grupo g ON g.id=gd.grupo_id
       JOIN arando.clei c ON c.id=g.clei_id AND c.activo
       JOIN arando.docente d ON d.id=gd.docente_id AND d.activo
       JOIN arando.aula au ON au.id=gd.aula_id AND au.activa
       JOIN arando.institucion i ON i.id=gd.institucion_id AND i.activa
       JOIN arando.asignacion_docente ad ON ad.grupo_docente_id=gd.id AND ad.activa
         AND ad.fecha_inicio <= $fecha AND (ad.fecha_fin IS NULL OR ad.fecha_fin >= $fecha)
       WHERE gd.id=$grupo FOR SHARE OF gd, ad, d`,
      { grupo, fecha },
      transaction,
    );
    const docencia = asignaciones[0];
    if (!docencia)
      throw new ErrorHttp(409, 'No hay asignación docente vigente para el grupo y la fecha.');
    const [conflicto] = await select(
      `SELECT s.id, s.grupo_docente_id, gd.docente_id, gd.aula_id
       FROM arando.sesion s JOIN arando.grupo_docente gd ON gd.id=s.grupo_docente_id
       WHERE s.fecha=$fecha AND s.estado IN ('PROGRAMADA','REALIZADA')
         AND ($excluir::bigint IS NULL OR s.id <> $excluir)
         AND s.hora_inicio < $fin::time AND s.hora_fin > $inicio::time
         AND (gd.docente_id=$docente OR gd.aula_id=$aula)
       LIMIT 1`,
      { fecha, inicio, fin, excluir, docente: docencia.docente_id, aula: docencia.aula_id },
      transaction,
    );
    if (conflicto)
      throw new ErrorHttp(409, 'El docente o el aula ya tiene una sesión en ese horario.');
    return docencia;
  }
  async function detalle(id, transaction) {
    const [sesion] = await select(
      `SELECT ${columnas} FROM arando.sesion s
       JOIN arando.grupo_docente gd ON gd.id=s.grupo_docente_id
       JOIN arando.docente d ON d.id=gd.docente_id JOIN arando.aula au ON au.id=gd.aula_id
       JOIN arando.grupo g ON g.id=gd.grupo_id JOIN arando.clei c ON c.id=g.clei_id
       WHERE s.id=$id`,
      { id },
      transaction,
    );
    if (!sesion) return null;
    const historial = await select(
      `WITH RECURSIVE cadena AS (
         SELECT id, reemplaza_sesion_id, fecha, hora_inicio, hora_fin, estado, motivo_cambio,
                fecha_creacion, fecha_actualizacion FROM arando.sesion WHERE id=$id
         UNION
         SELECT s.id, s.reemplaza_sesion_id, s.fecha, s.hora_inicio, s.hora_fin, s.estado,
                s.motivo_cambio, s.fecha_creacion, s.fecha_actualizacion
         FROM arando.sesion s JOIN cadena c ON s.id=c.reemplaza_sesion_id OR s.reemplaza_sesion_id=c.id
       ) SELECT DISTINCT * FROM cadena ORDER BY id`,
      { id },
      transaction,
    );
    return { ...sesion, historial };
  }
  return {
    listarSesiones(f) {
      return select(
        `SELECT ${columnas} FROM arando.sesion s
         JOIN arando.grupo_docente gd ON gd.id=s.grupo_docente_id
         JOIN arando.docente d ON d.id=gd.docente_id JOIN arando.aula au ON au.id=gd.aula_id
         JOIN arando.grupo g ON g.id=gd.grupo_id JOIN arando.clei c ON c.id=g.clei_id
         WHERE ($grupo::bigint IS NULL OR s.grupo_docente_id=$grupo)
           AND ($docente::bigint IS NULL OR gd.docente_id=$docente)
           AND ($estado::text IS NULL OR s.estado=$estado)
           AND ($desde::date IS NULL OR s.fecha >= $desde) AND ($hasta::date IS NULL OR s.fecha <= $hasta)
         ORDER BY s.fecha DESC, s.hora_inicio DESC, s.id DESC LIMIT $limit OFFSET $offset`,
        {
          grupo: f.grupo_docente_id,
          docente: f.docente_id,
          estado: f.estado,
          desde: f.desde,
          hasta: f.hasta,
          limit: f.limit,
          offset: f.offset,
        },
      );
    },
    listarAsignacionesVigentes(fecha) {
      return select(
        `SELECT gd.id AS grupo_docente_id, gd.grupo_id, g.clei_id, c.codigo AS clei_codigo,
                c.horas_presenciales_maximas_semanales, gd.docente_id,
                d.codigo AS docente_codigo,
                gd.aula_id, au.nombre AS aula_nombre, gd.institucion_id, i.nombre AS institucion_nombre,
                ad.id AS asignacion_id
         FROM arando.grupo_docente gd JOIN arando.grupo g ON g.id=gd.grupo_id
         JOIN arando.clei c ON c.id=g.clei_id AND c.activo
         JOIN arando.docente d ON d.id=gd.docente_id AND d.activo
         JOIN arando.aula au ON au.id=gd.aula_id AND au.activa
         JOIN arando.institucion i ON i.id=gd.institucion_id AND i.activa
         JOIN arando.asignacion_docente ad ON ad.grupo_docente_id=gd.id AND ad.activa
           AND ad.fecha_inicio <= $fecha AND (ad.fecha_fin IS NULL OR ad.fecha_fin >= $fecha)
         ORDER BY i.nombre, au.nombre, gd.id`,
        { fecha },
      );
    },
    detallarSesion(id) {
      return db.transaction(
        { isolationLevel: Transaction.ISOLATION_LEVELS.REPEATABLE_READ, readOnly: true },
        (t) => detalle(id, t),
      );
    },
    async programarSesion(datos) {
      return db.transaction(
        { isolationLevel: Transaction.ISOLATION_LEVELS.READ_COMMITTED },
        async (t) => {
          await bloqueoFecha(t, datos.fecha);
          const grupo = await verificarDisponibilidad(
            t,
            datos.grupo_docente_id,
            datos.fecha,
            datos.hora_inicio,
            datos.hora_fin,
          );
          const [row] = await select(
            `INSERT INTO arando.sesion(grupo_docente_id, grupo_id, asignacion_id, fecha, hora_inicio, hora_fin, estado)
           VALUES ($grupo, $grupoId, $asignacion, $fecha, $inicio, $fin, 'PROGRAMADA') RETURNING id`,
            {
              grupo: datos.grupo_docente_id,
              grupoId: grupo.grupo_id,
              asignacion: grupo.asignacion_id,
              fecha: datos.fecha,
              inicio: datos.hora_inicio,
              fin: datos.hora_fin,
            },
            t,
          );
          return detalle(row.id, t);
        },
      );
    },
    async cancelarSesion(id, motivo) {
      return db.transaction(
        { isolationLevel: Transaction.ISOLATION_LEVELS.READ_COMMITTED },
        async (t) => {
          const [s] = await select(
            'SELECT * FROM arando.sesion WHERE id=$id FOR UPDATE',
            { id },
            t,
          );
          if (!s) return null;
          if (s.estado !== 'PROGRAMADA')
            throw new ErrorHttp(409, 'Solo se pueden cancelar sesiones PROGRAMADA.');
          if (
            await select(
              'SELECT 1 FROM arando.asistencia WHERE sesion_id=$id LIMIT 1',
              { id },
              t,
            ).then((r) => r.length)
          )
            throw new ErrorHttp(
              409,
              'La sesión tiene marcas de asistencia y no se puede cancelar.',
            );
          await bloqueoFecha(t, s.fecha);
          await select(
            `UPDATE arando.sesion SET estado='CANCELADA', motivo_cambio=$motivo,
                      fecha_actualizacion=now() WHERE id=$id RETURNING id`,
            { id, motivo },
            t,
          );
          return detalle(id, t);
        },
      );
    },
    async reprogramarSesion(id, datos) {
      return db.transaction(
        { isolationLevel: Transaction.ISOLATION_LEVELS.READ_COMMITTED },
        async (t) => {
          const [s] = await select(
            'SELECT * FROM arando.sesion WHERE id=$id FOR UPDATE',
            { id },
            t,
          );
          if (!s) return null;
          if (s.estado !== 'PROGRAMADA')
            throw new ErrorHttp(409, 'Solo se pueden reprogramar sesiones PROGRAMADA.');
          if (
            await select(
              'SELECT 1 FROM arando.asistencia WHERE sesion_id=$id LIMIT 1',
              { id },
              t,
            ).then((r) => r.length)
          )
            throw new ErrorHttp(
              409,
              'La sesión tiene marcas de asistencia y no se puede reprogramar.',
            );
          for (const fecha of new Set([s.fecha, datos.fecha].sort())) await bloqueoFecha(t, fecha);
          const grupo = await verificarDisponibilidad(
            t,
            s.grupo_docente_id,
            datos.fecha,
            datos.hora_inicio,
            datos.hora_fin,
            id,
          );
          await select(
            `UPDATE arando.sesion SET estado='REPROGRAMADA', motivo_cambio=$motivo,
                      fecha_actualizacion=now() WHERE id=$id RETURNING id`,
            { id, motivo: datos.motivo },
            t,
          );
          const [row] = await select(
            `INSERT INTO arando.sesion(grupo_docente_id, grupo_id, asignacion_id, fecha, hora_inicio, hora_fin,
                                      estado, reemplaza_sesion_id, motivo_cambio)
           VALUES ($grupo, $grupoId, $asignacion, $fecha, $inicio, $fin, 'PROGRAMADA', $original, $motivo) RETURNING id`,
            {
              grupo: s.grupo_docente_id,
              grupoId: s.grupo_id,
              asignacion: grupo.asignacion_id,
              fecha: datos.fecha,
              inicio: datos.hora_inicio,
              fin: datos.hora_fin,
              original: id,
              motivo: datos.motivo,
            },
            t,
          );
          return detalle(row.id, t);
        },
      );
    },
  };
}

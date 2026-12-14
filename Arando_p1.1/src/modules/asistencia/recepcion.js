import { randomUUID } from 'node:crypto';
import Sequelize from 'sequelize';
import { ErrorAsistencia, normalizarEnvio } from './formulario.js';

async function buscarReenvio(consultar, uid, envio) {
  const [recibo] = await consultar(
    `SELECT id, formato, envio_uuid FROM arando.importacion_kobo
     WHERE formulario_uid = $uid AND envio_id = $id`,
    { uid, id: envio.id },
  );
  if (!recibo) return null;
  const detalles = await consultar(
    `SELECT k.campo_formulario, a.estado, s.id AS sesion_id,
            s.fecha = $fecha::date AND s.hora_inicio = $inicio::time AND s.hora_fin = $fin::time
              AND d.codigo = $docente AND i.codigo_kobo = $institucion
              AND au.codigo_kobo = $aula AS coincide
     FROM arando.detalle_kobo k JOIN arando.asistencia a ON a.id = k.asistencia_id
     JOIN arando.sesion s ON s.id = a.sesion_id
     JOIN arando.grupo_docente gd ON gd.id = s.grupo_docente_id
     JOIN arando.grupo g ON g.id = gd.grupo_id
     JOIN arando.clei c ON c.id = g.clei_id
     JOIN arando.docente d ON d.id = gd.docente_id
     JOIN arando.institucion i ON i.id = gd.institucion_id
     JOIN arando.aula au ON au.id = gd.aula_id
     WHERE k.importacion_id = $recibo`,
    { ...envio, recibo: recibo.id },
  );
  if (
    !detalles.length ||
    recibo.formato !== 'GRUPAL_V1' ||
    (recibo.envio_uuid || null) !== (envio.uuid || null) ||
    detalles.length !== Object.keys(envio.marcas).length ||
    detalles.some((d) => !d.coincide || d.estado !== envio.marcas[d.campo_formulario])
  ) {
    throw new ErrorAsistencia('El identificador del envío ya corresponde a otra respuesta.');
  }
  return {
    importacion_id: recibo.id,
    sesion_id: detalles[0].sesion_id,
    estado: 'EXISTENTE',
    marcas: detalles.length,
  };
}

async function cargarContexto(consultar, formulario, envio) {
  const [grupo] = await consultar(
    `SELECT gd.id AS docencia, g.id AS grupo, g.aula_id, g.clei_id, ad.id AS asignacion
     FROM arando.grupo_docente gd JOIN arando.grupo g ON g.id = gd.grupo_id
     JOIN arando.docente d ON d.id = gd.docente_id
     JOIN arando.institucion i ON i.id = gd.institucion_id
     JOIN arando.aula au ON au.id = gd.aula_id JOIN arando.clei c ON c.id = g.clei_id
     JOIN arando.asignacion_docente ad ON ad.grupo_docente_id = gd.id
     WHERE gd.id = $docencia AND d.codigo = $docente AND i.codigo_kobo = $institucion
       AND au.codigo_kobo = $aula
       AND d.activo AND i.activa AND au.activa AND c.activo
       AND ad.activa AND ad.fecha_inicio <= $fecha AND (ad.fecha_fin IS NULL OR ad.fecha_fin >= $fecha)
     FOR SHARE OF gd, g, d, i, au, c, ad`,
    { ...envio, docencia: formulario.grupo_docente_id },
  );
  if (!grupo)
    throw new ErrorAsistencia('El contexto o la asignación docente no corresponde al envío.');
  return grupo;
}

async function resolverCampos(consultar, uid, envio) {
  // Bloquear siempre en el mismo orden también serializa el cálculo de riesgo entre formularios.
  const campos = await consultar(
    `SELECT k.campo, e.id AS estudiante, e.aula_id, e.clei_id
     FROM arando.campo_asistencia_kobo k JOIN arando.estudiante e ON e.id = k.estudiante_id
     WHERE k.formulario_uid = $uid ORDER BY e.id FOR UPDATE OF e FOR SHARE OF k`,
    { uid },
  );
  if (
    !campos.length ||
    campos.length !== Object.keys(envio.marcas).length ||
    campos.some((c) => !Object.hasOwn(envio.marcas, c.campo))
  ) {
    throw new ErrorAsistencia(
      'Las preguntas de asistencia deben coincidir con el mapeo autorizado.',
    );
  }
  return campos;
}

async function cargarMatriculas(consultar, uid, grupo, envio) {
  const campos = await resolverCampos(consultar, uid, envio);
  const matriculas = await consultar(
    `SELECT m.id, m.estudiante_id FROM arando.matricula m
     WHERE m.estudiante_id = ANY($estudiantes::bigint[]) AND m.grupo_id = $grupo AND m.estado = 'EN_CURSO'
       AND m.fecha_inicio <= $fecha AND (m.fecha_fin IS NULL OR m.fecha_fin >= $fecha)
     ORDER BY m.estudiante_id FOR SHARE OF m`,
    {
      estudiantes: campos.map((campo) => campo.estudiante),
      grupo: grupo.grupo,
      fecha: envio.fecha,
    },
  );
  const porEstudiante = new Map(matriculas.map((m) => [m.estudiante_id, m.id]));
  return campos.map((campo) => {
    const matricula = porEstudiante.get(campo.estudiante);
    if (!matricula || campo.aula_id !== grupo.aula_id || campo.clei_id !== grupo.clei_id) {
      throw new ErrorAsistencia('Un estudiante del envío carece de matrícula vigente en el grupo.');
    }
    return { ...campo, matricula, estado: envio.marcas[campo.campo] };
  });
}

async function obtenerSesion(consultar, grupo, envio) {
  const contexto = { ...grupo, fecha: envio.fecha, inicio: envio.inicio, fin: envio.fin };
  const [creada] = await consultar(
    `INSERT INTO arando.sesion(grupo_docente_id, grupo_id, asignacion_id, fecha, hora_inicio, hora_fin, estado)
     VALUES ($docencia, $grupo, $asignacion, $fecha, $inicio, $fin, 'REALIZADA')
     ON CONFLICT (grupo_docente_id, fecha, hora_inicio) DO NOTHING RETURNING id`,
    contexto,
  );
  if (creada) return creada.id;
  const [sesion] = await consultar(
    `SELECT id, estado FROM arando.sesion WHERE grupo_docente_id = $docencia AND fecha = $fecha
       AND hora_inicio = $inicio AND hora_fin = $fin AND estado IN ('REALIZADA','PROGRAMADA')
     FOR UPDATE`,
    contexto,
  );
  if (!sesion)
    throw new ErrorAsistencia('La sesión existente tiene otro horario o un estado incompatible.');
  if (sesion.estado === 'PROGRAMADA') {
    await consultar(
      `UPDATE arando.sesion SET estado = 'REALIZADA', asignacion_id = $asignacion,
         fecha_actualizacion = now() WHERE id = $id RETURNING id`,
      { id: sesion.id, asignacion: grupo.asignacion },
    );
  }
  return sesion.id;
}

async function registrarAusencia(consultar, estudiante, asistencia, destinatarios) {
  const [caso] = await consultar(
    `INSERT INTO arando.caso_alerta(estudiante_id, nivel_actual, ausencias_efectivas)
     SELECT estudiante_id, nivel_riesgo, ausencias_efectivas FROM arando.v_indicadores_estudiante
     WHERE estudiante_id = $estudiante
     ON CONFLICT (estudiante_id) WHERE estado IN ('ABIERTA','EN_SEGUIMIENTO') DO UPDATE
       SET nivel_actual = EXCLUDED.nivel_actual, ausencias_efectivas = EXCLUDED.ausencias_efectivas,
           fecha_actualizacion = now()
     RETURNING id`,
    { estudiante },
  );
  for (const destinatario of new Set(destinatarios)) {
    await consultar(
      `INSERT INTO arando.notificacion_ausencia
         (asistencia_referencia, asistencia_id, caso_id, identificador, destinatario, asunto, cuerpo)
       VALUES ($asistencia, $asistencia, $caso, $uuid, $destinatario,
         'Arando: ausencia registrada', 'Hay una ausencia nueva. Consulte el caso en Arando.')
       ON CONFLICT (asistencia_referencia, destinatario) DO NOTHING RETURNING id`,
      { asistencia, caso: caso.id, uuid: randomUUID(), destinatario },
    );
  }
}

async function guardarMarca(consultar, campo, grupo, sesion, destinatarios) {
  const valores = { ...campo, grupo, sesion };
  const [nueva] = await consultar(
    `INSERT INTO arando.asistencia(estudiante_id, sesion_id, grupo_id, matricula_id, estado)
     VALUES ($estudiante, $sesion, $grupo, $matricula, $estado)
     ON CONFLICT (estudiante_id, sesion_id) DO NOTHING RETURNING id`,
    valores,
  );
  if (nueva) {
    if (campo.estado === 'AUSENTE')
      await registrarAusencia(consultar, campo.estudiante, nueva.id, destinatarios);
    return { id: nueva.id, nueva: true, campo: campo.campo };
  }
  const [previa] = await consultar(
    `SELECT id FROM arando.asistencia WHERE estudiante_id = $estudiante AND sesion_id = $sesion
       AND estado = $estado FOR SHARE`,
    valores,
  );
  if (!previa) throw new ErrorAsistencia('La marca existente contradice la asistencia recibida.');
  return { id: previa.id, nueva: false, campo: campo.campo };
}

export async function recibirEnvio(db, uid, respuesta, destinatarios = []) {
  const envio = normalizarEnvio(respuesta);
  return db
    .transaction(async (transaction) => {
      const consultar = (sql, bind) =>
        db.query(sql, { type: Sequelize.QueryTypes.SELECT, bind, transaction });
      // Un mismo UID cubre varias aulas. Dos copias de un envío comparten este bloqueo
      // incluso si una de ellas cambió el aula. Una colisión de hash solo serializa dos recibos.
      await consultar('SELECT pg_advisory_xact_lock(hashtext($uid), hashtext($id))', {
        uid,
        id: envio.id,
      });
      const repetido = await buscarReenvio(consultar, uid, envio);
      if (repetido) return repetido;
      const claveAula = uid + '/' + envio.aula;
      const [formulario] = await consultar(
        `SELECT grupo_docente_id, activo, formato FROM arando.formulario_kobo WHERE uid = $uid FOR UPDATE`,
        { uid: claveAula },
      );
      if (!formulario?.activo || formulario.formato !== 'GRUPAL_V1') {
        throw new ErrorAsistencia(
          'El formulario requiere una configuración grupal activa para el aula.',
        );
      }
      const grupo = await cargarContexto(consultar, formulario, envio);
      const campos = await cargarMatriculas(consultar, claveAula, grupo, envio);
      const sesion = await obtenerSesion(consultar, grupo, envio);
      const marcas = [];
      for (const campo of campos) {
        marcas.push(await guardarMarca(consultar, campo, grupo.grupo, sesion, destinatarios));
      }
      const estado = marcas.some((m) => m.nueva) ? 'CREADA' : 'EXISTENTE';
      const [recibo] = await consultar(
        `INSERT INTO arando.importacion_kobo(formulario_uid, envio_id, envio_uuid, formato, estado)
       VALUES ($uid, $id, $uuid, 'GRUPAL_V1', $estado) RETURNING id`,
        { uid, id: envio.id, uuid: envio.uuid || null, estado },
      );
      for (const marca of marcas) {
        await consultar(
          `INSERT INTO arando.detalle_kobo(importacion_id, asistencia_id, campo_formulario)
         VALUES ($recibo, $asistencia, $campo) RETURNING asistencia_id`,
          { recibo: recibo.id, asistencia: marca.id, campo: marca.campo },
        );
      }
      return { importacion_id: recibo.id, sesion_id: sesion, estado, marcas: marcas.length };
    })
    .catch((error) => {
      const original = error.original || error.parent;
      if (original?.code === '23514' && original.constraint === 'sesion_tope_semanal') {
        throw new ErrorAsistencia('La sesión supera el límite semanal de horas del CLEI.');
      }
      if (original?.code === '23514' && original.constraint === 'sesion_solapada') {
        throw new ErrorAsistencia('La sesión se solapa con otra sesión del grupo.');
      }
      throw error;
    });
}

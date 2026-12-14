import { validarFecha } from '../../middlewares/validacion.js';
import catalogo from './catalogo-z1.json' with { type: 'json' };

const aulas = new Map(catalogo.map((grupo) => [grupo.aula, grupo]));

export class ErrorAsistencia extends Error {}

function obligatorio(envio, campo) {
  const valor = envio[campo];
  if (typeof valor !== 'string' || !valor.trim() || valor.includes('\0')) {
    throw new ErrorAsistencia('Valor inválido en ' + campo + '.');
  }
  return valor;
}

function horaLocal(valor) {
  if (/^h\d{4}$/.test(valor)) {
    const minutos = Number(valor.slice(1));
    if (minutos > 1439) throw new ErrorAsistencia('Hora de sesión inválida.');
    const horas = String(Math.floor(minutos / 60)).padStart(2, '0');
    const resto = String(minutos % 60).padStart(2, '0');
    return `${horas}:${resto}:00`;
  }
  const partes =
    /^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d)(?:\.(\d{1,6}))?)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)?$/.exec(
      valor,
    );
  if (!partes) throw new ErrorAsistencia('Hora de sesión inválida.');
  const fraccion = (partes[4] || '').replace(/0+$/, '');
  return partes[1] + ':' + partes[2] + ':' + (partes[3] || '00') + (fraccion ? '.' + fraccion : '');
}

export function normalizarEnvio(envio) {
  if (!envio || typeof envio !== 'object' || Array.isArray(envio)) {
    throw new ErrorAsistencia('Se requiere un envío de Kobo.');
  }
  if (
    !Object.hasOwn(envio, 'codigo_institucion_001_001') ||
    envio.codigo_institucion_001_001 !== 'INST-PRUEBA-001'
  ) {
    throw new ErrorAsistencia(
      'La aceptación institucional requiere responder «Sí» en codigo_institucion_001_001.',
    );
  }
  const grupo = aulas.get(envio.aula);
  if (!grupo) throw new ErrorAsistencia('El aula no pertenece al formulario de Zona 1.');
  for (const campo of ['departamento', 'municipio', 'institucion', 'docente']) {
    if (envio[campo] !== grupo[campo])
      throw new ErrorAsistencia('El campo ' + campo + ' no corresponde al aula.');
  }
  const id = String(envio._id);
  if (
    (typeof envio._id !== 'string' && !Number.isSafeInteger(envio._id)) ||
    !/^[1-9]\d{0,18}$/.test(id) ||
    BigInt(id) > 9223372036854775807n
  ) {
    throw new ErrorAsistencia('Identificador de envío inválido.');
  }
  const fecha = obligatorio(envio, 'fecha');
  try {
    validarFecha(new URLSearchParams({ fecha }));
  } catch {
    throw new ErrorAsistencia('Fecha de sesión inválida.');
  }
  const hoy = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Bogota' }).format(new Date());
  if (fecha > hoy) throw new ErrorAsistencia('La sesión tiene una fecha futura.');
  const inicio = horaLocal(obligatorio(envio, 'hora_inicio'));
  const fin = horaLocal(obligatorio(envio, 'hora_fin'));
  if (fin <= inicio) throw new ErrorAsistencia('El fin debe ser posterior al inicio.');
  const segundos = (hora) => {
    const [h, m, s] = hora.split(':').map(Number);
    return h * 3600 + m * 60 + s;
  };
  if (segundos(fin) - segundos(inicio) > 17 * 3600)
    throw new ErrorAsistencia('La sesión no puede durar más de 17 horas.');
  const marcas = Object.create(null);
  for (const [campo, estado] of Object.entries(envio)) {
    if (!campo.startsWith('asistencia_') || estado === null || estado === '') continue;
    if (!grupo.campos.includes(campo))
      throw new ErrorAsistencia('El envío contiene una marca ajena al aula.');
    if (!['PRESENTE', 'AUSENTE'].includes(estado))
      throw new ErrorAsistencia('Estado de asistencia inválido.');
    marcas[campo] = estado;
  }
  if (grupo.campos.some((campo) => !marcas[campo]))
    throw new ErrorAsistencia('Faltan marcas del aula.');
  return {
    id,
    uuid: envio._uuid == null ? null : obligatorio(envio, '_uuid'),
    fecha,
    inicio,
    fin,
    marcas,
    docente: grupo.docente,
    institucion: grupo.institucion,
    aula: grupo.aula,
  };
}

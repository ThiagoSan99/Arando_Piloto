import { ErrorEntrada } from '../../middlewares/validacion.js';

const ESTADOS = ['PROGRAMADA', 'REALIZADA', 'CANCELADA', 'REPROGRAMADA'];
const CAMPOS_SESION = ['grupo_docente_id', 'fecha', 'hora_inicio', 'hora_fin'];

function campos(cuerpo, permitidos) {
  if (
    !cuerpo ||
    typeof cuerpo !== 'object' ||
    Array.isArray(cuerpo) ||
    Object.keys(cuerpo).some((k) => !permitidos.includes(k))
  )
    throw new ErrorEntrada('Los campos de la solicitud son inválidos.');
}
export function validarIdSesion(value) {
  if (!/^[1-9]\d*$/.test(String(value)) || BigInt(value) > 9223372036854775807n)
    throw new ErrorEntrada('Identificador de sesión inválido.');
  return String(value);
}
function id(value, campo) {
  if (
    (typeof value !== 'string' && typeof value !== 'number') ||
    (typeof value === 'number' && !Number.isSafeInteger(value))
  )
    throw new ErrorEntrada(`El campo ${campo} es inválido.`);
  if (!/^[1-9]\d*$/.test(String(value)) || BigInt(value) > 9223372036854775807n)
    throw new ErrorEntrada(`El campo ${campo} es inválido.`);
  return String(value);
}
function fecha(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000'))
    throw new ErrorEntrada('La fecha debe usar YYYY-MM-DD.');
  const d = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(d.valueOf()) || d.toISOString().slice(0, 10) !== value)
    throw new ErrorEntrada('La fecha no existe.');
  return value;
}
function hora(value, campo) {
  if (typeof value !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(value))
    throw new ErrorEntrada(`El campo ${campo} debe usar HH:MM.`);
  return value.length === 5 ? `${value}:00` : value;
}
function horario(datos) {
  const inicio = hora(datos.hora_inicio, 'hora_inicio');
  const fin = hora(datos.hora_fin, 'hora_fin');
  if (fin <= inicio) throw new ErrorEntrada('La hora_fin debe ser posterior a hora_inicio.');
  return { fecha: fecha(datos.fecha), hora_inicio: inicio, hora_fin: fin };
}
function motivo(value) {
  if (
    typeof value !== 'string' ||
    !value.trim() ||
    value.trim().length > 1000 ||
    value.includes('\u0000')
  )
    throw new ErrorEntrada('El motivo es obligatorio y debe tener hasta 1000 caracteres.');
  return value.trim();
}
export function validarNuevaSesion(cuerpo) {
  campos(cuerpo, CAMPOS_SESION);
  return { grupo_docente_id: id(cuerpo.grupo_docente_id, 'grupo_docente_id'), ...horario(cuerpo) };
}
export function validarCambioSesion(cuerpo) {
  campos(cuerpo, ['fecha', 'hora_inicio', 'hora_fin', 'motivo']);
  return { ...horario(cuerpo), motivo: motivo(cuerpo.motivo) };
}
export function validarMotivo(cuerpo) {
  campos(cuerpo, ['motivo']);
  return { motivo: motivo(cuerpo.motivo) };
}
export function validarFiltrosSesion(consulta) {
  const permitidos = [
    'grupo_docente_id',
    'docente_id',
    'estado',
    'desde',
    'hasta',
    'limit',
    'offset',
  ];
  if ([...consulta.keys()].some((k) => !permitidos.includes(k)))
    throw new ErrorEntrada('Parámetro de consulta desconocido.');
  for (const k of permitidos)
    if (consulta.getAll(k).length > 1) throw new ErrorEntrada(`Indica un solo valor para ${k}.`);
  const estado = consulta.get('estado');
  if (estado && !ESTADOS.includes(estado)) throw new ErrorEntrada('Estado de sesión inválido.');
  const desde = consulta.get('desde') ? fecha(consulta.get('desde')) : null;
  const hasta = consulta.get('hasta') ? fecha(consulta.get('hasta')) : null;
  if (desde && hasta && desde > hasta) throw new ErrorEntrada('El rango de fechas es inválido.');
  const numero = (k, d, max) => {
    const raw = consulta.get(k);
    if (raw === null) return d;
    if (!/^\d+$/.test(raw) || Number(raw) < (k === 'limit' ? 1 : 0) || Number(raw) > max)
      throw new ErrorEntrada(`El parámetro ${k} es inválido.`);
    return Number(raw);
  };
  return {
    grupo_docente_id: consulta.has('grupo_docente_id')
      ? id(consulta.get('grupo_docente_id'), 'grupo_docente_id')
      : null,
    docente_id: consulta.has('docente_id') ? id(consulta.get('docente_id'), 'docente_id') : null,
    estado,
    desde,
    hasta,
    limit: numero('limit', 50, 100),
    offset: numero('offset', 0, 100000),
  };
}
export { fecha as validarFecha };

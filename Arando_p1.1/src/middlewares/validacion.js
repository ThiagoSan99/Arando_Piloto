export class ErrorEntrada extends Error {
  constructor(message) {
    super(message);
    this.name = 'ErrorEntrada';
  }
}

const MENSAJE_RUTA_MAL_CODIFICADA = 'Ruta mal codificada.';
const MENSAJE_MATRICULA_INVALIDA = 'Identificador de matrícula inválido.';
const MENSAJE_FECHA_INVALIDA = 'Indica una fecha válida en formato AAAA-MM-DD.';

const MATRICULA_RE = /^[1-9]\d{0,18}$/;
const FECHA_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MATRICULA_MAX = 9223372036854775807n;

function contieneNul(valor) {
  return valor.includes('\u0000');
}

export function validarClave(segmento, mensaje) {
  let decodificado;
  try {
    decodificado = decodeURIComponent(segmento);
  } catch {
    throw new ErrorEntrada(MENSAJE_RUTA_MAL_CODIFICADA);
  }

  if (decodificado.length === 0 || /^\s*$/.test(decodificado) || contieneNul(decodificado)) {
    throw new ErrorEntrada(mensaje);
  }

  return decodificado;
}

export function validarMatricula(segmento, mensaje = MENSAJE_MATRICULA_INVALIDA) {
  if (typeof segmento !== 'string' || !MATRICULA_RE.test(segmento)) {
    throw new ErrorEntrada(mensaje);
  }

  if (BigInt(segmento) > MATRICULA_MAX) {
    throw new ErrorEntrada(mensaje);
  }

  return segmento;
}

function esBisiesto(anio) {
  return anio % 4 === 0 && (anio % 100 !== 0 || anio % 400 === 0);
}

function diasEnMes(anio, mes) {
  switch (mes) {
    case 2:
      return esBisiesto(anio) ? 29 : 28;
    case 4:
    case 6:
    case 9:
    case 11:
      return 30;
    default:
      return 31;
  }
}

function esFechaReal(anio, mes, dia) {
  if (anio < 1 || anio > 9999) return false;
  if (mes < 1 || mes > 12) return false;
  if (dia < 1) return false;
  return dia <= diasEnMes(anio, mes);
}

export function validarFecha(consulta) {
  if (!(consulta instanceof URLSearchParams)) {
    throw new ErrorEntrada(MENSAJE_FECHA_INVALIDA);
  }

  const valores = consulta.getAll('fecha');
  if (valores.length !== 1) {
    throw new ErrorEntrada(MENSAJE_FECHA_INVALIDA);
  }

  const valor = valores[0];
  const match = FECHA_RE.exec(valor);
  if (!match) {
    throw new ErrorEntrada(MENSAJE_FECHA_INVALIDA);
  }

  const anio = Number(match[1]);
  const mes = Number(match[2]);
  const dia = Number(match[3]);

  if (!esFechaReal(anio, mes, dia)) {
    throw new ErrorEntrada(MENSAJE_FECHA_INVALIDA);
  }

  return valor;
}

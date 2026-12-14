import assert from 'node:assert/strict';
import test from 'node:test';
import { presentarAsistencia } from '../../scripts/presentacion-asistencia.js';

const cabecera = [
  'type',
  'name',
  'label',
  'appearance',
  'required',
  'relevant',
  'choice_filter',
  'constraint',
  'constraint_message',
  'calculation',
];

test('aplica Likert por estudiante y conserva las demás celdas de survey', () => {
  const aviso = ['note', 'aviso', 'La procedencia ya figura en la ficha de cada estudiante.'];
  const aula = ['select_one aula', 'aula', 'Aula', 'minimal', 'yes', "${docente} != ''"];
  const otroEstado = ['select_one estado', 'estado', 'Estado del grupo', 'minimal'];
  const otraNota = ['note', 'asistencia_aviso', 'Seleccione el aula.'];
  const estudiante = [
    'select_one estado',
    'asistencia_z1_aula_6_1',
    'Estudiante de prueba Z1-01-1',
    'minimal',
    'yes',
    "${aula} = 'z1_aula_6' and ${hora_fin} != ''",
    null,
    null,
    null,
    null,
  ];
  const encuesta = Object.freeze(
    [cabecera, aviso, aula, otroEstado, otraNota, estudiante].map(Object.freeze),
  );
  const respuesta = [...estudiante];
  respuesta[3] = 'likert';

  assert.deepEqual(presentarAsistencia(encuesta), [
    cabecera,
    aviso,
    aula,
    otroEstado,
    otraNota,
    respuesta,
  ]);
});

test('conserva la presentación Likert al aplicar la transformación de nuevo', () => {
  const preguntas = [1, 2, 3, 4].map((zona) => [
    'select_one estado',
    `asistencia_z${zona}_aula_6_1`,
    `Estudiante de prueba Z${zona}-01-1`,
    'minimal',
    'yes',
  ]);
  const primerasFilas = presentarAsistencia([cabecera, ...preguntas]);

  assert.deepEqual(
    primerasFilas.slice(1).map((fila) => fila[3]),
    Array(4).fill('likert'),
  );
  assert.deepEqual(presentarAsistencia(primerasFilas), primerasFilas);
});

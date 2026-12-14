import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizarEnvio, ErrorAsistencia } from '../../src/modules/asistencia/formulario.js';
import catalogo from '../../src/modules/asistencia/catalogo-z1.json' with { type: 'json' };
import { recibirEnvio } from '../../src/modules/asistencia/recepcion.js';
import envioDemo from '../../datos/demo/envio.json' with { type: 'json' };

const FECHA_PASADA_FIJA = '2026-01-15';

function envioBase(sobrescribe = {}) {
  return {
    ...envioDemo,
    fecha: FECHA_PASADA_FIJA,
    ...sobrescribe,
  };
}

function envioParaAula({ campos, ...contexto }) {
  const { _id, _uuid, codigo_institucion_001_001, fecha, hora_inicio, hora_fin } = envioBase();
  const marcas = Object.fromEntries(campos.map((campo) => [campo, 'PRESENTE']));
  return {
    _id,
    _uuid,
    codigo_institucion_001_001,
    fecha,
    hora_inicio,
    hora_fin,
    ...contexto,
    ...marcas,
  };
}

test('normaliza un envío válido de Zona 1 con fecha fija pasada', () => {
  const resultado = normalizarEnvio(envioBase());

  assert.equal(resultado.id, '1001');
  assert.equal(resultado.uuid, '7a786c70-4489-4dc1-b58a-2d08121118ee');
  assert.equal(resultado.fecha, FECHA_PASADA_FIJA);

  assert.equal(resultado.inicio, '08:00:00');
  assert.equal(resultado.fin, '10:00:00');
  assert.equal(resultado.docente, 'z1_docente_5');
  assert.equal(resultado.institucion, 'z1_institucion_4');
  assert.equal(resultado.aula, 'z1_aula_6');

  assert.equal(Object.getPrototypeOf(resultado.marcas), null);
  assert.deepEqual(
    { ...resultado.marcas },
    {
      asistencia_z1_aula_6_1: 'PRESENTE',
      asistencia_z1_aula_6_2: 'AUSENTE',
    },
  );
});

test('interpreta los códigos de hora zonales como minutos desde la medianoche', () => {
  const manana = normalizarEnvio(envioBase({ hora_inicio: 'h0000', hora_fin: 'h0480' }));
  assert.equal(manana.inicio, '00:00:00');
  assert.equal(manana.fin, '08:00:00');

  const tarde = normalizarEnvio(envioBase({ hora_inicio: 'h0615', hora_fin: 'h1439' }));
  assert.equal(tarde.inicio, '10:15:00');
  assert.equal(tarde.fin, '23:59:00');

  const mixto = normalizarEnvio(envioBase({ hora_inicio: 'h0480' }));
  assert.equal(mixto.inicio, '08:00:00');
  assert.equal(mixto.fin, '10:00:00');
});

test('rechaza los códigos zonales inválidos y los intervalos invertidos', () => {
  for (const hora_inicio of ['h1440', 'h9999', 'h480', 'h04A0']) {
    assert.throws(() => normalizarEnvio(envioBase({ hora_inicio })), {
      constructor: ErrorAsistencia,
      message: 'Hora de sesión inválida.',
    });
  }
  assert.throws(
    () => normalizarEnvio(envioBase({ hora_inicio: 'h0481', hora_fin: 'h0480' })),
    /fin debe ser posterior/,
  );
});

test('cubre las 40 aulas y 80 preguntas del catálogo de Zona 1', () => {
  assert.equal(catalogo.length, 40, 'debe haber 40 aulas');

  const aulas = new Set();
  const campos = new Set();
  for (const grupo of catalogo) {
    assert.ok(grupo.aula, 'cada grupo debe tener aula');
    assert.equal(grupo.campos.length, 2, `el aula ${grupo.aula} debe tener 2 preguntas`);
    aulas.add(grupo.aula);
    assert.equal(new Set(Object.values(grupo.procedencias)).size, 2);
    assert.deepEqual(Object.keys(grupo.procedencias).sort(), [...grupo.campos].sort());
    for (const campo of grupo.campos) campos.add(campo);

    const normalizado = normalizarEnvio(envioParaAula(grupo));
    assert.equal(normalizado.aula, grupo.aula);
    assert.equal(Object.keys(normalizado.marcas).length, 2);
    for (const campo of grupo.campos) {
      assert.equal(normalizado.marcas[campo], 'PRESENTE');
    }
  }

  assert.equal(aulas.size, 40, 'las 40 aulas deben ser únicas');
  assert.equal(campos.size, 80, 'debe haber 80 preguntas (campos) únicas');
});

test('acepta envíos antiguos con punto focal sin asociarlo al aula', () => {
  const actual = normalizarEnvio(envioBase());
  const antiguo = normalizarEnvio(envioBase({ punto_focal: 'cualquier_procedencia' }));
  assert.deepEqual(antiguo, actual);
});

test('exige una respuesta afirmativa literal y propia en el campo de aceptación institucional', () => {
  const sinCampo = envioBase();
  delete sinCampo.codigo_institucion_001_001;
  const casos = [
    sinCampo,
    Object.assign(Object.create({ codigo_institucion_001_001: 'INST-PRUEBA-001' }), sinCampo),
    { ...sinCampo, codigo_institucion_001: 'INST-PRUEBA-001' },
    envioBase({ codigo_institucion_001_001: 'INST-PRUEBA-002' }),
    envioBase({ codigo_institucion_001_001: ' INST-PRUEBA-001 ' }),
    envioBase({ codigo_institucion_001_001: 'SÍ' }),
    envioBase({ codigo_institucion_001_001: null }),
    envioBase({
      codigo_institucion_001_001: 'INST-PRUEBA-002',
      codigo_institucion_001: 'INST-PRUEBA-001',
    }),
  ];

  for (const envio of casos) {
    assert.throws(() => normalizarEnvio(envio), {
      constructor: ErrorAsistencia,
      message: 'La aceptación institucional requiere responder «Sí» en codigo_institucion_001_001.',
    });
  }
});

test('acepta el campo institucional afirmativo aunque el campo obsoleto diga que no', () => {
  assert.deepEqual(
    normalizarEnvio(envioBase({ codigo_institucion_001: 'INST-PRUEBA-002' })),
    normalizarEnvio(envioBase()),
  );
});

test('rechaza el envío cuando el contexto no corresponde al aula (contexto cruzado)', () => {
  const envio = envioBase({ docente: 'z1_docente_8' }); // docente de otra aula

  assert.throws(() => normalizarEnvio(envio), {
    constructor: ErrorAsistencia,
    message: 'El campo docente no corresponde al aula.',
  });
});

test('rechaza el envío cuando falta una marca del aula', () => {
  const envio = envioBase();
  delete envio.asistencia_z1_aula_6_2;

  assert.throws(() => normalizarEnvio(envio), {
    constructor: ErrorAsistencia,
    message: 'Faltan marcas del aula.',
  });
});

test('rechaza el envío cuando trae una marca adicional ajena al aula', () => {
  const envio = envioBase({ asistencia_z1_aula_7_1: 'PRESENTE' }); // marca de otra aula

  assert.throws(() => normalizarEnvio(envio), {
    constructor: ErrorAsistencia,
    message: 'El envío contiene una marca ajena al aula.',
  });
});

test('rechaza el envío cuando el estado de asistencia es inválido', () => {
  const envio = envioBase({ asistencia_z1_aula_6_1: 'TARDE' });

  assert.throws(() => normalizarEnvio(envio), {
    constructor: ErrorAsistencia,
    message: 'Estado de asistencia inválido.',
  });
});

test('rechaza el envío cuando la fecha de la sesión es futura', () => {
  const envio = envioBase({
    fecha: new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10),
  });

  assert.throws(() => normalizarEnvio(envio), {
    constructor: ErrorAsistencia,
    message: 'La sesión tiene una fecha futura.',
  });
});

test('rechaza el envío cuando la hora de sesión es inválida', () => {
  const envio = envioBase({ hora_inicio: '25:99' });

  assert.throws(() => normalizarEnvio(envio), {
    constructor: ErrorAsistencia,
    message: 'Hora de sesión inválida.',
  });
});

test('rechaza el envío cuando la hora de fin no es posterior al inicio', () => {
  const envio = envioBase({ hora_inicio: '10:00:00.000-05:00', hora_fin: '09:00:00.000-05:00' });

  assert.throws(() => normalizarEnvio(envio), {
    constructor: ErrorAsistencia,
    message: 'El fin debe ser posterior al inicio.',
  });
});

test('la recepción comunica el rechazo de límites y conserva errores no relacionados', async () => {
  for (const [constraint, mensaje] of [
    ['sesion_tope_semanal', /límite semanal/],
    ['sesion_solapada', /solapa/],
  ]) {
    const db = {
      transaction: async () => {
        throw { original: { code: '23514', constraint } };
      },
    };
    await assert.rejects(recibirEnvio(db, 'QA', envioBase()), {
      constructor: ErrorAsistencia,
      message: mensaje,
    });
  }
  const original = new Error('otro fallo');
  await assert.rejects(
    recibirEnvio(
      {
        transaction: async () => {
          throw original;
        },
      },
      'QA',
      envioBase(),
    ),
    (error) => error === original,
  );
});

test('rechaza sesiones de más de 17 horas y admite exactamente 17', () => {
  assert.throws(
    () => normalizarEnvio(envioBase({ hora_inicio: '06:00', hora_fin: '23:00:00.001' })),
    /más de 17 horas/,
  );
  assert.equal(
    normalizarEnvio(envioBase({ hora_inicio: '06:00', hora_fin: '23:00' })).fin,
    '23:00:00',
  );
});

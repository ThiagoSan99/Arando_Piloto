import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ErrorEntrada,
  validarClave,
  validarFecha,
  validarMatricula,
} from '../../src/middlewares/validacion.js';

const MSG_CLAVE = 'Clave inválida.';

test('ErrorEntrada es una instancia de Error con nombre y mensaje', () => {
  const err = new ErrorEntrada('Mensaje.');
  assert.ok(err instanceof Error);
  assert.equal(err.name, 'ErrorEntrada');
  assert.equal(err.message, 'Mensaje.');
  assert.equal('status' in err, false);
  assert.equal('codigo' in err, false);
});

test('validarClave decodifica, admite códigos históricos y conserva espacios internos', () => {
  assert.equal(validarClave('ABC-123', MSG_CLAVE), 'ABC-123');
  assert.equal(validarClave('A%20B%2FC', MSG_CLAVE), 'A B/C');
  assert.equal(validarClave('foo%2Bbar%40baz', MSG_CLAVE), 'foo+bar@baz');
  assert.equal(validarClave('  clave con espacios  ', MSG_CLAVE), '  clave con espacios  ');
});

test('validarClave rechaza vacío, solo espacios o NUL con el mensaje recibido', () => {
  assert.throws(
    () => validarClave('', MSG_CLAVE),
    (err) => {
      assert.ok(err instanceof ErrorEntrada);
      assert.equal(err.message, MSG_CLAVE);
      return true;
    },
  );
  assert.throws(
    () => validarClave('%20%20%09', MSG_CLAVE),
    (err) => {
      assert.ok(err instanceof ErrorEntrada);
      assert.equal(err.message, MSG_CLAVE);
      return true;
    },
  );
  assert.throws(
    () => validarClave('abc%00def', MSG_CLAVE),
    (err) => {
      assert.ok(err instanceof ErrorEntrada);
      assert.equal(err.message, MSG_CLAVE);
      return true;
    },
  );
});

test('validarClave rechaza escape URI inválido con mensaje de ruta mal codificada', () => {
  assert.throws(
    () => validarClave('%E0%A4%A', MSG_CLAVE),
    (err) => {
      assert.ok(err instanceof ErrorEntrada);
      assert.equal(err.message, 'Ruta mal codificada.');
      return true;
    },
  );
  assert.throws(
    () => validarClave('%', MSG_CLAVE),
    (err) => {
      assert.ok(err instanceof ErrorEntrada);
      assert.equal(err.message, 'Ruta mal codificada.');
      return true;
    },
  );
});

test('validarMatricula acepta enteros positivos sin ceros iniciales y devuelve el string original', () => {
  assert.equal(validarMatricula('1'), '1');
  assert.equal(validarMatricula('123456789'), '123456789');
  assert.equal(validarMatricula('9223372036854775807'), '9223372036854775807');
});

test('validarMatricula rechaza formatos inválidos, ceros iniciales, negativos y no numéricos', () => {
  const invalidos = ['', '0', '00', '01', '-1', '+1', '1.0', '1e2', 'abc', '12a', ' 1', '1 '];
  for (const valor of invalidos) {
    assert.throws(
      () => validarMatricula(valor),
      (err) => {
        assert.ok(err instanceof ErrorEntrada);
        assert.equal(err.message, 'Identificador de matrícula inválido.');
        return true;
      },
      `debería rechazar: ${JSON.stringify(valor)}`,
    );
  }
});

test('validarMatricula rechaza bigint fuera de rango (mayor al máximo int64 firmado)', () => {
  assert.throws(
    () => validarMatricula('9223372036854775808'),
    (err) => {
      assert.ok(err instanceof ErrorEntrada);
      assert.equal(err.message, 'Identificador de matrícula inválido.');
      return true;
    },
  );
  assert.throws(
    () => validarMatricula('99999999999999999999'),
    (err) => {
      assert.ok(err instanceof ErrorEntrada);
      assert.equal(err.message, 'Identificador de matrícula inválido.');
      return true;
    },
  );
});

test('validarFecha acepta fechas reales AAAA-MM-DD y respeta rango de año 0001-9999', () => {
  const consulta = new URLSearchParams('fecha=2026-12-06');
  assert.equal(validarFecha(consulta), '2026-12-06');
  assert.equal(validarFecha(new URLSearchParams('fecha=0001-01-01')), '0001-01-01');
  assert.equal(validarFecha(new URLSearchParams('fecha=9999-12-31')), '9999-12-31');
  assert.equal(validarFecha(new URLSearchParams('fecha=2024-02-29')), '2024-02-29'); // bisiesto
});

test('validarFecha ignora otras claves por compatibilidad cuando fecha es única y válida', () => {
  const consulta = new URLSearchParams('foo=bar&fecha=2026-05-10&baz=1');
  assert.equal(validarFecha(consulta), '2026-05-10');
});

test('validarFecha rechaza parámetro fecha ausente, duplicado o formato inválido', () => {
  const invalidos = [
    new URLSearchParams(''),
    new URLSearchParams('foo=2026-01-01'),
    new URLSearchParams('fecha=2026-01-01&fecha=2026-01-02'),
    new URLSearchParams('fecha=2026-1-1'),
    new URLSearchParams('fecha=26-01-01'),
    new URLSearchParams('fecha=20260101'),
    new URLSearchParams('fecha=2026/01/01'),
    new URLSearchParams('fecha=2026-01-01T00:00:00'),
    new URLSearchParams('fecha='),
  ];
  for (const consulta of invalidos) {
    assert.throws(
      () => validarFecha(consulta),
      (err) => {
        assert.ok(err instanceof ErrorEntrada);
        assert.equal(err.message, 'Indica una fecha válida en formato AAAA-MM-DD.');
        return true;
      },
      `debería rechazar: ${consulta.toString()}`,
    );
  }
});

test('validarFecha rechaza fechas imposibles y fuera de rango de año', () => {
  const imposibles = [
    '2026-02-30',
    '2025-02-29', // no bisiesto
    '2026-04-31',
    '2026-13-01',
    '2026-00-10',
    '2026-01-00',
    '0000-01-01',
  ];
  for (const valor of imposibles) {
    assert.throws(
      () => validarFecha(new URLSearchParams(`fecha=${valor}`)),
      (err) => {
        assert.ok(err instanceof ErrorEntrada);
        assert.equal(err.message, 'Indica una fecha válida en formato AAAA-MM-DD.');
        return true;
      },
      `debería rechazar fecha imposible/fuera de rango: ${valor}`,
    );
  }
});

test('validarFecha rechaza cuando la consulta no es URLSearchParams', () => {
  assert.throws(
    () => validarFecha({ fecha: '2026-01-01' }),
    (err) => {
      assert.ok(err instanceof ErrorEntrada);
      assert.equal(err.message, 'Indica una fecha válida en formato AAAA-MM-DD.');
      return true;
    },
  );
});

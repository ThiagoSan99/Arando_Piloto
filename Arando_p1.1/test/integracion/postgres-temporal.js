import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';

const ejecutar = promisify(execFile);
async function puertoLibre() {
  const socket = createServer();
  socket.listen(0, '127.0.0.1');
  await once(socket, 'listening');
  const puerto = socket.address().port;
  await new Promise((r) => socket.close(r));
  return puerto;
}
export async function crearPostgresTemporal(t, { antesDeHoras } = {}) {
  const bin =
    process.env.PGBIN ||
    (process.platform === 'win32' ? 'C:/Program Files/PostgreSQL/9.5/bin' : '');
  const exe = (nombre) => join(bin, nombre + (process.platform === 'win32' ? '.exe' : ''));
  const { stdout: version } = await ejecutar(exe('postgres'), ['--version']);
  assert.match(version, /\b9\.5\.\d+/);
  const puerto = await puertoLibre();
  const dir = await mkdtemp(join(tmpdir(), 'arando-pg-integ-'));
  const datos = join(dir, 'datos');
  const password = randomUUID();
  const clave = join(dir, 'pw');
  let activo = false;
  t.after(async () => {
    if (activo) await ejecutar(exe('pg_ctl'), ['-D', datos, '-m', 'fast', '-w', 'stop']);
    await rm(dir, { recursive: true, force: true });
  });
  await writeFile(clave, password, { mode: 0o600 });
  await ejecutar(exe('initdb'), [
    '-D',
    datos,
    '-U',
    'prueba',
    '-A',
    'md5',
    '--pwfile=' + clave,
    '--encoding=UTF8',
    '--no-locale',
  ]);
  // En Windows el servidor puede heredar los pipes de pg_ctl y mantenerlos abiertos.
  const arranque = spawn(
    exe('pg_ctl'),
    [
      '-D',
      datos,
      '-l',
      join(dir, 'postgres.log'),
      '-o',
      '-h 127.0.0.1 -p ' + puerto,
      '-w',
      'start',
    ],
    { stdio: 'ignore', windowsHide: true },
  );
  const [estado] = await once(arranque, 'close');
  assert.equal(estado, 0, 'PostgreSQL no pudo iniciar');
  activo = true;
  const pgEnv = { ...process.env, PGPASSWORD: password, PGCLIENTENCODING: 'UTF8' };
  const archivoSQL = (archivo) =>
    ejecutar(
      exe('psql'),
      [
        '-X',
        '-q',
        '-v',
        'ON_ERROR_STOP=1',
        '-h',
        '127.0.0.1',
        '-p',
        String(puerto),
        '-U',
        'prueba',
        '-d',
        'postgres',
        '-f',
        archivo,
      ],
      { env: pgEnv },
    );
  const postgres = {
    host: '127.0.0.1',
    port: puerto,
    username: 'prueba',
    database: 'postgres',
    password,
  };
  const ejecutarEnDb = (archivo) =>
    archivoSQL(fileURLToPath(new URL('../../db/' + archivo, import.meta.url)));
  for (const migracion of ['001_base.sql', '003_actuaciones_caso.sql', '004_procedencia.sql']) {
    await ejecutarEnDb(migracion);
  }
  await antesDeHoras?.({ postgres, archivoSQL });
  await ejecutarEnDb('005_horas.sql');
  await ejecutarEnDb('006_sesiones.sql');
  await ejecutarEnDb('verificar.sql');
  return { postgres, archivoSQL };
}

export function registrar(nivel, evento, campos = {}) {
  const salida = nivel === 'error' ? process.stderr : process.stdout;
  salida.write(JSON.stringify({ nivel, evento, ...campos }) + '\n');
}

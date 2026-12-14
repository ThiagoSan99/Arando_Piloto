export function seleccionar(fila, campos) {
  return Object.fromEntries(campos.map((campo) => [campo, fila[campo]]));
}

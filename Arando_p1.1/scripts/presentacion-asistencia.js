export function presentarAsistencia(survey) {
  const [cabecera, ...preguntas] = survey;
  const tipo = cabecera.indexOf('type');
  const nombre = cabecera.indexOf('name');
  const apariencia = cabecera.indexOf('appearance');

  return [
    [...cabecera],
    ...preguntas.map((pregunta) => {
      const fila = [...pregunta];
      if (fila[tipo] === 'select_one estado' && fila[nombre]?.startsWith('asistencia_')) {
        fila[apariencia] = 'likert';
      }

      return fila;
    }),
  ];
}

# Diagnóstico del nuevo cruce de estudiantes

Fuente recibida: Arando Cruse_2.xlsx, hoja ARANDO_261130_MAT_202610_RESULT. La primera fila contiene nombres genéricos de columnas y la segunda los encabezados de datos.

El archivo contiene 164 filas de datos. Las zonas registradas son 1: 5, 2: 14, 3: 115, 4: 22 y por confirmar: 8. La columna DETALLE_CRITERIO contiene 160 «No encontrado», 3 coincidencias descriptivas y una vacía. Esta clasificación proviene del archivo y requiere interpretación antes de decidir su elegibilidad.

Una comparación inicial de números de documento con la hoja Base de datos del corte de 23 de noviembre encontró 155 números distintos no vacíos en el archivo nuevo y 997 en el anterior, sin coincidencias exactas. Este resultado es preliminar: no establece por sí solo la identidad ni la habilitación de las personas, y no incorpora variantes de documento o coincidencias por nombre.

El archivo contiene 38 filas sin CLEI definido. No contiene un campo de docente o facilitador ni una asignación de aula con datos. Para generar listas de asistencia por docente y aula se necesita una fuente que vincule cada estudiante con docente, institución, aula y CLEI. La ausencia de coincidencia de documentos también impide inferir esos vínculos de forma confiable a partir del corte anterior.

## Revisión preliminar de código

- La sincronización anterior sigue accesible mediante el comando sincronizar_kobo y sus pruebas cubren contratos individual y grupal. Suprimirla afecta la recepción de formularios configurados.
- El receptor zonal usa guardar_asistencia del importador anterior. Ese módulo no es independiente ni se puede retirar completo sin adaptar el receptor.
- El receptor de Zona 1 actual usa un catálogo de grupos ficticios y crea un ciclo y estudiantes de prueba. Necesita un diseño basado en asignaciones verificadas para recibir estudiantes reales.
- Las migraciones 0034 y 0035 y la tabla de recepción contienen trazabilidad del piloto ya ejecutado. Deben conservarse mientras existan esos registros.

La revisión de obsolescencia requiere contrastar qué formularios están activos y acordar la fecha de retirada. No se han eliminado módulos, migraciones, pruebas ni datos.

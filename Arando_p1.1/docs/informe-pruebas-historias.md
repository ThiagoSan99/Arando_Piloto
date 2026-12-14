# Arando 1.1 · Historias de usuario y casos de prueba

## Fase 4.2 · Gestión del expediente

| Historia | Criterio de aceptación |
|---|---|
| Como persona operadora, quiero localizar un expediente y registrar las gestiones realizadas. | Puedo filtrar los expedientes por estado, abrir un caso concreto y consultar cada actuación con su responsable, fecha y observaciones. |
| Como persona operadora, quiero documentar el motivo de cierre. | Puedo cerrar un caso abierto o en seguimiento. El expediente conserva el acumulado y su historia. Una falta nueva puede abrir otro caso. |

La comprobación independiente en PostgreSQL 9.5 temporal cargó 51 casos antes de aplicar la 003. Las páginas devolvieron 50 y 1 expedientes distintos. Se probaron filtro repetido, parámetro desconocido, ID fuera del rango bigint, JSON incompleto, campo de autor enviado por el cliente, contenido distinto de JSON y cuerpo mayor de 16 KiB. Tras los rechazos el historial seguía vacío. El cierre directo con cero faltas y riesgo nulo registró el mismo instante en el expediente y en la actuación. [Punto de retoma](avance-fase-4-2.md)

La integración end-to-end de 4.2 pasó por HTTP y PostgreSQL 9.5 temporal. Comprobó estas condiciones con datos ficticios. [Prueba reproducible](../test/integracion/casos.test.js)

| Condición | Resultado observado |
|---|---|
| Credencial ausente o desconocida, y credenciales válidas de lectura o reportes | La API respondió 401 y 403, respectivamente. El operador válido pudo registrar su actuación. |
| Seguimiento simultáneo con cierre | El seguimiento quedó antes del cierre o recibió 409, según el orden de adquisición del bloqueo. El último asiento fue el cierre. |
| Cuatro seguimientos concurrentes y después dos cierres simultáneos | Persistieron cuatro seguimientos distintos y un cierre. Las dos peticiones de cierre recibieron 201 y 409. |
| Fallo forzado al insertar la actuación | La API respondió 503, el caso siguió abierto y el historial quedó vacío. |
| Nueva ausencia del mismo estudiante después de un cierre | Se abrió otro expediente. Al consultar el anterior, el estado, las dos faltas acumuladas, el nivel amarillo, las fechas y el historial coincidieron con la lectura realizada justo después del cierre. |

## Verificaciones de fases anteriores

**Revisión del incremento 4.1.** La integración A05 se ejecutó con datos ficticios y PostgreSQL 9.5 temporal. Se verificó la respuesta de la API ante credenciales de lectura o gestión, una marca presente, una ausencia sin matrícula, una sesión cancelada, un identificador inexistente, campos adicionales y cuerpos de más de 16 KiB. Dos solicitudes simultáneas sobre la misma ausencia obtuvieron 201 y 409. Se comprobó además que un fallo al actualizar el caso revierte la decisión y que un caso ya cerrado conserva su historial. [Prueba ejecutable](../test/integracion/revalidaciones.test.js)

**Cierre de etapa 3 para el formulario zonal.** El alcance aceptado comprende dos marcas por aula y el catálogo publicado de 40 aulas. El formulario individual histórico y el grupal configurable quedan pendientes. Para reproducir la validación, ejecutar `npm test`, `npm run test:integration` y `npm run lint`. La integración levanta PostgreSQL 9.5 temporal, usa páginas Kobo simuladas y comprueba la recepción mediante Sequelize, las tablas y la API local. [Pruebas del formulario](../test/unit/formulario.test.js) · [Pruebas de recepción](../test/integracion/recepcion-zonal.test.js)

**Verificación del 8 de diciembre de 2026.** El envío 930239902 del proyecto Kobo zonal creó una sesión con dos presencias. Una segunda lectura lo reconoció como existente. La lista HTTP autenticada y la consulta en pgAdmin devolvieron los mismos totales. La suite local pasó 29 pruebas, incluida la recuperación del receptor tras un fallo temporal. [Consulta para reproducir la verificación](../db/consultar_envios_kobo.sql)

**7 de diciembre de 2026.** Se verificaron las cinco consultas de la API modular y las reglas académicas en PostgreSQL 9.5. Los escenarios completos de recepción, alertas y reportes requieren los servicios de escritura e integración descritos más abajo.

## Historias y criterios de aceptación

| ID | Historia | Resultado que permite aceptarla | Casos |
|---|---|---|---|
| HU01 | Como responsable de población, quiero conciliar los habilitados y sus códigos para conservar la trayectoria entre cortes. | El traslado respeta códigos ya emitidos, incluso con huecos, y conserva los números de origen y corte. Repetir el mismo archivo conserva los vínculos. Las coincidencias ambiguas quedan para revisión. | P01, P02 |
| HU02 | Como responsable de gestión, quiero identificar estudiantes y docentes durante la gestión interna. | La herramienta preserva nombres compuestos y documentos con ceros iniciales. La identidad del estudiante es visible solo en las consultas internas autorizadas. Una corrección conserva los vínculos académicos. Coordinación debe confirmar la fuente y las reglas de conciliación. | P03–P05 |
| HU03 | Como coordinador, quiero consultar población, matrículas, asignaciones y mapeos para saber quién pertenece a un grupo en la fecha de clase. | La consulta distingue código inexistente, habilitación pendiente de matrícula y matrícula vigente. Se incluyen los días inicial y final. El estado y los campos del formulario corresponden a la configuración consultada. | V01, V03 |
| HU04 | Como docente, quiero registrar la asistencia en Kobo para que Arando represente la clase y únicamente las marcas explícitas. | Un formulario individual crea una marca y un grupal crea las marcas mapeadas en una sesión. Un contrato incompleto o incompatible produce un error y revierte el envío. | A01–A03, P06 |
| HU05 | Como coordinador, quiero consultar riesgo y horas y atender cada nueva ausencia. | La API distingue riesgo por estudiante y horas por matrícula. Un estudiante mantiene a lo sumo un caso activo. Se prepara un aviso por falta y destinatario, incluida la cuarta falta. | V01–V03, A04 |
| HU06 | Como operador autorizado, quiero registrar una decisión de revalidación y su autor para que el expediente y el reporte reflejen el resultado. | La marca original y su trazabilidad se conservan. Una aprobación puede bajar el riesgo y reconocer una sesión de cinco horas. Una segunda decisión por la API se rechaza. | V02, V03, A05 |
| HU07 | Como responsable del correo, quiero distinguir rechazo confirmado de entrega incierta para decidir si procede reintentar. | La asistencia confirmada persiste. Cada intento tiene número, fase y estado. Una aceptación o una incertidumbre impiden un reenvío automático del aviso. | A06, P07 |
| HU08 | Como persona gestora de la herramienta, quiero generar el reporte y conciliarlo con las vistas de la API. | El servidor verifica mi permiso antes de generar el reporte y deniega la operación a cualquier otra cuenta. Los totales conservan su unidad por estudiante, matrícula o sesión. | A02, A05, P08 |
| HU09 | Como operador del servicio, quiero saber si la base responde y localizar una petición fallida sin revelar información personal. | Salud funciona con una base vacía y comunica indisponibilidad. Los consumidores conservan el contrato acordado. Los futuros logs se correlacionan por requestId sin nombre, cédula, token ni cuerpo de Kobo. | V01, P04, P09 |

## Resultados ejecutados por la revisión local

| ID | Medio y procedimiento | Resultado observado | Alcance |
|---|---|---|---|
| V01 | `npm test`, con el runner de Node. | **14 pruebas aprobadas.** Doce validan entradas, una verifica el contrato HTTP mediante múltiples peticiones y una comprueba la exclusión de campos personales en las respuestas de estudiantes. | Datos simulados. Incluye credenciales, fechas inválidas, límites bigint, métodos HTTP y una excepción controlada. |
| V02 | Se aplicó `db/001_base.sql` en una instancia temporal PostgreSQL 9.5 y se ejecutó `db/verificar.sql` con detención al primer error. | **Pasó** el script. Probó unicidad de matrícula, recibo, caso activo y aviso por destinatario, conflicto de marca, sesión realizada, niveles, redondeo, revalidación e histórico sin matrícula. | Usa inserciones directas y termina con rollback. La restricción única por sí sola no ejecuta la lógica de reintentos del futuro sincronizador. |
| V03 | `npm run test:integration` inicia PostgreSQL 9.5 temporal, aplica la migración 001, ejecuta V02, carga datos ficticios y llama las cinco rutas por HTTP. | **1 prueba integrada aprobada.** Comprueba salud, una falta efectiva, cinco horas, vigencia de matrícula en su último día y al día siguiente, asignación, mapeo y campos devueltos del docente. | La revalidación se ejercita en el script SQL de V02. La escritura por API, SMTP y reportes siguen pendientes. |

**Reproducción.** Desde `Arando_p1.1`, ejecutar `npm test`, `npm run test:integration` y `npm run lint`. La integración requiere los binarios de PostgreSQL 9.5. En Windows busca la instalación estándar o la carpeta indicada en `PGBIN`. Usa puerto, base y credenciales temporales independientes de `.env`. Para ejecutar solo V02 en una base vacía de prueba, usar los comandos siguientes. [Contrato HTTP](../test/contrato/api.test.js) · [Prueba integrada](../test/integracion/consultas.test.js) · [Comprobaciones SQL](../db/verificar.sql)

```powershell
psql -X -v ON_ERROR_STOP=1 -d arando_11_prueba -f db/001_base.sql
psql -X -v ON_ERROR_STOP=1 -d arando_11_prueba -f db/verificar.sql
```

## Seis escenarios obligatorios para el demo

Para las pruebas de correo se propone un destinatario ficticio y un transporte simulado. Cada prueba parte de una base de prueba aislada o de un grupo propio, de modo que pueda comprobar el estado antes y después. Las cantidades siguientes suponen una clase nueva salvo que el escenario indique una repetición.

| ID | Preparación y acción | Resultado esperado | Evidencia disponible y trabajo pendiente |
|---|---|---|---|
| A01 · Grupo completo | Configurar tres preguntas para cuatro matriculados. Importar dos presentes y un ausente. | Una sesión realizada, un recibo, tres detalles, tres marcas y un aviso para la falta. El cuarto estudiante queda sin marca. | Variante zonal aprobada en PostgreSQL 9.5: el aula tiene dos preguntas. Se registraron una presencia y una ausencia, y el tercer matriculado quedó con cero marcas. El caso general de tres preguntas se conserva para el contrato configurable. |
| A02 · Simultaneidad y conflicto | Desde dos conexiones independientes, sincronizar a la vez el mismo UID/ID y esperar ambas confirmaciones. Después enviar otro ID con las mismas marcas y un tercero contradictorio. | Las dos primeras ejecuciones comparten un recibo y sus tres detalles, una sesión, tres marcas y un aviso. El segundo ID añade procedencia. El tercero registra el conflicto en el resultado de procesamiento y revierte sus escrituras académicas. | Aprobado para Zona 1. Dos conexiones compitieron por el bloqueo del mismo recibo. El segundo ID añadió detalles para las mismas marcas, y los dos tipos de contradicción conservaron el estado anterior. |
| A03 · Matrícula vencida | Enviar un grupo en que el último estudiante tiene matrícula vencida. Repetir con asignación vencida, campo de asistencia ausente y campo adicional. | Rechazar la transacción. Comparar antes/después sesiones, marcas, recibos exitosos, detalles, casos y avisos. Cero llamadas al transporte SMTP. | Cobertura zonal de matrícula y asignación vencidas, formulario inactivo, campo faltante y ajeno. Una restricción exclusiva del clúster de prueba provocó un fallo después de guardar las marcas y permitió comprobar la reversión de todos los efectos. |
| A04 · Cuarta falta | Importar cuatro clases diferentes del mismo estudiante manteniendo abierto el expediente. | Secuencia temprana, amarilla, roja, roja. Un caso activo, cuatro ausencias efectivas y cuatro avisos distintos por destinatario. | Aprobado para Zona 1. Se consultó el riesgo por HTTP después de cada recepción y se verificaron un caso abierto y cuatro avisos pendientes por destinatario en PostgreSQL. |
| A05 · Revalidación y reporte | Registrar una presencia y una ausencia en días distintos para la misma matrícula. Aprobar la ausencia por HTTP y consultar horas, riesgo, pendientes, caso y reporte. | Las horas pasan de 5 a 10, el porcentaje de asistencia original permanece en 50 %, las ausencias efectivas pasan a cero y el caso pierde su nivel de riesgo. El reporte conserva la marca `AUSENTE` y muestra `revalidada: true`. | Aprobado contra PostgreSQL 9.5 temporal. También se verificaron rechazo con riesgo temprano, decisiones simultáneas con una sola escritura, conservación del caso cerrado y reversión al fallar la actualización del caso. [Prueba HTTP y PostgreSQL](../test/integracion/revalidaciones.test.js) |
| A06 · Fallo SMTP | Después del commit, simular rechazo explícito. En otro aviso, simular pérdida de conexión después de transmitir y antes de conocer el resultado. Reprocesar el envío Kobo. | En ambos casos queda la asistencia. El rechazo queda `FALLIDA` y admite reintento controlado. La pérdida de confirmación queda `INCIERTA` y requiere revisión. Los intentos quedan numerados; repetir Kobo conserva el aviso original. | Pendiente implementar y probar con transporte inyectado. Un cliente SMTP jamás puede probar la entrega al buzón a partir de una desconexión ambigua. |

## Casos adicionales y decisiones de aceptación

| ID | Acción con datos ficticios | Criterio observable | Estado |
|---|---|---|---|
| P01 | Trasladar dos códigos ya emitidos con hueco en su serie y agregar un habilitado nuevo. | Permanecen los códigos y los números de fila históricos. El nuevo código sigue al máximo emitido. La persona puede quedar sin aula. | Diseñado para la carga en Node. |
| P02 | Repetir el comparativo, cambiar la huella del mismo año e intentar conciliar una fila ambigua. | Repetición idéntica conserva las filas. Archivo cambiado o coincidencia ambigua se informa y deja el estado previo. | Diseñado para la carga en Node. |
| P03 | Cargar dos estudiantes homónimos y un docente con nombre compuesto. Usar números documentales de prueba con ceros iniciales. Corregir un nombre. | Se conserva el texto en el alcance aprobado. Los códigos, matrículas y marcas apuntan a las mismas personas. | Diseñado para la 002, pendiente confirmar tipos oficiales y fuente autorizada. |
| P04 | Introducir campos nominativos ficticios en los datos devueltos por el repositorio. Consultar riesgo y contexto. | Las respuestas académicas omiten los campos personales. La futura consulta interna exige identidad y permiso. | La proyección de estudiantes pasó en V01 y la del docente en V03. Pendientes perfiles individuales y pruebas de la consulta interna. |
| P05 | Aplicar la futura migración a un histórico con documento faltante, un número repetido y una persona que figure en ambos roles. | Se puede rastrear cada conflicto, conservar los vínculos y recuperar el estado previo ante un fallo. Coordinación define qué coincidencias se aceptan. | Diseño condicionado a la política de identidad. |
| P06 | Procesar un envío individual autorizado, otro sin registro de formulario bajo la excepción histórica y un envío con fecha posterior al día de Bogotá. | El primero crea o reutiliza una clase compatible. La excepción histórica solo reutiliza una sesión realizada existente. La fecha futura se rechaza. Probar además fin distinto y clase cancelada o reprogramada. | Diseñado para el importador. |
| P07 | Tras confirmar un aviso, detener el proceso antes de llamar a SMTP. Reanudar el trabajador y probar dos trabajadores sobre el mismo aviso pendiente. | La marca se conserva; un solo trabajador reclama el intento. Aceptación SMTP queda auditada con UUID y fecha. Estados inciertos se revisan antes de decidir reenvío. | Diseñado para el trabajador de avisos. |
| P08 | Intentar generar el reporte como persona gestora y como usuario de consulta. Incluir dos recibos de una marca y varios intentos de un aviso. | Solo la persona gestora obtiene el reporte. La marca cuenta una vez y sus detalles siguen siendo trazables. | Pendiente implementar y probar la generación, la autorización y los totales. |
| P09 | Arrancar con configuración incompleta, interrumpir PostgreSQL, simular indisponibilidad de Kobo, probar límites de petición y cerrar el servidor con operaciones en curso. | Errores y disponibilidad siguen el contrato aprobado, las conexiones se cierran y cada fallo queda correlacionado sin datos personales. El reinicio retoma el trabajo persistido. | 503 simulado cubierto en V01. Pendientes caída real, Kobo, límites, requestId y cierre bajo carga. |

## Qué se delegó y qué se verificó

OpenCode CLI implementó la validación de parámetros y ejecutó doce casos. Tras revisar el código e integrarlo, se ejecutaron independientemente la suite de 14 pruebas, la integración con PostgreSQL 9.5 y el análisis de estilo. [Implementación delegada](../src/middlewares/validacion.js) · [Pruebas delegadas](../test/unit/validacion.test.js) · [Flujo del backend](informe-flujo-backend.md)

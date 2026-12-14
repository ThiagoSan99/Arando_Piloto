# Arando 1.1 · Informe funcional y técnico por fase

**Corte documental del 10 de diciembre de 2026.** El demo recibe asistencia desde KoboToolbox, guarda las marcas en PostgreSQL, calcula el riesgo académico y permite que una persona operadora revalide una ausencia o gestione su expediente. El backend usa Node.js, `node:http`, Sequelize 6.37.8 y PostgreSQL 9.5.25. La evidencia de cierre registra 39 pruebas unitarias y de contrato y 9 pruebas de integración aprobadas. Los resultados que siguen corresponden a esas ejecuciones y a las verificaciones de campo identificadas expresamente. [Dependencias y comandos](../package.json) · [Acta de verificación de 4.2](avance-fase-4-2.md)

## Qué puede demostrarse hoy

| Entrega | Funcionalidad demostrable | Alcance |
|---|---|---|
| Base de datos | Conservar sesiones, marcas, decisiones, casos, actuaciones y procedencia | Migraciones 001 y 003 instaladas en `Arando_db`. Se verificaron 29 tablas y 3 vistas en el puerto 5433. |
| Fase 1 | Consultar disponibilidad, riesgo por estudiante y horas por matrícula | Tres consultas de lectura. |
| Fase 2 | Consultar el contexto de una persona o formulario para una fecha | Usa población y asignaciones existentes. La carga y conciliación de archivos oficiales sigue pendiente. |
| Fase 3 | Enviar el formulario zonal desde Kobo y consultar su recibo en Arando | Zona 1, 40 aulas y dos preguntas por aula. Los formatos históricos individual y grupal configurable quedaron pendientes por acuerdo. |
| Fase 4.1 | Aprobar o rechazar una ausencia y ver el efecto en indicadores y reporte | La API identifica a la cuenta que registra la decisión. |
| Fase 4.2 | Registrar seguimientos y cerrar el expediente con motivo | Historial por caso, incluso cuando una ausencia posterior abre otro expediente. |
| Reportes | Consultar por sesión las marcas originales, la revalidación y su procedencia | Entrega parcial en JSON para la persona gestora. Continúan pendientes el informe institucional y la integración con el motor de reportes. |

## Flujo completo de una asistencia

1. **Preparar el contexto.** Deben existir el aula, el grupo, la asignación docente, las matrículas y la correspondencia entre cada pregunta y el estudiante. La fase 2 permite consultar esos datos. El script del demo prepara un catálogo ficticio para ejercitar el flujo. [Preparación de datos ficticios](../scripts/preparar-demo.js)
2. **Recibir la clase.** El docente envía el formulario en Kobo. Con la integración configurada, el backend consulta las respuestas y valida cada envío. Al confirmar la transacción, quedan relacionados el recibo de Kobo, la sesión, las dos marcas y los detalles de procedencia. [Sincronizador](../src/integrations/sincronizacion.js) · [Recepción](../src/modules/asistencia/recepcion.js)
3. **Calcular y abrir el caso.** PostgreSQL calcula los indicadores a partir de las marcas de sesiones realizadas. Una ausencia nueva abre o actualiza el expediente activo del estudiante y deja un aviso pendiente por destinatario configurado. La fase 4.3 se ocupará de entregar esos avisos. [Reglas en PostgreSQL](../db/001_base.sql)
4. **Tomar decisiones.** Sobre el ID de la **marca de asistencia**, la persona operadora puede registrar una revalidación. Sobre el ID del **caso**, puede registrar varios seguimientos y un cierre. Son operaciones independientes. Un caso puede seguir abierto después de una aprobación que reduzca a cero el riesgo. [Revalidaciones](../src/modules/asistencia/revalidaciones.repository.js) · [Gestión de casos](../src/modules/casos/casos.service.js)
5. **Consultar el resultado.** La cuenta de lectura consulta recibos e indicadores. La persona gestora consulta el reporte por ID de **sesión** para ver qué se marcó en clase y qué se revalidó después. [Contrato HTTP y permisos](openapi.yaml)

## Base de datos y organización del backend

La migración 001 creó 28 tablas y tres vistas en el esquema `arando`. La 003 añadió `actuacion_caso` para relacionar cada actuación con el expediente correcto. La tabla anterior `seguimiento` referencia una alerta histórica. Unir sus filas a un expediente por coincidencia de identificadores mezclaría historias diferentes. La propuesta 002, reservada para identidad de estudiantes y docentes, sigue pendiente de definir con coordinación. [Esquema original](../db/001_base.sql) · [Ampliación de actuaciones](../db/003_actuaciones_caso.sql)

| Concepto | Identificador que se usa | Regla que debe explicarse |
|---|---|---|
| Envío | UID del formulario y número de envío de Kobo | Un envío puede contener varias marcas. El recibo y sus detalles explican de dónde viene cada una. |
| Marca académica | Estudiante y sesión | Un segundo envío compatible puede añadir procedencia a una marca existente. La asistencia del estudiante se cuenta una vez. |
| Expediente | ID de `caso_alerta` | Un estudiante puede tener varios casos a lo largo del tiempo y como máximo uno activo. Cada cierre pertenece a un caso concreto. |
| Aviso | Referencia de asistencia y destinatario | Una ausencia puede originar varios avisos si tiene varios destinatarios. El número de avisos no interviene en el cálculo de ausencias. |

**Código para explicar la arquitectura.** `crearAplicacion` en `src/app.js` conecta servicios, repositorios y rutas. `abrirBase` crea la conexión Sequelize y registra modelos. Las lecturas sencillas usan métodos del ORM como `findOne` y `findByPk`. La recepción y las decisiones usan SQL parametrizado con `db.query` dentro de transacciones Sequelize para aprovechar restricciones, vistas y bloqueos de PostgreSQL. [Composición](../src/app.js) · [Conexión Sequelize](../src/db/conexion.js) · [Modelos y asociaciones](../src/db/modelos.js) · [Enrutador y permisos](../src/http/api.js)

**Historia y pruebas.** Como responsable de los datos, quiero que la base detecte inconsistencias incluso cuando llegan dos operaciones sobre el mismo estudiante. El script SQL de verificación comprueba, entre otras reglas, que se rechacen una segunda matrícula en curso, una marca vinculada a la matrícula de otra persona y dos expedientes activos. Usa registros ficticios y termina en `ROLLBACK`. [Pruebas del esquema](../db/verificar.sql)

## Fase 1 · Consultas académicas

**Desarrollo y flujo.** `GET /api/salud` comprueba que PostgreSQL permite consultar las tres vistas. Con la credencial de lectura, `GET /api/estudiantes/{codigo}/riesgo` devuelve asistencia y ausencias por estudiante, mientras que `GET /api/matriculas/{id}/horas` devuelve horas cumplidas, pendientes y porcentaje de avance por matrícula. La petición llega a la ruta, se valida el identificador y el repositorio lee la vista correspondiente. Consultar estos datos carece de efectos de escritura. [Consultas de estudiantes](../src/modules/estudiantes/estudiantes.repository.js) · [Consulta de horas](../src/modules/matriculas/matriculas.repository.js)

**Historia de usuario.** Como responsable académico, quiero consultar el riesgo y las horas de una persona para decidir si corresponde iniciar acompañamiento.

| Caso probado | Resultado observado |
|---|---|
| Una presencia y una ausencia en sesiones realizadas | Asistencia original del 50 %, cinco horas reconocidas y una falta efectiva con riesgo temprano. |
| Estudiante registrado sin marcas y código desconocido | El primero obtiene una respuesta con cero marcas. Para el segundo la API responde HTTP 404. |
| Servicio disponible y fallo de lectura simulado | Salud devuelve HTTP 200 al poder consultar las vistas. La prueba de contrato obtiene 503 al simular la indisponibilidad del repositorio. |

Evidencia de las consultas y los cálculos. [Integración HTTP y PostgreSQL](../test/integracion/consultas.test.js) · [Contrato HTTP](../test/contrato/api.test.js) · [Comprobaciones SQL](../db/verificar.sql)

**Código para la sustentación.** En la 001, `v_asistencia_realizada` selecciona las sesiones realizadas e indica si hay aprobación. `v_indicadores_estudiante` distingue ausencias históricas y efectivas. `v_horas_matricula` reconoce cinco horas por sesión presente o revalidada. Con cero ausencias efectivas el nivel queda vacío. Una falta da riesgo temprano, dos dan amarillo y tres o más dan rojo. [Definición de las tres vistas](../db/001_base.sql)

## Fase 2 · Población y contexto autorizado

**Desarrollo y flujo.** Al consultar `GET /api/estudiantes/{codigo}/contexto?fecha=AAAA-MM-DD`, el backend reúne la habilitación SIMAT registrada y la matrícula vigente con su grupo. `GET /api/formularios/{uid}/contexto?fecha=AAAA-MM-DD` reúne configuración, docente, asignación y mapeo entre campos de asistencia y estudiantes. La fecha filtra las vigencias de matrícula y asignación. Los campos y el estado del formulario corresponden a la configuración disponible al consultar. Este contexto permite explicar por qué la recepción acepta o rechaza una clase. [Repositorio de estudiantes](../src/modules/estudiantes/estudiantes.repository.js) · [Repositorio de formularios](../src/modules/formularios/formularios.repository.js)

**Historia de usuario.** Como coordinador, quiero saber qué matrícula y qué asignación respaldaban una clase en la fecha informada, para investigar una asistencia faltante o rechazada.

| Caso probado | Resultado observado |
|---|---|
| Consultar una matrícula que termina el 31 de enero de 2026 | El 31 aparece vigente. El 1 de febrero, la misma consulta devuelve `matricula_vigente: null`. |
| Consultar el formulario de prueba con asignación vigente | Se recuperan la asignación y la matrícula del campo mapeado. La proyección del docente contiene únicamente `id`, `codigo` y `activo`. |
| Omitir la fecha, repetirla o enviar una fecha imposible | HTTP 400. Una consulta con una fecha bisiesta válida es aceptada. |

Evidencia del contexto y sus límites. [Consultas integradas](../test/integracion/consultas.test.js) · [Prueba del contrato](../test/contrato/api.test.js)

**Código para la sustentación.** `vigencia(fecha)` incluye los días inicial y final y admite fin abierto. `matriculaVigente(fecha)` añade el estado `EN_CURSO`. `leerInstantanea` usa `REPEATABLE READ` para que las distintas consultas que construyen una respuesta vean la misma versión de los datos. La importación oficial y las reglas para conciliar identidad, nombre y cédula siguen en diseño. [Funciones compartidas](../src/db/consultas.js) · [Alcance de identidad](informe-flujo-backend.md)

## Fase 3 · Recepción de asistencia desde KoboToolbox

**Desarrollo y flujo.** El punto de entrada del docente es el formulario publicado de Zona 1. Al arrancar con `KOBO_BASE_URL`, `KOBO_FORM_UID` y `KOBO_TOKEN`, el backend lee las páginas de la API v2 de Kobo. Después de acabar un ciclo espera 60 segundos para iniciar el siguiente. Para cada respuesta valida aceptación, aula, territorio, docente, dos marcas explícitas, fecha e intervalo horario. Luego contrasta el formulario activo, la asignación y las matrículas vigentes en PostgreSQL. El recibo queda disponible en `GET /api/kobo/envios`. [Cliente de Kobo](../src/integrations/kobo.js) · [Sincronizador](../src/integrations/sincronizacion.js) · [Validador del formulario](../src/modules/asistencia/formulario.js)

**Historias de usuario.** Como docente, quiero marcar la asistencia una sola vez en Kobo. Como responsable de la herramienta, quiero localizar el envío recibido y comprobar a qué clase y estudiantes se aplicó.

| Caso probado | Resultado observado |
|---|---|
| Envío real de Zona 1, número `930239902` | Se observó la sesión 1 del aula `z1_aula_6` con dos presentes. La segunda lectura reconoció el recibo existente. |
| Un tercer estudiante matriculado carece de pregunta en ese formulario | Se guardaron las dos marcas explícitas. El tercer estudiante quedó con cero marcas y cero ausencias. |
| Dos conexiones procesan simultáneamente el mismo envío | Obtuvieron el mismo recibo y sesión. Un ID diferente con respuestas iguales añadió procedencia. Una marca contradictoria fue rechazada. |
| Matrícula o asignación vencida, formulario inactivo o fallo al guardar el segundo detalle | Se rechazó el envío afectado. El fallo tardío revirtió también la sesión, las marcas y la actualización del caso de esa transacción. |
| Cuatro ausencias en clases distintas del mismo estudiante | El riesgo siguió la secuencia temprana, amarilla, roja y roja. Se conservó un expediente activo y quedaron cuatro avisos pendientes por destinatario. |

El primer caso es evidencia de campo. Los escenarios de errores y concurrencia usaron datos ficticios, páginas Kobo simuladas y PostgreSQL temporal. [Acta de cierre zonal](cierre-etapa-3-zona-1.md) · [Prueba de recepción](../test/integracion/recepcion-zonal.test.js) · [Validación del catálogo](../test/unit/formulario.test.js)

**Código para la sustentación.** En `recibirEnvio`, el bloqueo sobre el UID y el número de envío evita procesar dos veces el mismo recibo en paralelo. `guardarMarca` protege la unidad estudiante–sesión y `registrarAusencia` actualiza el caso y prepara los avisos. Recibo, marcas, detalles y efectos de la ausencia se confirman en una sola transacción. Para demostrar la procedencia en pgAdmin, el repositorio incluye una consulta de solo lectura. [Transacción de recepción](../src/modules/asistencia/recepcion.js) · [Consulta para pgAdmin](../db/consultar_envios_kobo.sql)

## Fase 4.1 · Revalidación de ausencias

**Desarrollo y flujo.** La cuenta operadora consulta `GET /api/asistencias/ausencias-pendientes`. Puede decidir sobre una marca ausente de una sesión realizada, vinculada a matrícula y pendiente de decisión. Envía a `POST /api/asistencias/{id}/revalidaciones` la decisión, su motivo, el tipo de autorizador y quién autorizó. El servidor obtiene `registrado_por` de la cuenta autenticada y asigna la fecha de Bogotá. La identidad declarada del docente o coordinador que autorizó y la cuenta que registró quedan como campos distintos. La transacción guarda la decisión y actualiza el riesgo del caso activo. [Validación de la decisión](../src/modules/asistencia/revalidaciones.schema.js) · [Transacción de revalidación](../src/modules/asistencia/revalidaciones.repository.js)

**Historia de usuario.** Como persona operadora, quiero registrar una justificación autorizada y poder explicar tanto la marca que envió el docente como su efecto académico posterior.

| Indicador del caso de prueba | Antes de aprobar | Después de aprobar |
|---|---|---|
| Marca de la segunda sesión | `AUSENTE` | `AUSENTE`, con `revalidada: true` en el reporte |
| Asistencia original | 50 % | 50 % |
| Horas reconocidas de la matrícula | 5 | 10 |
| Ausencias efectivas y riesgo | 1, temprana | 0, nivel vacío |
| Estado administrativo del caso | `ABIERTA` | `ABIERTA` |

**Casos límite probados.** Un rechazo conservó una ausencia efectiva y riesgo temprano. Dos decisiones simultáneas dieron HTTP 201 y 409 y dejaron una sola decisión. La API rechazó una presencia como candidata con 422 y una credencial de lectura o gestión con 403. Al provocar un fallo en la actualización del caso, se revirtió también la decisión. [Prueba de revalidaciones y reporte](../test/integracion/revalidaciones.test.js)

**Código para la sustentación.** En `registrarRevalidacion`, el bloqueo del estudiante coordina esta operación con la recepción. La actualización toma `nivel_riesgo` y `ausencias_efectivas` de la vista y limita el cambio a expedientes activos. La explicación funcional es que aprobar una justificación reconoce las horas y reduce el riesgo, mientras la marca histórica sigue mostrando qué ocurrió en clase. [Repositorio de revalidaciones](../src/modules/asistencia/revalidaciones.repository.js)

## Fase 4.2 · Seguimiento y cierre del expediente

**Desarrollo y flujo.** La persona operadora localiza un expediente en `GET /api/casos`, con filtro opcional por estado, y abre su historial en `GET /api/casos/{id}`. Para documentar una gestión envía `accion` y opcionalmente `observaciones` a `POST /api/casos/{id}/seguimientos`. Para finalizar envía `motivo` a `POST /api/casos/{id}/cierre`. Cada escritura aceptada devuelve 201 con el caso y su actuación. El servidor asigna el responsable y la fecha. [Rutas de casos](../src/modules/casos/casos.routes.js) · [Ejemplos operativos](../README.md#registrar-el-seguimiento-y-el-cierre-de-un-caso)

**Historia de usuario.** Como persona operadora, quiero dejar constancia de cada contacto y de la razón de cierre, y recuperar esa historia aunque el mismo estudiante vuelva a faltar.

| Caso probado | Resultado observado |
|---|---|
| Registrar cuatro seguimientos concurrentes | Se conservaron cuatro entradas distintas. El caso pasó a `EN_SEGUIMIENTO`. |
| Enviar dos cierres simultáneos | Se registró un solo cierre. Las solicitudes recibieron 201 y 409. Un seguimiento que compite con un cierre solo se acepta si queda antes del cierre. |
| Falla la escritura de la actuación | La API respondió 503. El expediente siguió abierto y su historial quedó vacío. |
| Llega una ausencia después del cierre | Se abrió otro expediente para el estudiante. El anterior conservó sus fechas, historial, dos faltas acumuladas y nivel amarillo. |
| Cerrar directamente con riesgo cero | El cierre fue válido. El expediente y su actuación registraron el mismo instante. |

Los cuatro primeros resultados están en la prueba automatizada. El último se comprobó además en la verificación independiente que migró 51 expedientes y los recuperó en páginas de 50 y 1. [Prueba de casos](../test/integracion/casos.test.js) · [Verificación de la migración](avance-fase-4-2.md)

**Código para la sustentación.** Este fragmento de `registrarActuacionCaso` muestra la decisión administrativa y las dos escrituras que deben confirmarse juntas.

```js
const estado = datos.tipo === 'CIERRE' ? 'CERRADA' : 'EN_SEGUIMIENTO';
const caso = await repo.actualizarEstado(id, estado, transaction);
const actuacion = await repo.insertarActuacion(id, datos, operador, transaction);
```

Antes de estas líneas, el servicio bloquea el expediente a través del repositorio y comprueba que siga activo. El repositorio bloquea primero al estudiante y después al caso. El índice único parcial de la migración 003 protege también en PostgreSQL la regla de un solo cierre por expediente. [Servicio de casos](../src/modules/casos/casos.service.js) · [Bloqueos y escrituras](../src/modules/casos/casos.repository.js) · [Restricción en PostgreSQL](../db/003_actuaciones_caso.sql)

## Reporte disponible para gestión

**Historia de usuario.** Como persona gestora, quiero consultar una sesión para identificar qué se registró, qué se revalidó y de qué envío proviene cada marca.

`GET /api/reportes/asistencia/sesiones/{id}` requiere la credencial de gestión. Devuelve cabecera de sesión, totales de presentes y ausentes y una fila por marca con código de estudiante, matrícula, indicador de revalidación y procedencia Kobo. `reporteSesion` agrupa los detalles de procedencia dentro de cada marca. Así, una marca con varios recibos se cuenta una vez en el total de la sesión. En la prueba de 4.1, la consulta con la credencial gestora devolvió la marca `AUSENTE` y `revalidada: true` tras la aprobación. El reporte institucional en Jasper o Power BI y la consulta nominativa interna continúan pendientes. [Consulta del reporte](../src/modules/asistencia/reporte.repository.js) · [Restricción de acceso](../src/modules/asistencia/reportes.routes.js) · [Prueba del resultado](../test/integracion/revalidaciones.test.js)

## Evidencia, reproducción y recomendación para el informe

La última ejecución de cierre registró **39/39** en unidad y contrato, **9/9** en integración y resultado satisfactorio de ESLint y Prettier. El total de integración de Node incluye la prueba contenedora de recepción zonal y sus cinco subpruebas. Las verificaciones SQL y las distintas aserciones dentro de una prueba ejercitan más escenarios que los nueve elementos contabilizados. Las pruebas de integración crean un clúster PostgreSQL 9.5 con puerto y credenciales temporales. Desde la carpeta del proyecto se reproducen con estos comandos. [Scripts del proyecto](../package.json) · [Entorno temporal](../test/integracion/postgres-temporal.js)

```powershell
npm.cmd test
npm.cmd run test:integration
npm.cmd run lint
```

**Recomendación para la sustentación.** Añade un anexo de una página con el recorrido de un estudiante ficticio. Usa una sesión presente y otra ausente. Anota el número de envío Kobo, el ID de sesión, el ID de asistencia y el ID de caso. Muestra primero el recibo, después los indicadores antes y después de aprobar la ausencia, y por último el historial con una gestión y el cierre. El anexo permite demostrar qué informó el docente, qué reconoció el sistema y qué decidió la persona operadora. Para ese anexo usa códigos ficticios y capturas sin credenciales, nombres ni cédulas. [Datos del demo](../datos/demo/envio.json) · [Guía de operación](../README.md)

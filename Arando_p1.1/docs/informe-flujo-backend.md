# Arando 1.1 · Informe de flujo del backend

## Gestión del expediente · incremento 4.2

1. Una ausencia nueva registrada desde Kobo abre un expediente o actualiza el activo del estudiante. Para localizarlo, la cuenta operadora consulta `GET /api/casos`, con filtro opcional de estado y cursor `antes`. El identificador del caso se usa durante todo el seguimiento.
2. `GET /api/casos/{id}` reúne el estado, el riesgo y las actuaciones del expediente en una misma lectura consistente. El historial comienza vacío para los expedientes anteriores a la migración 003.
3. `POST /api/casos/{id}/seguimientos` registra la acción y sus observaciones opcionales. La primera actuación lleva el caso a `EN_SEGUIMIENTO`. Cada actuación posterior añade una entrada con su responsable y fecha.
4. `POST /api/casos/{id}/cierre` registra el motivo y la fecha de cierre. El cierre y su asiento de historial se confirman juntos. El bloqueo del estudiante y después del expediente serializa estas operaciones con la recepción y la revalidación. Un cierre duplicado recibe HTTP 409.
5. Al cerrar se conservan el riesgo y el acumulado del expediente en ese instante. Una ausencia nueva puede generar otro expediente con su propio historial. Las vistas académicas siguen calculando los indicadores del estudiante a partir de sus asistencias y revalidaciones.

La [migración 003](../db/003_actuaciones_caso.sql) vincula las actuaciones directamente a `caso_alerta`. Los seguimientos históricos de la tabla `seguimiento` conservan su relación con `alerta`. [Ejemplos de operación](../README.md#registrar-el-seguimiento-y-el-cierre-de-un-caso) · [Punto de retoma](avance-fase-4-2.md)

## Gestión de ausencias · incremento 4.1

La persona operadora consulta las ausencias pendientes de decisión. Una marca es elegible cuando figura como ausente, corresponde a una sesión realizada, está vinculada a matrícula y carece de una decisión previa. El registro de la decisión guarda la identidad de la cuenta operadora junto al motivo, el rol y la identificación declarada de quien autorizó. La fecha corresponde al día en Bogotá.

Con Sequelize y PostgreSQL 9.5, la decisión y el recálculo del caso activo forman una sola transacción. Las vistas académicas reconocen cinco horas por cada sesión presente o con ausencia aprobada. La asistencia original se calcula a partir de la marca de la sesión. El reporte por sesión conserva esa marca y expone el indicador `revalidada`. El envío de avisos por SMTP queda para el incremento 4.3. [Operación y ejemplo](../README.md#registrar-la-decisión-sobre-una-ausencia) · [Contrato de la API](openapi.yaml)

La referencia actual de la recepción zonal documenta la transacción de asistencia, la consulta en pgAdmin y los resultados de concurrencia y reversión. [Cierre de la etapa 3 para Zona 1](cierre-etapa-3-zona-1.md)

**Actualización del 8 de diciembre de 2026.** Ya se reciben envíos del formulario zonal publicado en Kobo. La API consulta el proyecto al arrancar y entre ciclos espera 60 segundos. Los recibos se consultan en `GET /api/kobo/envios` o en pgAdmin. Se verificó la recepción del envío 930239902 y su relectura sin duplicados. El análisis del 7 de diciembre que sigue describe la etapa previa. [Operación de la recepción actual](../README.md#recibir-asistencia-desde-kobotoolbox)

**7 de diciembre de 2026.** La API modular de Node.js sirve cinco consultas de lectura mediante Sequelize sobre PostgreSQL 9.5. El esquema instalado corresponde a la migración 001. La ampliación de identidad para estudiantes y docentes sigue en diseño.

## Recorrido que funciona hoy

Una petición entra por `node:http` en `127.0.0.1`. El enrutador asigna `X-Request-Id`, reconoce la ruta y comprueba el token en las consultas académicas. El controlador valida los parámetros. El repositorio lee el esquema `arando` con Sequelize y las consultas de contexto usan una transacción `REPEATABLE READ` para leer matrícula y mapeos en la misma instantánea. PostgreSQL calcula los indicadores y la API devuelve JSON. [Composición](../src/app.js) · [Enrutador](../src/http/api.js) · [Conexión](../src/db/conexion.js) · [Modelos](../src/db/modelos.js)

| Ruta GET | Cuándo usarla | Qué observar |
|---|---|---|
| `/api/salud` | Verificar disponibilidad desde el equipo del demo. | Pública. Comprueba que PostgreSQL puede resolver y leer las tres vistas, incluso vacías. Devuelve 200 o 503. |
| `/api/estudiantes/:codigo/riesgo` | Consultar asistencia y riesgo de una persona. | Un código conocido sin marcas devuelve 200, conteos cero y nivel nulo. Un código inexistente devuelve 404. |
| `/api/matriculas/:id/horas` | Revisar avance presencial de una matrícula. | ID entero positivo compatible con bigint. Un ID inválido devuelve 400 y uno inexistente devuelve 404. |
| `/api/estudiantes/:codigo/contexto?fecha=AAAA-MM-DD` | Consultar habilitación SIMAT y matrícula en curso aplicable al día. | La persona puede estar habilitada y tener matrícula nula. La información territorial recibida y el grupo académico tienen fuentes distintas. |
| `/api/formularios/:uid/contexto?fecha=AAAA-MM-DD` | Revisar grupo, docente y mapeos antes de recibir asistencia. | Un formulario inactivo sigue siendo consultable. Cada pregunta mapeada identifica estudiante y matrícula aplicable. El intervalo incluye inicio y fin. |

En las rutas de contexto, la fecha filtra las vigencias. Los nombres técnicos de preguntas y el estado del formulario son los configurados al consultar. El formato actual de fallo es `{"error":"mensaje"}`. Una credencial ausente o incorrecta produce 401 y un método distinto de GET en una ruta reconocida produce 405. Los identificadores bigint y las cantidades numeric viajan como cadenas para conservar precisión.

## Del registro docente al reporte institucional

| Paso | Flujo acordado | Estado en Arando 1.1 |
|---|---|---|
| 1. Preparar población | Conservar código académico emitido, año y huella del comparativo, número de fila original y número del corte. Mantener habilitación, matrícula y asignación docente como hechos distintos. Incorporar nombre y documento de las dos poblaciones bajo reglas confirmadas por coordinación. | Las tablas y las consultas de contexto existen. Quedan por implementar la carga conciliada en Node y la ampliación de identidad. |
| 2. Recibir de Kobo | El docente envía desde Kobo. El sincronizador consulta los formularios activos por páginas. El contrato individual trae una marca. El grupal exige exactamente las preguntas autorizadas y sus estados. El alumnado fuera del mapeo queda sin marca. | Existen la consulta de configuración y las tablas de procedencia. Cliente Kobo y sincronizador pendientes. |
| 3. Registrar una clase | Comprobar docente, institución, aula, CLEI, vigencias, fecha local de Bogotá e intervalo. Identificar la sesión por aula, CLEI, docente, fecha e inicio. Crear una realizada, reutilizar una compatible o confirmar una programada. Respetar las canceladas y reprogramadas. El UID individual histórico sin vinculación solo puede reutilizar una clase realizada compatible. | PostgreSQL protege la identidad de sesión y marca. Falta orquestar el lote en Node. |
| 4. Registrar una ausencia | Dentro de una transacción por envío, guardar recibo, sesión, marcas y detalles. Cada ausencia nueva abre o actualiza el caso activo y deja un aviso pendiente por destinatario. Una contradicción revierte todo el envío. | Existen tablas, claves únicas y restricciones. La transacción completa y la recuperación de conflictos siguen pendientes. |
| 5. Notificar y dar seguimiento | Después del commit, reclamar el aviso y registrar cada intento SMTP. Una aceptación es `ENVIADA`. Un rechazo confirmado puede reintentarse. Una desconexión con resultado desconocido es `INCIERTA` y requiere revisión. Cerrar el caso conserva la historia y el acumulado. | El incremento 4.2 registra seguimientos y cierres. El trabajador de correo corresponde al 4.3. |
| 6. Revalidar y reportar | Registrar decisión, motivo, autorizador y cuenta operadora sobre una ausencia realizada y matriculada. Recalcular el caso activo. El reporte debe obtener el mismo resultado que las vistas. | El incremento 4.1 registra la decisión por API y la refleja en las vistas y en el reporte JSON por sesión. El informe institucional en Jasper o Power BI sigue pendiente. |

**Ejemplo que permite comprobar todo el cálculo.** Con dos sesiones realizadas de una matrícula, una presente y otra ausente, la asistencia original es 50 %, las horas reconocidas son 5 y el nivel es temprana. Tras aprobar la ausencia siguen existiendo las dos marcas originales. Las horas suben a 10 y el nivel pasa a nulo. El riesgo cuenta ausencias efectivas por estudiante en todas sus matrículas: una temprana, dos amarilla y tres o más roja. Una cuarta falta origina un aviso nuevo aunque el color siga en rojo. Para evitar dobles conteos, un reporte cuenta marcas por estudiante y sesión, usa los detalles para la trazabilidad y cuenta intentos de correo por separado. [Modelo del piloto](../modelo_referencia_piloto_2026-12-05.md) · [Vistas y restricciones de destino](../db/001_base.sql)

## Identidad de estudiantes y docentes

En el esquema 001 el estudiante tiene `id` y `codigo`. El docente ya tiene `nombres` y `apellidos`. Ninguna de esas dos tablas guarda documento de identidad. El conciliador del piloto consulta columnas de nombre y `DOCUMENTO` al procesar un corte. La presencia de esa columna por sí sola no identifica el tipo de documento de cada fila. [Esquema instalado](../db/001_base.sql) · [Conciliador del corte](../../Arando_p/seguimiento/management/commands/actualizar_corte_20261123.py)

| Decisión | Propuesta para la migración 002 |
|---|---|
| Nombre | Añadir `nombres` y `apellidos` al estudiante. Reutilizar los campos existentes del docente. Conservar acentos y nombres compuestos. |
| Documento | Guardar el número como texto en ambas poblaciones para conservar ceros iniciales. Proponer `tipo_documento` y `numero_documento` si la fuente admite varios tipos. Coordinación debe confirmar si solo maneja CC, la normalización y la política para duplicados y faltantes. |
| Histórico y conciliación | Proponer nuevas columnas inicialmente anulables, importar solo coincidencias inequívocas y presentar los conflictos para revisión. Una corrección de nombre o documento debe conservar ID, código académico, matrícula, marcas y expedientes. Confirmar si la misma persona puede figurar en ambos roles antes de decidir el alcance de una restricción única. |
| Lectura para gestión | El nombre y la cédula del estudiante se consultarán únicamente dentro de la herramienta. Solo la persona gestora podrá generar reportes. Las consultas académicas actuales seleccionan campos explícitos. Queda por implementar la identificación individual, el control de permisos en el servidor y la consulta interna. |

El acuerdo cubre almacenar la identidad de ambas poblaciones. La aprobación de tipos, nulabilidad, conciliación y acceso permitirá redactar el SQL ejecutable y preparar una prueba de actualización sobre una copia desechable. Las credenciales del demo son compartidas. Por sí solas no permiten atribuir una corrección a una persona concreta.

## Arquitectura implementada para las consultas

| Responsabilidad | Implementación y alcance |
|---|---|
| Composición y arranque | `src/servidor.js` carga la configuración, inicia HTTP y gestiona el cierre. `src/app.js` conecta servicios, repositorios y Sequelize. El proyecto usa ES Modules. |
| HTTP | `src/http/api.js` registra las rutas de salud, estudiantes, matrículas y formularios. `src/middlewares/` concentra autenticación, validación y errores. El servidor añade `X-Request-Id` y fija tiempos máximos para recibir cabeceras y peticiones. |
| Dominio y acceso a datos | `src/modules/` agrupa las rutas por recurso. Estudiantes y formularios tienen servicios para construir las respuestas. Matrículas lee su vista en el repositorio y salud comprueba las vistas. `src/db/` contiene conexión, modelos y consultas compartidas. |
| Integraciones posteriores | `src/integrations/` documenta el alcance previsto de los clientes Kobo y SMTP. El sincronizador, las escrituras de asistencia y el trabajador de correo siguen pendientes. |
| Calidad y operación | `npm run lint` comprueba ESLint y Prettier. `npm test` cubre validadores, contrato y proyección de datos. `npm run test:integration` verifica las cinco rutas en una instancia temporal PostgreSQL 9.5. [Contrato OpenAPI](openapi.yaml) |

**Compatibilidad del contrato.** Las cinco rutas conservan el cuerpo de error `{"error":"mensaje"}` y reciben el identificador de petición en la cabecera. Los parámetros adicionales conservan su comportamiento previo. El cambio a errores estructurados requiere acordar la versión con los consumidores. [Especificación de arquitectura](estructura.md) · [Scripts](../package.json)

## Operación, verificación y decisiones

- **Arranque local.** Desde `Arando_p1.1`, usar `npm ci` en una instalación nueva y `npm start`. El backend escucha por defecto en `127.0.0.1:3000`. PostgreSQL local está configurado en el puerto `5433`. Las variables son `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER`, `PGPASSWORD`, `PORT` y `ARANDO_API_TOKEN`. `.env` está excluido de Git. La salud se consulta con `Invoke-RestMethod 'http://127.0.0.1:3000/api/salud'`. [Ejemplos de las cinco rutas](../README.md) · [Plantilla de configuración](../.env.example)
- **Compatibilidad comprobada.** Node.js 26.14.0, Sequelize 6.37.8 y pg 8.23.1. La matriz de Sequelize 6 admite PostgreSQL desde 9.5. En esta revisión pasaron consultas con datos ficticios sobre el motor 9.5 y las pruebas de reglas del esquema. [Matriz oficial](https://sequelize.org/releases/) · [Informe de pruebas e historias](informe-pruebas-historias.md)
- **Concurrencia.** Para etapas 3 y 4, usar la pareja UID/ID como clave del recibo, adquirir bloqueos en orden estable y tratar `23505` según la restricción afectada. Ante la misma clave, releer el resultado comprometido tras recuperar la transacción. Otra clave con marcas idénticas añade trazabilidad; una marca contradictoria exige conflicto. El envío SMTP se recupera desde los avisos persistidos. El cierre de la conexión tras transmitir permite un estado incierto.
- **Decisiones pendientes.** Coordinación debe confirmar cómo identificar a las personas en la fuente, los tipos documentales y la conciliación histórica. Para Kobo y SMTP faltan periodicidad y destinatarios. La generación de reportes estará reservada a la persona gestora. Quedan por acordar contenido, formato y motor. Jasper es la opción preferida.
- **Delegación revisada.** OpenCode CLI implementó los validadores y doce pruebas unitarias. Se revisó la implementación, se acotó el formato de los bigint y se volvió a ejecutar la suite integrada. [Validadores](../src/middlewares/validacion.js) · [Casos unitarios](../test/unit/validacion.test.js)
